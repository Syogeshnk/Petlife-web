// Petlife website — Pet Buddy applications for the admin panel (owner 6 Dec 2026).
//
// The website's forms live in this project (fazxqwlaxrahqpojousl); the admin panel signs in on the APP's
// Production project. So this function asks Production who the caller is, every time:
//   1. GET  {APP}/auth/v1/user                      with the operator's own access token → their email
//   2. POST {APP}/functions/v1/admin-auth {status}  → { admin, role, mfa }: an admin whose emailed code is fresh
// Nothing here trusts the browser: no row leaves this project unless Production says "admin, verified".
// The Production address is fixed below (or APP_SUPABASE_URL), never taken from the request.
//
// Actions (POST { action, params }):
//   list → { rows, sender, whatsapp_configured, emails_today }       any admin role
//        emails_today: what this project has sent since Resend's day began (00:00 UTC), against the free plan's 100.
//   send { ids[1..50], subject, body } → { sent, error, skipped }   onboarder, ops_admin, super_admin
//        {first_name}, {name} and {service} in the subject or body are filled per applicant; one Resend batch.
//
// Deploy:  supabase functions deploy buddy-applications --no-verify-jwt --project-ref fazxqwlaxrahqpojousl
//          (--no-verify-jwt because the caller's token is from the app's project, not this one; step 1 checks it)
// Secrets: RESEND_API_KEY (already set for submit-form). Optional: APPLICANT_FROM (default Petlife India <hr@…>).
// Tables:  website_buddy_applications + website_buddy_emails (20261206000000_buddy_onboarding.sql).

import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  APPLICANT_FROM_DEFAULT,
  fillPlaceholders,
  isEmail,
  sendResendBatch,
  textToEmailHtml,
} from "../_shared/buddyOnboarding.ts";

const APP_URL = (Deno.env.get("APP_SUPABASE_URL") ?? "https://hzpmdxvjxslwimznvzxk.supabase.co").replace(/\/+$/, "");
const SEND_ROLES = ["onboarder", "ops_admin", "super_admin"];
const MAX_PER_SEND = 50;

const ALLOWED_ORIGINS = ["https://petlifeindia.co", "https://www.petlifeindia.co"];

function corsHeaders(origin: string | null): Record<string, string> {
  // The panel's own `npm run dev` runs on localhost.
  const isLocal = !!origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const allow = origin && (ALLOWED_ORIGINS.includes(origin) || isLocal) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-jwt, x-admin-apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

const reply = (status: number, body: Record<string, unknown>, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders(origin) } });

type Caller = { email: string; role: string };

/** Ask Production who this is. A string is a refusal code. */
async function whoIsCalling(req: Request): Promise<Caller | { refuse: string; status: number }> {
  const jwt = req.headers.get("x-admin-jwt") ?? "";
  const apikey = req.headers.get("x-admin-apikey") ?? "";
  if (!jwt || !apikey) return { refuse: "unauthorized", status: 401 };
  const headers = { apikey, Authorization: `Bearer ${jwt}` };

  try {
    const userRes = await fetch(`${APP_URL}/auth/v1/user`, { headers });
    if (!userRes.ok) return { refuse: "unauthorized", status: 401 };
    const user = await userRes.json();

    const statusRes = await fetch(`${APP_URL}/functions/v1/admin-auth`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status" }),
    });
    const status = await statusRes.json().catch(() => ({}));
    if (!statusRes.ok || status?.ok !== true) {
      return { refuse: statusRes.status === 403 ? "forbidden" : "unauthorized", status: statusRes.status === 403 ? 403 : 401 };
    }
    if (status.data?.admin !== true) return { refuse: "forbidden", status: 403 };
    if (status.data?.mfa !== true) return { refuse: "mfa_required", status: 403 };
    return { email: String(user?.email ?? user?.id ?? "unknown").slice(0, 200), role: String(status.data.role ?? "") };
  } catch (e) {
    console.error("admin check failed", e instanceof Error ? e.name : "unknown");
    return { refuse: "admin_check_unavailable", status: 503 };
  }
}

const COLUMNS =
  "id, created_at, name, service, phone, email, location, experience_years, note, email_sent, " +
  "welcome_email_sent_at, whatsapp_sent_at, whatsapp_error, onboarding_email_count, last_onboarding_email_at, last_onboarding_email_by";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Resend's free plan: 100 emails a day, counted per UTC calendar day (it resets at 00:00 UTC = 05:30 IST).
const DAILY_LIMIT = 100;

type CountQuery = PromiseLike<{ count: number | null; error: { code?: string } | null }>;

/**
 * Emails this project has sent today, from its own records (owner 6 Dec 2026: show the count, warn before passing 100).
 * Each part is null when it could not be read; `complete` says whether the total covers every part.
 */
