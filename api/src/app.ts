import express from "express";
import { randomUUID } from "node:crypto";
import { pinoHttp } from "pino-http";
import { logger } from "./config/logger.js";
import {
  getRequestTraceContext,
  observeHttpRequest,
} from "./observability/http.js";
import {
  createMpesaRouter,
  mpesaErrorHandler,
} from "./modules/mpesa/mpesa.routes.js";

export function createApp(): express.Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_request, response) => {
        const requestId = randomUUID();
        response.setHeader("x-request-id", requestId);
        return requestId;
      },
      customProps: (request) => {
        const traceContext = getRequestTraceContext(request);
        return traceContext
          ? {
              trace_id: traceContext.traceId,
              span_id: traceContext.spanId,
            }
          : {};
      },
      serializers: {
        req: (request) => ({
          id: request.id,
          method: request.method,
        }),
        res: (response) => ({
          statusCode: response.statusCode,
        }),
      },
      customLogLevel: (_request, response, error) => {
        if (error || response.statusCode >= 500) {
          return "error";
        }

        if (response.statusCode >= 400) {
          return "warn";
        }

        return "info";
      },
    }),
  );
  app.use(observeHttpRequest);
  app.use(express.json({ limit: "1mb" }));

  const healthCheck: express.RequestHandler = (_request, response) => {
    response.json({ status: "ok" });
  };

  app.get("/health", healthCheck);
  app.get("/health/live", healthCheck);
  app.get("/health/ready", healthCheck);

  app.use("/api/v1/mpesa", createMpesaRouter());
  app.use("/api/payments/mpesa", createMpesaRouter());
  app.use(mpesaErrorHandler);

  return app;
}
