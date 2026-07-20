export class ValidationError extends Error {}

export function requireString(form: FormData, field: string, maxLen = 200): string {
  const value = form.get(field);
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(`${field} is too long`);
  }
  return trimmed;
}

export function optionalString(form: FormData, field: string, maxLen = 2000): string | null {
  const value = form.get(field);
  if (typeof value !== "string" || value.trim().length === 0) return null;
  return value.trim().slice(0, maxLen);
}

export function optionalEmail(form: FormData, field = "email", maxLen = 200): string | null {
  const value = optionalString(form, field, maxLen);
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new ValidationError(`${field} must be a valid email address`);
  }
  return value;
}

export function requireOneOf(form: FormData, field: string, allowed: readonly string[]): string {
  const value = requireString(form, field, 60);
  if (!allowed.includes(value)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(", ")}`);
  }
  return value;
}

export function collectMulti(form: FormData, field: string, allowed: readonly string[], max = 20): string[] {
  const values = form
    .getAll(field)
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim())
    .slice(0, max);
  for (const v of values) {
    if (!allowed.includes(v)) {
      throw new ValidationError(`${field} contains an invalid value: ${v}`);
    }
  }
  return values;
}

export function requireMobile(form: FormData, field = "mobile_number"): string {
  const value = requireString(form, field, 20);
  const digits = value.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) {
    throw new ValidationError(`${field} must be a valid phone number`);
  }
  return value;
}

export function requireConsent(form: FormData, field = "consent"): void {
  const value = form.get(field);
  if (value !== "on" && value !== "true" && value !== "1") {
    throw new ValidationError("Consent is required");
  }
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}
