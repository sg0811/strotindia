import type { Env } from "../../lib/env";
import { jsonResponse } from "../../lib/validate";
import { createSessionToken, sessionCookieHeader, clearSessionCookieHeader, verifyPassword, requireAdmin } from "../../lib/auth";

interface AdminRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: "super_admin" | "admin";
}

export async function handleAdminLogin(request: Request, env: Env): Promise<Response> {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid request" }, 400);
  }

  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  if (!email || !password) {
    return jsonResponse({ ok: false, error: "Email and password are required" }, 400);
  }

  const admin = await env.DB.prepare(`SELECT id, name, email, password_hash, role FROM admin_users WHERE email = ?;`)
    .bind(email)
    .first<AdminRow>();

  if (!admin || !(await verifyPassword(password, admin.password_hash))) {
    return jsonResponse({ ok: false, error: "Incorrect email or password" }, 401);
  }

  const token = await createSessionToken(admin.id, admin.role, env.ADMIN_SESSION_SECRET);
  await env.DB.prepare(`UPDATE admin_users SET last_login_at = datetime('now') WHERE id = ?;`).bind(admin.id).run();

  return new Response(JSON.stringify({ ok: true, name: admin.name, role: admin.role }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "set-cookie": sessionCookieHeader(token),
    },
  });
}

export async function handleAdminLogout(): Promise<Response> {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "set-cookie": clearSessionCookieHeader(),
    },
  });
}

export async function handleAdminMe(request: Request, env: Env): Promise<Response> {
  const session = await requireAdmin(request, env.ADMIN_SESSION_SECRET);
  if (session instanceof Response) return session;

  const admin = await env.DB.prepare(`SELECT id, name, email, role FROM admin_users WHERE id = ?;`)
    .bind(session.adminId)
    .first<{ id: number; name: string; email: string; role: string }>();

  if (!admin) return jsonResponse({ ok: false, error: "Account not found" }, 401);
  return jsonResponse({ ok: true, admin });
}