// deno-lint-ignore no-explicit-any
async function emailsToday(db: any) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const since = start.toISOString();
  const count = async (q: CountQuery): Promise<number | null> => {
    const { count, error } = await q;
    if (error) console.error("email count failed", error.code);
    return error ? null : count ?? 0;
  };
  const head = { count: "exact" as const, head: true };
  const [onboarding, welcome, buddyNotices, contactNotices, jobNotices] = await Promise.all([
    // Sent from the admin page (one row per email; refused ones are ok = false).
    count(db.from("website_buddy_emails").select("id", head).eq("ok", true).gte("created_at", since)),
    // The welcome email submit-form sends each new Pet Buddy applicant.
    count(db.from("website_buddy_applications").select("id", head).gte("welcome_email_sent_at", since)),
    // The notice to HR for every form sent on the website.
    count(db.from("website_buddy_applications").select("id", head).eq("email_sent", true).gte("created_at", since)),
    count(db.from("website_contact_messages").select("id", head).eq("email_sent", true).gte("created_at", since)),
    count(db.from("website_job_applications").select("id", head).eq("email_sent", true).gte("created_at", since)),
  ]);
  const noticeParts = [buddyNotices, contactNotices, jobNotices];
  const notices = noticeParts.every((n) => n === null) ? null : noticeParts.reduce<number>((s, n) => s + (n ?? 0), 0);
  const parts = [onboarding, welcome, notices];
  return {
    since,
    limit: DAILY_LIMIT,
    onboarding,
    welcome,
    notices,
    total: parts.reduce<number>((s, n) => s + (n ?? 0), 0),
    complete: [onboarding, welcome, ...noticeParts].every((n) => n !== null),
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return reply(405, { ok: false, error: "method_not_allowed" }, origin);

  const caller = await whoIsCalling(req);
  if ("refuse" in caller) return reply(caller.status, { ok: false, error: caller.refuse }, origin);

  let action = "";
  let params: Record<string, unknown> = {};
  try {
    const body = await req.json();
    action = String(body?.action ?? "");
    params = body?.params && typeof body.params === "object" ? body.params : {};
  } catch {
    return reply(400, { ok: false, error: "invalid_body" }, origin);
  }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  if (action === "list") {
    const { data, error } = await db
      .from("website_buddy_applications")
      .select(COLUMNS)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) {
      // 42703 = a column is missing: the 6 Dec SQL has not been run on this project yet.
      console.error("list failed", error.code);
      return reply(500, { ok: false, error: error.code === "42703" ? "needs_migration" : "list_failed" }, origin);
    }
    return reply(200, {
      ok: true,
      data: {
        rows: data ?? [],
        sender: Deno.env.get("APPLICANT_FROM") ?? APPLICANT_FROM_DEFAULT,
        whatsapp_configured: !!(Deno.env.get("WHATSAPP_ACCESS_TOKEN") && Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")),
        emails_today: await emailsToday(db),
      },
    }, origin);
  }

  if (action === "send") {
    if (!SEND_ROLES.includes(caller.role)) return reply(403, { ok: false, error: "insufficient_role" }, origin);

    const ids = Array.isArray(params.ids) ? [...new Set(params.ids.map(String))] : [];
    const subject = typeof params.subject === "string" ? params.subject.trim() : "";
    const body = typeof params.body === "string" ? params.body.replace(/\r\n/g, "\n").trim() : "";
    if (ids.length === 0) return reply(400, { ok: false, error: "no_recipients" }, origin);
    if (ids.length > MAX_PER_SEND) return reply(400, { ok: false, error: "too_many_recipients" }, origin);
    if (!ids.every((id) => UUID.test(id))) return reply(400, { ok: false, error: "invalid_ids" }, origin);
    if (subject.length < 1 || subject.length > 200) return reply(400, { ok: false, error: "invalid_subject" }, origin);
    if (body.length < 10 || body.length > 5000) return reply(400, { ok: false, error: "invalid_body_text" }, origin);

    const { data: apps, error } = await db
      .from("website_buddy_applications")
      .select("id, name, service, email, onboarding_email_count")
      .in("id", ids);
    if (error) {
      console.error("send lookup failed", error.code);
      return reply(500, { ok: false, error: error.code === "42703" ? "needs_migration" : "lookup_failed" }, origin);
    }
    const found = (apps ?? []).filter((a) => isEmail(a.email));
    if (found.length === 0) return reply(404, { ok: false, error: "not_found" }, origin);

    const emails = found.map((a) => {
      const s = fillPlaceholders(subject, a);
      const t = fillPlaceholders(body, a);
      return { to: a.email, subject: s, text: t, html: textToEmailHtml(t) };
    });
    const sent = await sendResendBatch(emails);
    const now = new Date().toISOString();

    // The record first: one row per email, sent or refused, with exactly what it said.
    const { error: logError } = await db.from("website_buddy_emails").insert(found.map((a, i) => ({
      application_id: a.id,
      to_email: a.email,
      subject: emails[i].subject,
      body: emails[i].text,
      sent_by: caller.email,
      resend_id: sent.ok ? sent.ids[i] ?? null : null,
      ok: sent.ok,
      error: sent.ok ? null : sent.error,
    })));
    if (logError) console.error("email log not saved", logError.code);

    if (sent.ok) {
      for (const a of found) {
        await db.from("website_buddy_applications").update({
          onboarding_email_count: (a.onboarding_email_count ?? 0) + 1,
          last_onboarding_email_at: now,
          last_onboarding_email_by: caller.email,
        }).eq("id", a.id);
      }
    }

    const foundIds = new Set(found.map((a) => a.id));
    return reply(200, {
      ok: true,
      data: {
        sent: sent.ok ? found.length : 0,
        error: sent.ok ? null : sent.error,
        skipped: ids.filter((id) => !foundIds.has(id)),
      },
    }, origin);
  }

  return reply(400, { ok: false, error: "unknown_action" }, origin);
});
