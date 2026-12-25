import { describe, it, expect, vi } from "vitest";
import { Hono } from "hono";
import { handleEntityError } from "./handle-entity-error.js";
import { handleWorkflowError } from "./handle-workflow-error.js";

vi.mock("@platform/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const GOOD_ID = "11111111-1111-4111-8111-111111111111";

// Same shape as a live failure: Drizzle wraps the postgres-js error in .cause.
function invalidUuidError(): Error {
  return new Error("Failed query", {
    cause: Object.assign(new Error("invalid input syntax for type uuid"), {
      code: "22P02",
    }),
  });
}

describe.each([
  ["handleEntityError", handleEntityError],
  ["handleWorkflowError", handleWorkflowError],
])("%s — malformed record id in the URL", (_name, handler) => {
  function request(id: string, err: unknown): Response | Promise<Response> {
    const app = new Hono();
    app.get("/:id", (c) => handler(c, err));
    return app.request(`/${id}`);
  }

  it("returns 404 when the id is not a UUID", async () => {
    const res = await request("undefined", invalidUuidError());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: "NOT_FOUND",
      message: "Record not found",
    });
  });

  it("stays 500 when the id is fine and some other value broke the query", async () => {
    const res = await request(GOOD_ID, invalidUuidError());
    expect(res.status).toBe(500);
  });

  it("stays 500 for an unrelated failure on a malformed id", async () => {
    const res = await request("undefined", new Error("connection lost"));
    expect(res.status).toBe(500);
  });
});
