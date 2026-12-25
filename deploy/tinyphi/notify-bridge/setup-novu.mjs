// Puts the sending mailbox and the email template into Novu. Safe to run again.
// Run: doppler run --no-fallback --project openwind-tinyphi --config stg -- node deploy/tinyphi/notify-bridge/setup-novu.mjs
const need = (n) => {
  if (!process.env[n]) throw new Error(`${n} is not set`);
  return process.env[n];
};
const base = process.env.NOVU_API_URL ?? "https://api.novu.co";
const workflowId = process.env.NOVU_WORKFLOW_ID ?? "openwind-notification";
const user = need("SMTP_EMAIL").trim();

async function novu(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: {
      Authorization: `ApiKey ${need("NOVU_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (res.status === 404 && method === "GET") return null;
  const text = await res.text();
  if (!res.ok)
    throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 600)}`);
  return JSON.parse(text).data;
}

const smtp = (await novu("GET", "/v1/integrations")).find(
  (i) => i.providerId === "nodemailer" && i.channel === "email",
);
if (!smtp) throw new Error("No SMTP integration in Novu: add one first");
await novu("PUT", `/v1/integrations/${smtp._id}`, {
  active: true,
  check: false,
  credentials: {
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: process.env.SMTP_PORT ?? "465",
    secure: (process.env.SMTP_PORT ?? "465") === "465",
    user,
    password: need("SMTP_PASSWORD").replace(/\s/g, ""),
    from: user,
    senderName: "OpenWind",
  },
});
console.log("mailbox saved in Novu");

const body = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,sans-serif;color:#1f2937">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px">
<h2 style="margin:0 0 12px;font-size:20px">{{payload.title}}</h2>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">{{payload.body}}</p>
<a href="{{payload.link}}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px">Open in OpenWind</a>
</div></body></html>`;

if (await novu("GET", `/v2/workflows/${workflowId}`)) {
  console.log("template already in Novu, left as it is");
} else {
  const text = { type: "string" };
  await novu("POST", "/v2/workflows", {
    name: "OpenWind notification",
    workflowId,
    active: true,
    __source: "editor",
    payloadSchema: {
      type: "object",
      properties: { subject: text, title: text, body: text, link: text },
    },
    steps: [
      {
        name: "Email",
        type: "email",
        controlValues: {
          subject: "{{payload.subject}}",
          body,
          editorType: "html",
        },
      },
    ],
  });
  console.log("template created in Novu");
}
