// Password hashing (PBKDF2-SHA256) and session signing (HMAC-SHA256), both
// via the runtime's native Web Crypto — no external deps, nothing to bundle.

const PBKDF2_ITERATIONS = 100_000;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return `${toBase64Url(salt)}:${toBase64Url(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltPart, hashPart] = stored.split(":");
  if (!saltPart || !hashPart) return false;
  const salt = fromBase64Url(saltPart);
  const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
  const computed = toBase64Url(new Uint8Array(derived));
  if (computed.length !== hashPart.length) return false;
  // constant-time compare
  let diff = 0;
  for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ hashPart.charCodeAt(i);
  return diff === 0;
}

export interface SessionPayload {
  adminId: number;
  role: "super_admin" | "admin";
  exp: number; // unix seconds
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return toBase64Url(new Uint8Array(sig));
}

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export async function createSessionToken(adminId: number, role: "super_admin" | "admin", secret: string): Promise<string> {
  const payload: SessionPayload = { adminId, role, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmac(secret, body);
  return `${body}.${sig}`;
}

export async function verifySessionToken(token: string, secret: string): Promise<SessionPayload | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expectedSig = await hmac(secret, body);
  if (expectedSig !== sig) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

const COOKIE_NAME = "strot_admin_session";

export function sessionCookieHeader(token: string): string {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearSessionCookieHeader(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export function readSessionCookie(request: Request): string | null {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const match = cookie.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  return match ? match[1] : null;
}

import { jsonResponse } from "./validate";

/** Returns the verified session, or a 401 Response to return immediately. */
export async function requireAdmin(
  request: Request,
  secret: string
): Promise<SessionPayload | Response> {
  const token = readSessionCookie(request);
  if (!token) return jsonResponse({ ok: false, error: "Not authenticated" }, 401);
  const payload = await verifySessionToken(token, secret);
  if (!payload) return jsonResponse({ ok: false, error: "Session expired, please log in again" }, 401);
  return payload;
}

/** Returns the verified super_admin session, or a 401/403 Response to return immediately. */
export async function requireSuperAdmin(request: Request, secret: string): Promise<SessionPayload | Response> {
  const session = await requireAdmin(request, secret);
  if (session instanceof Response) return session;
  if (session.role !== "super_admin") return jsonResponse({ ok: false, error: "Super admin access required" }, 403);
  return session;
}
