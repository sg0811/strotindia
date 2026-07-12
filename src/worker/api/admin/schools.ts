import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireAdmin } from "../../lib/auth";
import { parseListParams, attachTags, PAGE_SIZE } from "../../lib/adminList";

const SCHOOL_STATUSES = ["Submitted", "Contacted", "Active Partner", "Inactive"] as const;

export async function handleListSchools(request: Request, env: Env): Promise<Response> {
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
    conditions.push("(reference_number LIKE ? OR school_name LIKE ?)");
    binds.push(`%${search}%`, `%${search}%`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRow = await env.DB.prepare(`SELECT COUNT(*) as total FROM school_partners ${where};`)
    .bind(...binds)
    .first<{ total: number }>();

  const { results } = await env.DB.prepare(
    `SELECT id, reference_number, school_name, coordinator_name, mobile_number, city, locality, status, created_at
     FROM school_partners ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?;`
  )
    .bind(...binds, PAGE_SIZE, (page - 1) * PAGE_SIZE)
    .all();

  const ids = (results as Array<{ id: number }>).map((r) => r.id);
  const participation = await attachTags(env.DB, "school_participation_types", "school_partner_id", ids);
  const schools = (results as Array<{ id: number }>).map((r) => ({ ...r, participationTypes: participation.get(r.id) ?? [] }));

  return jsonResponse({ ok: true, schools, total: countRow?.total ?? 0, page, pageSize: PAGE_SIZE });
}

export async function handleGetSchool(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const school = await env.DB.prepare(`SELECT * FROM school_partners WHERE reference_number = ?;`).bind(ref).first();
  if (!school) return jsonResponse({ ok: false, error: "School not found" }, 404);

  const id = (school as { id: number }).id;
  const [participation, history] = await Promise.all([
    env.DB.prepare(`SELECT value FROM school_participation_types WHERE school_partner_id = ?;`).bind(id).all(),
    env.DB.prepare(`SELECT * FROM status_history WHERE entity_type = 'school' AND entity_id = ? ORDER BY changed_at DESC;`)
      .bind(id)
      .all(),
  ]);

  return jsonResponse({
    ok: true,
    school,
    participationTypes: (participation.results as Array<{ value: string }>).map((r) => r.value),
    history: history.results,
  });
}

export async function handleUpdateSchool(request: Request, env: Env, ref: string): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { status?: string; note?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const school = await env.DB.prepare(`SELECT id, status FROM school_partners WHERE reference_number = ?;`).bind(ref).first<{
      id: number;
      status: string;
    }>();
    if (!school) throw new ValidationError("School not found");

    if (body.status) {
      if (!(SCHOOL_STATUSES as readonly string[]).includes(body.status)) throw new ValidationError("Invalid status");
      await env.DB.prepare(`UPDATE school_partners SET status = ? WHERE id = ?;`).bind(body.status, school.id).run();
      await env.DB.prepare(
        `INSERT INTO status_history (entity_type, entity_id, old_status, new_status, changed_by_admin_id, note) VALUES ('school', ?, ?, ?, ?, ?);`
      )
        .bind(school.id, school.status, body.status, session.adminId, body.note ?? null)
        .run();
    }

    if (body.email !== undefined) {
      const email = body.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ValidationError("Invalid email address");
      await env.DB.prepare(`UPDATE school_partners SET email = ? WHERE id = ?;`).bind(email || null, school.id).run();
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("update school failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export { SCHOOL_STATUSES };
