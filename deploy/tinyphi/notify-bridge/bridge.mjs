// Turns OpenWind's outbound notification call (docs/notification-outbound-contract.md) into
// one Novu trigger per recipient. No dependencies, internal network only.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const escapeHtml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const parseDomains = (s) =>
  (s ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

/** Recipients that may get an email: has an address, and its domain is not blocked. */
export function deliverable(recipients, blockedDomains) {
  return (recipients ?? []).filter(({ email }) => {
    const at = email?.lastIndexOf("@") ?? -1;
    return (
      at > 0 && !blockedDomains.includes(email.slice(at + 1).toLowerCase())
    );
  });
}

export function toTrigger(n, recipient, { workflowId, appUrl }) {
  return {
    name: workflowId,
    to: { subscriberId: recipient.userId, email: recipient.email },
    // Same id on a retry, so Novu drops the duplicate instead of mailing twice.
    transactionId: `${n.notificationId}:${recipient.userId}`,
    payload: {
      subject: String(n.title ?? "").replace(/[\r\n]+/g, " "),
      title: escapeHtml(n.title),
      body: escapeHtml(n.body),
      link: escapeHtml(n.link || appUrl),
    },
  };
}

export async function deliver(n, cfg, fetchFn = fetch) {
  if (!n?.notificationId || !Array.isArray(n.recipients)) return 400;
  if (!n.channels?.email) return 202;
  const targets = deliverable(n.recipients, cfg.blockedDomains);
  const results = await Promise.all(
    targets.map(async (r) => {
      try {
        const res = await fetchFn(`${cfg.novuUrl}/v1/events/trigger`, {
          method: "POST",
          headers: {
            Authorization: `ApiKey ${cfg.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(toTrigger(n, r, cfg)),
          signal: AbortSignal.timeout(8_000),
        });
        const text = await res.text();
        if (!res.ok) {
          // An earlier attempt already handed this one over.
          if (/transactionId/i.test(text) && /unique|exist/i.test(text))
            return true;
          console.error(`${n.notificationId} novu http ${res.status}`);
          return false;
        }
        const status = JSON.parse(text).data?.status;
        if (status !== "processed")
          console.error(`${n.notificationId} novu status ${status}`);
        return status === "processed";
      } catch (err) {
        console.error(`${n.notificationId} novu ${err.name}`);
        return false;
      }
    }),
  );
  const failed = results.filter((ok) => !ok).length;
  console.log(
    `${n.notificationId} sent=${results.length - failed} failed=${failed} skipped=${n.recipients.length - targets.length}`,
  );
  return failed ? 502 : 202;
}

function main() {
  const env = (name) => {
    const v = process.env[name];
    if (!v) throw new Error(`${name} is not set`);
    return v;
  };
  const cfg = {
    apiKey: env("NOVU_API_KEY"),
    novuUrl: env("NOVU_API_URL"),
    workflowId: env("NOVU_WORKFLOW_ID"),
    appUrl: env("APP_URL"),
    blockedDomains: parseDomains(process.env.EMAIL_BLOCKED_DOMAINS),
  };
  createServer(async (req, res) => {
    const end = (code) => res.writeHead(code).end();
    if (req.method === "GET" && req.url === "/health") return end(200);
    if (req.method !== "POST" || req.url !== "/deliver") return end(404);
    try {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > 1_000_000) return end(413);
        chunks.push(c);
      }
      end(await deliver(JSON.parse(Buffer.concat(chunks).toString()), cfg));
    } catch {
      end(400);
    }
  }).listen(3000, () =>
    console.log(`ready, blocked domains: ${cfg.blockedDomains.join(", ")}`),
  );
  process.on("SIGTERM", () => process.exit(0));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
