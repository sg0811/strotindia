import type { Env } from "./env";

const FROM_ADDRESS = "STROT <support@strotindia.org>";

export interface EmailAttachment {
  filename: string;
  content: string; // base64
}

export interface SendEmailInput {
  to: string | string[];
  bcc?: string | string[];
  subject: string;
  html: string;
  text?: string;
  attachments?: EmailAttachment[];
}

/**
 * Sends via Resend's REST API. Failures are logged and swallowed by callers
 * that treat email as best-effort (a form submission should still succeed
 * even if the notification email fails) — see notifyAdmin below.
 */
export async function sendEmail(env: Env, input: SendEmailInput): Promise<{ ok: boolean; error?: string }> {
  if (!env.RESEND_API_KEY) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: Array.isArray(input.to) ? input.to : [input.to],
        bcc: input.bcc ? (Array.isArray(input.bcc) ? input.bcc : [input.bcc]) : undefined,
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error("Resend send failed", res.status, body);
      return { ok: false, error: `Resend API error ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    console.error("Resend send threw", err);
    return { ok: false, error: "Network error sending email" };
  }
}

const ADMIN_NOTIFY_ADDRESS = "support@strotindia.org";
const SITE_URL = "https://strotindia.org";

/** Best-effort admin notification — never throws, so a failed email never breaks a form submission. */
export async function notifyAdminOfSubmission(
  env: Env,
  entity: "offer" | "request" | "school" | "volunteer",
  referenceNumber: string,
  summaryLines: string[]
): Promise<void> {
  const labels: Record<typeof entity, { title: string; adminPath: string }> = {
    offer: { title: "New book offer", adminPath: "offer-detail" },
    request: { title: "New resource request", adminPath: "request-detail" },
    school: { title: "New school partnership interest", adminPath: "school-detail" },
    volunteer: { title: "New volunteer sign-up", adminPath: "volunteers" },
  } as const;
  const { title, adminPath } = labels[entity];
  const adminUrl =
    entity === "volunteer"
      ? `${SITE_URL}/admin/volunteers/`
      : `${SITE_URL}/admin/${adminPath}/?ref=${encodeURIComponent(referenceNumber)}`;

  const html = `
    <div style="font-family:sans-serif;max-width:480px;">
      <p style="color:#0C7A44;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 8px;">STROT · Admin Notification</p>
      <h2 style="margin:0 0 12px;">${title}</h2>
      <p style="margin:0 0 4px;"><strong>Reference:</strong> ${referenceNumber}</p>
      ${summaryLines.map((l) => `<p style="margin:0 0 4px;color:#4E5F59;">${l}</p>`).join("")}
      <p style="margin:20px 0 0;">
        <a href="${adminUrl}" style="background:#0C7A44;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;display:inline-block;">View in Admin Panel</a>
      </p>
    </div>
  `;

  await sendEmail(env, {
    to: ADMIN_NOTIFY_ADDRESS,
    subject: `${title} — ${referenceNumber}`,
    html,
    text: `${title}\nReference: ${referenceNumber}\n${summaryLines.join("\n")}\n\nView: ${adminUrl}`,
  });
}
