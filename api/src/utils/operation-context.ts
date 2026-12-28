import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";

const operationStorage = new AsyncLocalStorage<string>();
const tracer = trace.getTracer("darasa360-api");

export interface OperationResult<T> {
  operationId: string;
  result: T;
}

export function getCurrentOperationId(): string | undefined {
  return operationStorage.getStore();
}

export async function runWithOperationId<T>(
  operationName: string,
  operation: (operationId: string) => Promise<T>,
): Promise<OperationResult<T>> {
  const operationId = randomUUID();
  const parentContext = context.active();
  const span = tracer.startSpan(
    operationName,
    {
      attributes: {
        "darasa360.operation.id": operationId,
      },
    },
    parentContext,
  );

  try {
    const result = await operationStorage.run(operationId, () =>
      context.with(trace.setSpan(parentContext, span), () =>
        operation(operationId),
      ),
    );

    return { operationId, result };
  } catch (error) {
    if (error instanceof Error) {
      span.recordException(error);
    }

    span.setStatus({ code: SpanStatusCode.ERROR });
    throw error;
  } finally {
    span.end();
  }
}
