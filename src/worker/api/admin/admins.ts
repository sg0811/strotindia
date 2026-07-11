import type { Env } from "../../lib/env";
import { jsonResponse, ValidationError } from "../../lib/validate";
import { requireSuperAdmin, hashPassword } from "../../lib/auth";

export async function handleListAdmins(request: Request, env: Env): Promise<Response> {
  const session = await requireSuperAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const { results } = await env.DB.prepare(
    `SELECT id, name, email, role, created_at, last_login_at FROM admin_users ORDER BY created_at DESC;`
  ).all();

  return jsonResponse({ ok: true, admins: results });
}

export async function handleCreateAdmin(request: Request, env: Env): Promise<Response> {
  const session = await requireSuperAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  let body: { name?: string; email?: string; password?: string; role?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  try {
    const name = (body.name || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const role = body.role === "super_admin" ? "super_admin" : "admin";

    if (!name || name.length > 120) throw new ValidationError("A valid name is required");
    if (!email || !email.includes("@") || email.length > 160) throw new ValidationError("A valid email is required");
    if (password.length < 10) throw new ValidationError("Password must be at least 10 characters");

    const existing = await env.DB.prepare(`SELECT id FROM admin_users WHERE email = ?;`).bind(email).first();
    if (existing) throw new ValidationError("An admin with that email already exists");

    const passwordHash = await hashPassword(password);
    await env.DB.prepare(`INSERT INTO admin_users (name, email, password_hash, role) VALUES (?, ?, ?, ?);`)
      .bind(name, email, passwordHash, role)
      .run();

    return jsonResponse({ ok: true });
  } catch (err) {
    if (err instanceof ValidationError) return jsonResponse({ ok: false, error: err.message }, 400);
    console.error("create admin failed", err);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500);
  }
}

export async function handleDeleteAdmin(request: Request, env: Env, adminId: string): Promise<Response> {
  const session = await requireSuperAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const id = Number(adminId);
  if (!Number.isInteger(id)) return jsonResponse({ ok: false, error: "Invalid admin id" }, 400);
  if (id === session.adminId) return jsonResponse({ ok: false, error: "You can't remove your own account" }, 400);

  await env.DB.prepare(`DELETE FROM admin_users WHERE id = ?;`).bind(id).run();
  return jsonResponse({ ok: true });
}
