import type { Env } from "./lib/env";
import { handleCreateOffer } from "./api/offers";
import { handleCreateRequest } from "./api/requests";
import { handleCreateSchool } from "./api/schools";
import { handleCreateVolunteer } from "./api/volunteers";
import { jsonResponse } from "./lib/validate";

const ROUTES: Record<string, (request: Request, env: Env) => Promise<Response>> = {
  "/api/offers": handleCreateOffer,
  "/api/requests": handleCreateRequest,
  "/api/schools": handleCreateSchool,
  "/api/volunteers": handleCreateVolunteer,
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const handler = ROUTES[url.pathname];

    if (handler) {
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
      }
      return handler(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
