import { describe, expect, it } from "vitest";
import {
  getCurrentOperationId,
  runWithOperationId,
} from "../src/utils/operation-context.js";

describe("operation context", () => {
  it("creates an operation ID and keeps it available across async work", async () => {
    const operation = await runWithOperationId(
      "students.create",
      async (operationId) => {
        expect(getCurrentOperationId()).toBe(operationId);
        await Promise.resolve();

        return { currentOperationId: getCurrentOperationId() };
      },
    );

    expect(operation.operationId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(operation.result.currentOperationId).toBe(operation.operationId);
    expect(getCurrentOperationId()).toBeUndefined();
  });

  it("isolates concurrent operations and rethrows failures", async () => {
    const operations = await Promise.all([
      runWithOperationId("students.create", async (operationId) => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { operationId, currentOperationId: getCurrentOperationId() };
      }),
      runWithOperationId("attendance.record", async (operationId) => {
        await new Promise<void>((resolve) => setImmediate(resolve));
        return { operationId, currentOperationId: getCurrentOperationId() };
      }),
    ]);

    expect(operations[0].operationId).not.toBe(operations[1].operationId);
    expect(operations[0].result.currentOperationId).toBe(
      operations[0].operationId,
    );
    expect(operations[1].result.currentOperationId).toBe(
      operations[1].operationId,
    );
    expect(getCurrentOperationId()).toBeUndefined();

    await expect(
      runWithOperationId("students.create", async () => {
        throw new Error("operation failed");
      }),
    ).rejects.toThrow("operation failed");
    expect(getCurrentOperationId()).toBeUndefined();
  });
});
