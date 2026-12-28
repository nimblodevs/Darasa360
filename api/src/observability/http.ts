import {
  context,
  isSpanContextValid,
  metrics,
  propagation,
  SpanStatusCode,
  trace,
} from "@opentelemetry/api";
import type { NextFunction, Request, Response } from "express";
import { performance } from "node:perf_hooks";

const meter = metrics.getMeter("darasa360-api");
const requestCount = meter.createCounter("http.server.request.count", {
  description: "Number of completed HTTP server requests",
});
const requestDuration = meter.createHistogram("http.server.request.duration", {
  description: "Duration of completed HTTP server requests",
  unit: "s",
});
const tracer = trace.getTracer("darasa360-api");
const standardHttpMethods = new Set([
  "CONNECT",
  "DELETE",
  "GET",
  "HEAD",
  "OPTIONS",
  "PATCH",
  "POST",
  "PUT",
  "TRACE",
]);
const requestTraceContexts = new WeakMap<
  object,
  { traceId: string; spanId: string }
>();

export function getRequestTraceContext(
  request: object,
): { traceId: string; spanId: string } | undefined {
  return requestTraceContexts.get(request);
}

export function observeHttpRequest(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const startedAt = performance.now();
  const method = standardHttpMethods.has(request.method)
    ? request.method
    : "_OTHER";
  const parentContext = propagation.extract(context.active(), request.headers);
  const span = tracer.startSpan(
    `${method} request`,
    {
      attributes: {
        "http.request.method": method,
      },
    },
    parentContext,
  );
  const spanContext = span.spanContext();
  if (isSpanContextValid(spanContext)) {
    requestTraceContexts.set(request, {
      traceId: spanContext.traceId,
      spanId: spanContext.spanId,
    });
    response.setHeader("x-trace-id", spanContext.traceId);
  }
  let finalized = false;

  const finalize = (): void => {
    if (finalized) {
      return;
    }

    finalized = true;
    const route = request.route?.path;
    const routeName =
      typeof route === "string" ? `${request.baseUrl}${route}` : "unmatched";
    const statusCode = response.statusCode;
    const attributes = {
      "http.request.method": method,
      "http.route": routeName,
      "http.response.status_code": statusCode,
    };

    requestCount.add(1, attributes);
    requestDuration.record((performance.now() - startedAt) / 1000, attributes);
    span.updateName(`${request.method} ${routeName}`);
    span.setAttribute("http.route", routeName);
    span.setAttribute("http.response.status_code", statusCode);

    if (statusCode >= 500 || !response.writableEnded) {
      span.setStatus({ code: SpanStatusCode.ERROR });
    }

    span.end();
  };

  response.once("finish", finalize);
  response.once("close", finalize);

  context.with(trace.setSpan(parentContext, span), () => next());
}
