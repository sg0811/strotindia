import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireAdmin } from "../../lib/auth";
import { parseListParams, attachTags, PAGE_SIZE } from "../../lib/adminList";

const REQUEST_STATUSES = [
  "Submitted",
  "Under Review",
  "Awaiting Verification",
  "Verified",
  "Potential Match",
  "Matched",
  "Handover Scheduled",
  "Fulfilled",
  "Closed",
  "Unable to Match",
] as const;

export async function handleListRequests(request: Request, env: Env): Promise<Response> {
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
    conditions.push("(reference_number LIKE ? OR student_name LIKE ?)");
    binds.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRow = await env.DB.prepare(`SELECT COUNT(*) as total FROM resource_requests ${where};`)
    .bind(...binds)
    .first<{ total: number }>();

  const { results } = await env.DB.prepare(
    `SELECT id, reference_number, student_name, mobile_number, city, locality, current_class, status, verification_status, created_at
     FROM resource_requests ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?;`
  )
    .bind(...binds, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();

  const ids = (results as Array<{ id: number }>).map((r) => r.id);
  const subjects = await attachTags(env.DB, "request_subjects", "request_id", ids);

  const requests = (results as Array<{ id: number }>).map((r) => ({ ...r, subjects: subjects.get(r.id) ?? [] }));

  return jsonResponse({ ok: true, requests, total: countRow?.total ?? 0, page, pageSize: PAGE_SIZE });
}

export async function handleGetRequest(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const req = await env.DB.prepare(`SELECT * FROM resource_requests WHERE reference_number = ?;`).bind(ref).first();
  if (!req) return jsonResponse({ ok: false, error: "Request not found" }, 404);

  const id = (req as { id: number }).id;
  const [preparingFor, subjects, materialTypes, verification, history] = await Promise.all([
    env.DB.prepare(`SELECT value FROM request_preparing_for WHERE request_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT value FROM request_subjects WHERE request_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT value FROM request_material_types WHERE request_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT * FROM verification_records WHERE request_id = ? ORDER BY id DESC;`).bind(id).all(),
    env.DB.prepare(`SELECT * FROM status_history WHERE entity_type = 'request' AND entity_id = ? ORDER BY changed_at DESC;`)
      .bind(id)
      .all(),
  ]);

  return jsonResponse({
    ok: true,
    request: req,
    preparingFor: (preparingFor.results as Array<{ value: string }>).map((r) => r.value),
    subjects: (subjects.results as Array<{ value: string }>).map((r) => r.value),
    materialTypes: (materialTypes.results as Array<{ value: string }>).map((r) => r.value),
    verification: verification.results,
    history: history.results,
  });
}

export async function handleUpdateRequest(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { status?: string; verificationStatus?: string; note?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const req = await env.DB.prepare(`SELECT id, status FROM resource_requests WHERE reference_number = ?;`).bind(ref).first<{
      id: number;
      status: string;
    }>();
    if (!req) throw new ValidationError("Request not found");

    if (body.status) {
      if (!(REQUEST_STATUSES as readonly string[]).includes(body.status)) {
        throw new ValidationError("Invalid status");
      }
      await env.DB.prepare(`UPDATE resource_requests SET status = ?, updated_at = datetime('now') WHERE id = ?;`)
        .bind(body.status, req.id)
        .run();
      await env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('request', ?, ?, ?, ?, ?);`
      )
        .bind(req.id, req.status, body.status, session.adminId, body.note ?? null)
        .run();
    }

    if (body.verificationStatus) {
      await env.DB.prepare(`UPDATE resource_requests SET verification_status = ? WHERE id = ?;`)
        .bind(body.verificationStatus, req.id)
        .run();
      await env.DB.prepare(
        `INSERT INTO verification_records (request_id, method, verified_by, verification_status, verification_date, notes)
         VALUES (?, 'independent', ?, ?, datetime('now'), ?);`
      )
        .bind(req.id, `admin:${session.adminId}`, body.verificationStatus, body.note ?? null)
        .run();
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("update request failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export { REQUEST_STATUSES };
