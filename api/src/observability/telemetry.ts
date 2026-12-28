import { PrometheusExporter } from "@opentelemetry/exporter-prometheus";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { config } from "../config/env.js";

export async function startTelemetry(): Promise<NodeSDK> {
  const metricsExporter = new PrometheusExporter({
    host: config.metricsHost,
    port: config.metricsPort,
    preventServerStart: true,
  });

  await metricsExporter.startServer();

  const sdk = new NodeSDK({
    serviceName: config.serviceName,
    traceExporter: new OTLPTraceExporter(),
    metricReaders: [metricsExporter],
    logRecordProcessors: [],
  });

  try {
    sdk.start();
  } catch (error) {
    await metricsExporter.stopServer();
    throw error;
  }

  return sdk;
}
