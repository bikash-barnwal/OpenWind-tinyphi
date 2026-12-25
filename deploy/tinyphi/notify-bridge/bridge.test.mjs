// Run: node --test deploy/tinyphi/notify-bridge/
import test from "node:test";
import assert from "node:assert/strict";
import { deliver, deliverable, parseDomains, toTrigger } from "./bridge.mjs";

const cfg = {
  apiKey: "k",
  novuUrl: "http://novu.test",
  workflowId: "wf",
  appUrl: "https://app.test",
  blockedDomains: parseDomains("blocked.test, Other.test"),
};
const note = (recipients) => ({
  notificationId: "n1",
  title: "New <b>assignment</b>",
  body: "A & B",
  link: null,
  recipients,
  channels: { email: true },
});
const reply = (status, body) => async () =>
  new Response(JSON.stringify(body), { status });
const ok = { data: { status: "processed" } };

test("skips blocked domains and missing addresses", () => {
  const kept = deliverable(
    [
      { userId: "1", email: "a@blocked.test" },
      { userId: "2", email: "b@OTHER.test" },
      { userId: "3", email: null },
      { userId: "4", email: "c@real.test" },
    ],
    cfg.blockedDomains,
  );
  assert.deepEqual(
    kept.map((r) => r.userId),
    ["4"],
  );
});

test("escapes text for the email body and falls back to the app link", () => {
  const t = toTrigger(note([]), { userId: "4", email: "c@real.test" }, cfg);
  assert.equal(t.payload.title, "New &lt;b&gt;assignment&lt;/b&gt;");
  assert.equal(t.payload.body, "A &amp; B");
  assert.equal(t.payload.link, "https://app.test");
  assert.equal(t.transactionId, "n1:4");
});

test("never calls Novu when everyone is blocked", async () => {
  const code = await deliver(
    note([{ userId: "1", email: "a@blocked.test" }]),
    cfg,
    () => assert.fail("called Novu"),
  );
  assert.equal(code, 202);
});

test("reports failure so OpenWind retries, but accepts a duplicate", async () => {
  const n = note([{ userId: "4", email: "c@real.test" }]);
  assert.equal(await deliver(n, cfg, reply(201, ok)), 202);
  assert.equal(await deliver(n, cfg, reply(500, {})), 502);
  assert.equal(
    await deliver(
      n,
      cfg,
      reply(201, { data: { status: "trigger_not_active" } }),
    ),
    502,
  );
  assert.equal(
    await deliver(
      n,
      cfg,
      reply(400, { message: "transactionId is not unique" }),
    ),
    202,
  );
});

test("rejects a malformed call", async () => {
  assert.equal(await deliver({}, cfg), 400);
});
