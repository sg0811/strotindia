import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireAdmin } from "../../lib/auth";
import { parseListParams, attachTags, PAGE_SIZE } from "../../lib/adminList";

const VOLUNTEER_STATUSES = ["Submitted", "Contacted", "Active", "Inactive"] as const;

export async function handleListVolunteers(request: Request, env: Env): Promise<Response> {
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
    conditions.push("(reference_number LIKE ? OR name LIKE ?)");
    binds.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRow = await env.DB.prepare(`SELECT COUNT(*) as total FROM volunteers ${where};`)
    .bind(...binds)
    .first<{ total: number }>();

  const { results } = await env.DB.prepare(
    `SELECT id, reference_number, name, mobile_number, city, locality, availability, status, created_at
     FROM volunteers ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?;`
  )
    .bind(...binds, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();

  const ids = (results as Array<{ id: number }>).map((r) => r.id);
  const areas = await attachTags(env.DB, "volunteer_contribution_areas", "volunteer_id", ids);
  const volunteers = (results as Array<{ id: number }>).map((r) => ({ ...r, contributionAreas: areas.get(r.id) ?? [] }));

  return jsonResponse({ ok: true, volunteers, total: countRow?.total ?? 0, page, pageSize: PAGE_SIZE });
}

export async function handleUpdateVolunteer(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { status?: string; note?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const volunteer = await env.DB.prepare(`SELECT id, status FROM volunteers WHERE reference_number = ?;`).bind(ref).first<{
      id: number;
      status: string;
    }>();
    if (!volunteer) throw new ValidationError("Volunteer not found");

    if (body.status) {
      if (!(VOLUNTEER_STATUSES as readonly string[]).includes(body.status)) throw new ValidationError("Invalid status");
      await env.DB.prepare(`UPDATE volunteers SET status = ? WHERE id = ?;`).bind(body.status, volunteer.id).run();
      await env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('volunteer', ?, ?, ?, ?, ?);`
      )
        .bind(volunteer.id, volunteer.status, body.status, session.adminId, body.note ?? null)
        .run();
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("update volunteer failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export { VOLUNTEER_STATUSES };
