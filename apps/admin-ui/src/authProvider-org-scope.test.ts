// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

async function loadScope(orgId: string | undefined): Promise<string> {
  vi.resetModules();
  vi.stubGlobal("__CONFIG__", {
    ZITADEL_ISSUER: "https://idp.example.com",
    ZITADEL_OIDC_CLIENT_ID: "client-1",
    ...(orgId === undefined ? {} : { ZITADEL_ORG_ID: orgId }),
  });
  const { userManager } = await import("./authProvider.js");
  return userManager.settings.scope;
}

afterEach(() => vi.unstubAllGlobals());

describe("login organization scope", () => {
  it("limits the login page to the configured organization", async () => {
    expect((await loadScope("123456")).split(" ")).toContain(
      "urn:zitadel:iam:org:id:123456",
    );
  });

  it.each([undefined, ""])(
    "leaves the scope unchanged when no organization is set (%s)",
    async (orgId) => {
      expect(await loadScope(orgId)).not.toContain("urn:zitadel:iam:org:id:");
    },
  );
});
