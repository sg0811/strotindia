import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireAdmin } from "../../lib/auth";
import { parseListParams, attachTags, PAGE_SIZE } from "../../lib/adminList";

const OFFER_STATUSES = [
  "Submitted",
  "Under Review",
  "Available",
  "Potential Match",
  "Matched",
  "Handover Scheduled",
  "Completed",
  "Withdrawn",
  "Not Suitable",
] as const;

export async function handleListOffers(request: Request, env: Env): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const url = new URL(request.url);
  const { status, city, search, page } = parseListParams(url);

  const conditions: string[] = [];
  const binds: unknown[] = [];
  if (status) {
    conditions.push("status = ?");
    binds.push(status);
  }
  if (city) {
    conditions.push("city = ?");
    binds.push(city);
  }
  if (search) {
    conditions.push("(reference_number LIKE ? OR giver_name LIKE ?)");
    binds.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRow = await env.DB.prepare(`SELECT COUNT(*) as total FROM resource_offers ${where};`)
    .bind(...binds)
    .first<{ total: number }>();

  const { results } = await env.DB.prepare(
    `SELECT id, reference_number, giver_name, mobile_number, city, locality, quantity_range, condition, status, created_at
     FROM resource_offers ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?;`
  )
    .bind(...binds, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();

  const ids = (results as Array<{ id: number }>).map((r) => r.id);
  const subjects = await attachTags(env.DB, "offer_subjects", "offer_id", ids);
  const classesExams = await attachTags(env.DB, "offer_classes_exams", "offer_id", ids);

  const offers = (results as Array<{ id: number }>).map((r) => ({
    ...r,
    subjects: subjects.get(r.id) ?? [],
    classesExams: classesExams.get(r.id) ?? [],
  }));

  return jsonResponse({ ok: true, offers, total: countRow?.total ?? 0, page, pageSize: PAGE_SIZE });
}

export async function handleGetOffer(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const offer = await env.DB.prepare(`SELECT * FROM resource_offers WHERE reference_number = ?;`).bind(ref).first();
  if (!offer) return jsonResponse({ ok: false, error: "Offer not found" }, 404);

  const id = (offer as { id: number }).id;
  const [materialTypes, classesExams, subjects, images, history] = await Promise.all([
    env.DB.prepare(`SELECT value FROM offer_material_types WHERE offer_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT value FROM offer_classes_exams WHERE offer_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT value FROM offer_subjects WHERE offer_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT id, r2_object_key, mime_type, size_bytes, image_type, uploaded_at FROM resource_images WHERE offer_id = ?;`)
      .bind(id)
      .all(),
    env.DB.prepare(`SELECT * FROM status_history WHERE entity_type = 'offer' AND entity_id = ? ORDER BY changed_at DESC;`)
      .bind(id)
      .all(),
  ]);

  return jsonResponse({
    ok: true,
    offer,
    materialTypes: (materialTypes.results as Array<{ value: string }>).map((r) => r.value),
    classesExams: (classesExams.results as Array<{ value: string }>).map((r) => r.value),
    subjects: (subjects.results as Array<{ value: string }>).map((r) => r.value),
    images: images.results,
    history: history.results,
  });
}

export async function handleUpdateOffer(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { status?: string; note?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const offer = await env.DB.prepare(`SELECT id, status FROM resource_offers WHERE reference_number = ?;`).bind(ref).first<{
      id: number;
      status: string;
    }>();
    if (!offer) throw new ValidationError("Offer not found");

    if (body.status) {
      if (!(OFFER_STATUSES as readonly string[]).includes(body.status)) {
        throw new ValidationError("Invalid status");
      }
      await env.DB.prepare(`UPDATE resource_offers SET status = ?, updated_at = datetime('now') WHERE id = ?;`)
        .bind(body.status, offer.id)
        .run();
      await env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('offer', ?, ?, ?, ?, ?);`
      )
        .bind(offer.id, offer.status, body.status, session.adminId, body.note ?? null)
        .run();
    }

    if (body.email !== undefined) {
      const email = body.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ValidationError("Invalid email address");
      await env.DB.prepare(`UPDATE resource_offers SET email = ?, updated_at = datetime('now') WHERE id = ?;`)
        .bind(email || null, offer.id)
        .run();
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("update offer failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export { OFFER_STATUSES };
