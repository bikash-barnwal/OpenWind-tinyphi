import { describe, it, expect } from "vitest";
import source from "./App.tsx?raw";

// Every /automation-rules endpoint is admin-only, so a non-admin who opened
// these pages got a "+ New Rule" button followed by "Insufficient permissions".
describe("App routes — automations are admin-only", () => {
  const guarded = source.slice(
    source.indexOf("<Route element={<RequireAdmin />}>"),
  );
  const adminBlock = guarded.slice(0, guarded.indexOf('path="/home"'));

  it.each(["/automations", "/automations/new", "/automations/:id/edit"])(
    "mounts %s inside RequireAdmin",
    (path) => {
      expect(adminBlock).toContain(`path="${path}"`);
      expect(source.split(`path="${path}"`)).toHaveLength(2);
    },
  );
});
