import type { Env } from "../../lib/env";
import { requireAdmin } from "../../lib/auth";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { sendEmail } from "../../lib/email";

const SITE_URL = "https://strotindia.org";
const SUPPORT_BCC = "support@strotindia.org";

async function fetchAssetAsBase64(env: Env, path: string): Promise<string> {
  const res = await env.ASSETS.fetch(new Request(`https://assets.local${path}`));
  if (!res.ok) throw new Error(`Could not load asset ${path}`);
  const buffer = await res.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(buffer);
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export async function handleSendSchoolOutreach(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  try {
    const school = await env.DB.prepare(
      `SELECT school_name, coordinator_name, email FROM school_partners WHERE reference_number = ?;`
    )
      .bind(ref)
      .first<{ school_name: string; coordinator_name: string; email: string | null }>();

    if (!school) throw new ValidationError("School not found");
    if (!school.email) throw new ValidationError("This school has no email on file — nothing to send to");

    const [brochureEn, brochureHi, brochureMr, schoolsQr, requestQr] = await Promise.all([
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-en.pdf"),
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-hi.pdf"),
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-mr.pdf"),
      fetchAssetAsBase64(env, "/qr/schools.png"),
      fetchAssetAsBase64(env, "/qr/request-books.png"),
    ]);

    const schoolFormUrl = `${SITE_URL}/schools/#school-form`;
    const requestFormUrl = `${SITE_URL}/request-books/#request-form`;

    const html = `
      <div style="font-family:'Segoe UI',sans-serif;max-width:560px;color:#1B2624;">
        <p style="color:#0C7A44;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 10px;">STROT · From Sources to Resources</p>
        <h2 style="font-family:Georgia,serif;color:#0A5636;margin:0 0 16px;">Help the right books reach the right students at ${school.school_name}</h2>
        <p style="color:#4E5F59;line-height:1.6;">Dear ${school.coordinator_name || "Coordinator"},</p>
        <p style="color:#4E5F59;line-height:1.6;">
          Every year, valuable academic books, reference material and coaching modules go unused after
          students complete Classes 9–12 and competitive examinations. At the same time, other capable,
          motivated students may find some of these resources difficult to access. STROT is a community
          initiative connecting useful academic resources with learners who can benefit from them — through
          thoughtful matching, not indiscriminate collection.
        </p>
        <p style="color:#4E5F59;line-height:1.6;">
          We'd like to invite ${school.school_name} to partner with us — nominate a coordinator, help
          identify genuine student requirements, and support students in requesting resources they
          actually need. There's no fee and no significant administrative burden.
        </p>
        <div style="margin:28px 0;">
          <a href="${schoolFormUrl}" style="background:#0C7A44;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;display:inline-block;margin-right:12px;">Register School Interest</a>
          <a href="${requestFormUrl}" style="background:#1FA855;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;display:inline-block;">Request Resources for Students</a>
        </div>
        <p style="color:#4E5F59;line-height:1.6;">
          A printable brochure is attached in English, Hindi and Marathi, with QR codes linking directly
          to both forms — once you've identified a coordinator, please add their name and contact to the
          brochure and share it on your notice board and WhatsApp groups.
        </p>
        <p style="color:#4E5F59;line-height:1.6;background:#E1F2E8;padding:14px 18px;border-radius:10px;">
          Once you know which students need which resources, just let us know — we'll arrange a slot to
          hand over the books directly to them.
        </p>
        <p style="color:#4E5F59;line-height:1.6;margin-top:24px;">
          Questions? Just reply to this email, or reach us on WhatsApp at
          <a href="https://wa.me/919599692405" style="color:#0C7A44;">+91 95996 92405</a>.
        </p>
        <p style="color:#7C8B84;font-size:13px;margin-top:32px;">— Team STROT · strotindia.org</p>
      </div>
    `;

    const result = await sendEmail(env, {
      to: school.email,
      bcc: SUPPORT_BCC,
      subject: `Partner with STROT — help students at ${school.school_name} access learning resources`,
      html,
      attachments: [
        { filename: "STROT-School-Brochure-English.pdf", content: brochureEn },
        { filename: "STROT-School-Brochure-Hindi.pdf", content: brochureHi },
        { filename: "STROT-School-Brochure-Marathi.pdf", content: brochureMr },
        { filename: "STROT-Register-School-QR.png", content: schoolsQr },
        { filename: "STROT-Request-Resources-QR.png", content: requestQr },
      ],
    });

    if (!result.ok) {
      return jsonResponse({ ok: false, error: result.error || "Failed to send email" }, 502);
    }

    await env.DB.prepare(`UPDATE school_partners SET outreach_sent_at = datetime('now') WHERE reference_number = ?;`)
      .bind(ref)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("school outreach send failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export async function handleSendCombinedSchoolOutreach(request: Request, env: Env): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { refs?: string[] };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const refs = Array.isArray(body.refs) ? body.refs.filter((r) => typeof r === "string" && r.trim()) : [];
    if (refs.length < 2) throw new ValidationError("Provide at least two reference numbers to combine");

    const placeholders = refs.map(() => "?").join(",");
    const { results } = await env.DB.prepare(
      `SELECT reference_number, school_name, coordinator_name, email FROM school_partners WHERE reference_number IN (${placeholders});`
    )
      .bind(...refs)
      .all<{ reference_number: string; school_name: string; coordinator_name: string; email: string | null }>();

    if (results.length !== refs.length) throw new ValidationError("One or more schools not found");
    const email = results[0].email;
    if (!email) throw new ValidationError("These schools have no email on file — nothing to send to");
    if (!results.every((s) => s.email === email)) throw new ValidationError("These schools don't all share the same email");

    const [brochureEn, brochureHi, brochureMr, schoolsQr, requestQr] = await Promise.all([
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-en.pdf"),
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-hi.pdf"),
      fetchAssetAsBase64(env, "/brochure/strot-school-brochure-mr.pdf"),
      fetchAssetAsBase64(env, "/qr/schools.png"),
      fetchAssetAsBase64(env, "/qr/request-books.png"),
    ]);

    const schoolFormUrl = `${SITE_URL}/schools/#school-form`;
    const requestFormUrl = `${SITE_URL}/request-books/#request-form`;
    const schoolNames = results.map((s) => s.school_name);
    const coordinator = results[0].coordinator_name || "Coordinator";
    const schoolListHtml = schoolNames.map((n) => `<li style="margin-bottom:4px;">${n}</li>`).join("");

    const html = `
      <div style="font-family:'Segoe UI',sans-serif;max-width:560px;color:#1B2624;">
        <p style="color:#0C7A44;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 10px;">STROT · From Sources to Resources</p>
        <h2 style="font-family:Georgia,serif;color:#0A5636;margin:0 0 16px;">Help the right books reach the right students at your schools</h2>
        <p style="color:#4E5F59;line-height:1.6;">Dear ${coordinator},</p>
        <p style="color:#4E5F59;line-height:1.6;">
          Every year, valuable academic books, reference material and coaching modules go unused after
          students complete Classes 9–12 and competitive examinations. At the same time, other capable,
          motivated students may find some of these resources difficult to access. STROT is a community
          initiative connecting useful academic resources with learners who can benefit from them — through
          thoughtful matching, not indiscriminate collection.
        </p>
        <p style="color:#4E5F59;line-height:1.6;">
          We'd like to invite the following schools under your care to partner with us — nominate a
          coordinator for each, help identify genuine student requirements, and support students in
          requesting resources they actually need. There's no fee and no significant administrative burden.
        </p>
        <ul style="color:#4E5F59;line-height:1.6;">${schoolListHtml}</ul>
        <div style="margin:28px 0;">
          <a href="${schoolFormUrl}" style="background:#0C7A44;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;display:inline-block;margin-right:12px;">Register School Interest</a>
          <a href="${requestFormUrl}" style="background:#1FA855;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;display:inline-block;">Request Resources for Students</a>
        </div>
        <p style="color:#4E5F59;line-height:1.6;">
          A printable brochure is attached in English, Hindi and Marathi, with QR codes linking directly
          to both forms — feel free to share copies across each school's notice board and WhatsApp groups.
        </p>
        <p style="color:#4E5F59;line-height:1.6;background:#E1F2E8;padding:14px 18px;border-radius:10px;">
          Once you know which students need which resources, just let us know — we'll arrange a slot to
          hand over the books directly to them.
        </p>
        <p style="color:#4E5F59;line-height:1.6;margin-top:24px;">
          Questions? Just reply to this email, or reach us on WhatsApp at
          <a href="https://wa.me/919599692405" style="color:#0C7A44;">+91 95996 92405</a>.
        </p>
        <p style="color:#7C8B84;font-size:13px;margin-top:32px;">— Team STROT · strotindia.org</p>
      </div>
    `;

    const result = await sendEmail(env, {
      to: email,
      bcc: SUPPORT_BCC,
      subject: `Partner with STROT — help students across ${schoolNames.length} of your schools access learning resources`,
      html,
      attachments: [
        { filename: "STROT-School-Brochure-English.pdf", content: brochureEn },
        { filename: "STROT-School-Brochure-Hindi.pdf", content: brochureHi },
        { filename: "STROT-School-Brochure-Marathi.pdf", content: brochureMr },
        { filename: "STROT-Register-School-QR.png", content: schoolsQr },
        { filename: "STROT-Request-Resources-QR.png", content: requestQr },
      ],
    });

    if (!result.ok) {
      return jsonResponse({ ok: false, error: result.error || "Failed to send email" }, 502);
    }

    await env.DB.prepare(
      `UPDATE school_partners SET outreach_sent_at = datetime('now') WHERE reference_number IN (${placeholders});`
    )
      .bind(...refs)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("combined school outreach send failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export async function handleSendOfferThankYou(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  try {
    const offer = await env.DB.prepare(
      `SELECT reference_number, giver_name, email FROM resource_offers WHERE reference_number = ?;`
    )
      .bind(ref)
      .first<{ reference_number: string; giver_name: string; email: string | null }>();

    if (!offer) throw new ValidationError("Offer not found");
    if (!offer.email) throw new ValidationError("This offer has no email on file — nothing to send to");

    const html = `
      <div style="font-family:'Segoe UI',sans-serif;max-width:560px;color:#1B2624;">
        <p style="color:#0C7A44;font-weight:700;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;margin:0 0 10px;">STROT · From Sources to Resources</p>
        <h2 style="font-family:Georgia,serif;color:#0A5636;margin:0 0 16px;">Thank you for offering to share your books</h2>
        <p style="color:#4E5F59;line-height:1.6;">Dear ${offer.giver_name},</p>
        <p style="color:#4E5F59;line-height:1.6;">
          Thank you for offering to share your books and study material through STROT. We've received your
          submission and our team will review the details.
        </p>
        <p style="color:#4E5F59;line-height:1.6;background:#E1F2E8;padding:14px 18px;border-radius:10px;">
          We'll get in touch within <strong>3–5 business days</strong> to coordinate collection or drop-off.
        </p>
        <p style="color:#4E5F59;line-height:1.6;">Your reference: <strong>${offer.reference_number}</strong></p>
        <p style="color:#4E5F59;line-height:1.6;">
          Questions in the meantime? Just reply to this email, or reach us on WhatsApp at
          <a href="https://wa.me/919599692405" style="color:#0C7A44;">+91 95996 92405</a>.
        </p>
        <p style="color:#4E5F59;line-height:1.6;">Thank you for helping the right books reach the right students.</p>
        <p style="color:#7C8B84;font-size:13px;margin-top:32px;">— Team STROT · strotindia.org</p>
      </div>
    `;

    const result = await sendEmail(env, {
      to: offer.email,
      subject: "Thank you for your book offer — Team STROT will be in touch soon",
      html,
    });

    if (!result.ok) {
      return jsonResponse({ ok: false, error: result.error || "Failed to send email" }, 502);
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("offer thank-you send failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}
