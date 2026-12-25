import type { Context } from "hono";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Postgres 22P02 = invalid_text_representation. postgres-js sets `.code` on the
// error itself; Drizzle wraps that error in `.cause`.
function isInvalidTextError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, cause } = err as { code?: unknown; cause?: unknown };
  if (code === "22P02") return true;
  return (
    typeof cause === "object" &&
    cause !== null &&
    (cause as { code?: unknown }).code === "22P02"
  );
}

/**
 * True when a query failed because the `:id` in the URL is not a UUID. Such a
 * record cannot exist, so callers answer 404. The id itself is checked too:
 * 22P02 caused by any other value is still a server bug and must stay a 500.
 */
export function isMalformedIdError(c: Context, err: unknown): boolean {
  if (!isInvalidTextError(err)) return false;
  const id = c.req.param("id");
  return id !== undefined && !UUID_RE.test(id);
}
