import { z } from "zod";

const environmentSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  METRICS_PORT: z.coerce.number().int().min(1).max(65535).default(9464),
  METRICS_HOST: z.string().min(1).default("localhost"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  SERVICE_NAME: z.string().trim().min(1).default("darasa360-api"),
});

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  throw new Error(`Invalid API configuration: ${result.error.message}`);
}

export const config = {
  port: result.data.PORT,
  metricsPort: result.data.METRICS_PORT,
  metricsHost: result.data.METRICS_HOST,
  logLevel: result.data.LOG_LEVEL,
  serviceName: result.data.SERVICE_NAME,
};
