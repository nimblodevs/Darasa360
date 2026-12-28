import "./config/load-env.js";
import { logger } from "./config/logger.js";
import { startTelemetry } from "./observability/telemetry.js";

try {
  const telemetry = await startTelemetry();
  const { startServer } = await import("./server.js");

  await startServer(telemetry);
} catch (error) {
  logger.fatal({ err: error }, "API startup failed");
  process.exitCode = 1;
}
