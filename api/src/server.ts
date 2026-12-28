import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { NodeSDK } from "@opentelemetry/sdk-node";
import { createApp } from "./app.js";
import { config } from "./config/env.js";
import { closeDatabase } from "./config/database.js";
import { logger } from "./config/logger.js";

export async function startServer(telemetry: NodeSDK): Promise<Server> {
  const server = createServer(createApp());
  server.listen(config.port);

  try {
    await once(server, "listening");
  } catch (error) {
    await telemetry.shutdown();
    throw error;
  }

  logger.info(
    { port: config.port, url: `http://localhost:${config.port}` },
    "API server listening",
  );

  let shuttingDown = false;
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    logger.info({ signal }, "Shutting down API server");

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
      await closeDatabase();
      await telemetry.shutdown();
      logger.info("API server shut down cleanly");
    } catch (error) {
      process.exitCode = 1;
      logger.error({ err: error }, "API server shutdown failed");
    }
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return server;
}
