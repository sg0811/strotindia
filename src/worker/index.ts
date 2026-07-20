import type { Env } from "./lib/env";
import { handleCreateOffer } from "./api/offers";
import { handleCreateRequest } from "./api/requests";
import { handleCreateSchool } from "./api/schools";
import { handleCreateVolunteer } from "./api/volunteers";
import { handleAdminLogin, handleAdminLogout, handleAdminMe } from "./api/admin/auth";
import { handleListOffers, handleGetOffer, handleUpdateOffer } from "./api/admin/offers";
import { handleListRequests, handleGetRequest, handleUpdateRequest } from "./api/admin/requests";
import { handleListSchools, handleGetSchool, handleUpdateSchool, handleCreateSchoolAdmin } from "./api/admin/schools";
import { handleListVolunteers, handleUpdateVolunteer } from "./api/admin/volunteers";
import { handleListMatches, handleCreateMatch, handleUpdateMatch } from "./api/admin/matches";
import { handleListAdmins, handleCreateAdmin, handleDeleteAdmin } from "./api/admin/admins";
import { handleExport } from "./api/admin/export";
import { handleGetImage } from "./api/admin/images";
import { handleSendSchoolOutreach, handleSendCombinedSchoolOutreach, handleSendOfferThankYou } from "./api/admin/outreach";
import { jsonResponse } from "./lib/validate";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const seg = path.split("/").filter(Boolean); // e.g. ["api","admin","offers","STROT-O-2026-0001"]

    try {
      // ---- public form submissions ----
      if (method === "POST" && path === "/api/offers") return await handleCreateOffer(request, env);
      if (method === "POST" && path === "/api/requests") return await handleCreateRequest(request, env);
      if (method === "POST" && path === "/api/schools") return await handleCreateSchool(request, env);
      if (method === "POST" && path === "/api/volunteers") return await handleCreateVolunteer(request, env);

      // ---- admin auth ----
      if (method === "POST" && path === "/api/admin/login") return await handleAdminLogin(request, env);
      if (method === "POST" && path === "/api/admin/logout") return await handleAdminLogout();
      if (method === "GET" && path === "/api/admin/me") return await handleAdminMe(request, env);

      // ---- admin: offers ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "offers") {
        if (seg.length === 3 && method === "GET") return await handleListOffers(request, env);
        if (seg.length === 4 && method === "GET") return await handleGetOffer(request, env, seg[3]);
        if (seg.length === 4 && method === "PATCH") return await handleUpdateOffer(request, env, seg[3]);
        if (seg.length === 5 && seg[4] === "send-thank-you" && method === "POST") {
          return await handleSendOfferThankYou(request, env, seg[3]);
        }
      }

      // ---- admin: requests ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "requests") {
        if (seg.length === 3 && method === "GET") return await handleListRequests(request, env);
        if (seg.length === 4 && method === "GET") return await handleGetRequest(request, env, seg[3]);
        if (seg.length === 4 && method === "PATCH") return await handleUpdateRequest(request, env, seg[3]);
      }

      // ---- admin: schools ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "schools") {
        if (seg.length === 3 && method === "GET") return await handleListSchools(request, env);
        if (seg.length === 3 && method === "POST") return await handleCreateSchoolAdmin(request, env);
        if (seg.length === 4 && seg[3] === "send-combined-outreach" && method === "POST") {
          return await handleSendCombinedSchoolOutreach(request, env);
        }
        if (seg.length === 4 && method === "GET") return await handleGetSchool(request, env, seg[3]);
        if (seg.length === 4 && method === "PATCH") return await handleUpdateSchool(request, env, seg[3]);
        if (seg.length === 5 && seg[4] === "send-welcome" && method === "POST") {
          return await handleSendSchoolOutreach(request, env, seg[3]);
        }
      }

      // ---- admin: volunteers ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "volunteers") {
        if (seg.length === 3 && method === "GET") return await handleListVolunteers(request, env);
        if (seg.length === 4 && method === "PATCH") return await handleUpdateVolunteer(request, env, seg[3]);
      }

      // ---- admin: matches ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "matches") {
        if (seg.length === 3 && method === "GET") return await handleListMatches(request, env);
        if (seg.length === 3 && method === "POST") return await handleCreateMatch(request, env);
        if (seg.length === 4 && method === "PATCH") return await handleUpdateMatch(request, env, seg[3]);
      }

      // ---- admin: admin-user management (super_admin only, enforced inside handlers) ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "admins") {
        if (seg.length === 3 && method === "GET") return await handleListAdmins(request, env);
        if (seg.length === 3 && method === "POST") return await handleCreateAdmin(request, env);
        if (seg.length === 4 && method === "DELETE") return await handleDeleteAdmin(request, env, seg[3]);
      }

      // ---- admin: CSV export ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "export" && seg.length === 4 && method === "GET") {
        return await handleExport(request, env, seg[3]);
      }

      // ---- admin: image proxy ----
      if (seg[0] === "api" && seg[1] === "admin" && seg[2] === "images" && seg.length === 4 && method === "GET") {
        return await handleGetImage(request, env, seg[3]);
      }

      if (path.startsWith("/api/")) {
        return jsonResponse({ ok: false, error: "Not found" }, 404);
      }
    } catch (err) {
      console.error("unhandled worker error", err);
      if (path.startsWith("/api/")) {
        return jsonResponse({ ok: false, error: "Something went wrong on our end." }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
