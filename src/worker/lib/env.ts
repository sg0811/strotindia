/// <reference types="@cloudflare/workers-types" />

export interface Env {
  DB: D1Database;
  RESOURCE_IMAGES: R2Bucket;
  ASSETS: Fetcher;
  ADMIN_SESSION_SECRET: string;
  RESEND_API_KEY: string;
}
