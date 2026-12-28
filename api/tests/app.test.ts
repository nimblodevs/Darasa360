import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("health endpoints", () => {
  const app = createApp();

  it.each(["/health", "/health/live", "/health/ready"])(
    "returns a healthy response from %s",
    async (path) => {
      const response = await request(app).get(path);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: "ok" });
    },
  );

  it("generates a request ID instead of trusting a supplied one", async () => {
    const response = await request(app)
      .get("/health")
      .set("x-request-id", "untrusted-value");

    expect(response.headers["x-request-id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(response.headers["x-request-id"]).not.toBe("untrusted-value");
  });
});
