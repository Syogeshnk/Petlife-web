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
//        Also (owner 6 Dec 2026, evening): whatsapp_log (the latest attempts), whatsapp_today, whatsapp_template and
//        whatsapp_consent_since. Each is null when it could not be read (e.g. the WhatsApp table is not created yet).
//   send { ids[1..50], subject, body } → { sent, error, skipped }   onboarder, ops_admin, super_admin
//        {first_name}, {name} and {service} in the subject or body are filled per applicant; one Resend batch.
//   send_whatsapp { ids[1..50], resend? } → { sent, failed, results, already_sent, skipped, stopped, not_attempted }
//        onboarder, ops_admin, super_admin. The approved template (_shared/buddyOnboarding.ts buddyTemplate), one
//        message per applicant, one after another. Applicants already sent it are skipped unless resend is true (the
//        panel asks "Already sent on <date>. Send again?" first). Every attempt is a row in website_buddy_whatsapp,
//        written BEFORE the call to Meta; no row, no send. A send that fails for a reason every other one would share
//        (not set up, bad token, wrong template) stops the rest, which come back in not_attempted.
//
// Deploy:  supabase functions deploy buddy-applications --no-verify-jwt --project-ref fazxqwlaxrahqpojousl
//          (--no-verify-jwt because the caller's token is from the app's project, not this one; step 1 checks it)
// Secrets: RESEND_API_KEY (already set for submit-form). Optional: APPLICANT_FROM (default Petlife India <hr@…>).
//          WhatsApp: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_BUDDY_TEMPLATE (pet_buddy_get_app),
//          WHATSAPP_BUDDY_TEMPLATE_LANG (default en).
// Tables:  website_buddy_applications + website_buddy_emails (20261206000000_buddy_onboarding.sql),
//          website_buddy_whatsapp (20261206010000_buddy_whatsapp_log.sql).

import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  APPLICANT_FROM_DEFAULT,
  buddyTemplate,
  fillPlaceholders,
  isEmail,
  sendBuddyWhatsApp,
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

/**
 * WhatsApp consent: the form has no consent field. Since commit b003c0f the Pet Buddy form says "By applying you agree
 * that we can send you the app links and updates about your application by email and WhatsApp". It went live with the
 * push at 17:35 IST on 6 Dec 2026, so applications from 17:45 IST (12:15 UTC; ten minutes for the deploy and open
 * pages) were sent with that line on the page. This time is inferred from the push, not recorded per applicant.
 */
const WHATSAPP_CONSENT_SINCE = "2026-12-06T12:15:00.000Z";

/** Errors every later send would share: stop instead of logging the same refusal 50 times. */
const WHATSAPP_STOP_ERRORS = ["not_configured", "graph_190", "graph_132001", "graph_132000"];

const IST_OFFSET_MS = 330 * 60 * 1000;

/** The start of today in India (00:00 IST) as an ISO time. */
function istMidnight(now = Date.now()): string {
  const ist = new Date(now + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS).toISOString();
}

type AppRow = { id: string; created_at: string; whatsapp_sent_at: string | null };

/**
 * WhatsApp messages Meta accepted today (since 00:00 IST): from this page (website_buddy_whatsapp) and automatic ones
 * from submit-form (an application of today whose whatsapp_sent_at is within 10 minutes of when it came in). Each part
 * is null when it could not be read.
 */
// deno-lint-ignore no-explicit-any
async function whatsappToday(db: any, rows: AppRow[]) {
  const since = istMidnight();
  const count = async (ok: boolean): Promise<number | null> => {
    const { count, error } = await db.from("website_buddy_whatsapp").select("id", { count: "exact", head: true })
      .eq("ok", ok).gte("created_at", since);
    if (error) console.error("whatsapp count failed", error.code);
    return error ? null : count ?? 0;
  };
  const [page, refused] = await Promise.all([count(true), count(false)]);
  const automatic = rows.filter((r) =>
    r.created_at >= since && r.whatsapp_sent_at &&
    Date.parse(r.whatsapp_sent_at) - Date.parse(r.created_at) < 10 * 60 * 1000
  ).length;
  return { since, page, automatic, refused, total: (page ?? 0) + automatic, complete: page !== null };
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
    const rows = (data ?? []) as unknown as AppRow[];
    // The latest attempts from this page, for "last sent by" on each row. Soft: before the 6 Dec evening SQL the
    // table does not exist, and the list still loads (whatsapp_log null).
    const log = await db
      .from("website_buddy_whatsapp")
      .select("application_id, created_at, sent_by, ok, error, resend")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (log.error) console.error("whatsapp log read failed", log.error.code);
    const [emails, whatsapp] = await Promise.all([
      emailsToday(db),
      log.error ? Promise.resolve(null) : whatsappToday(db, rows),
    ]);
    return reply(200, {
      ok: true,
      data: {
        rows,
        sender: Deno.env.get("APPLICANT_FROM") ?? APPLICANT_FROM_DEFAULT,
        whatsapp_configured: !!(Deno.env.get("WHATSAPP_ACCESS_TOKEN") && Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")),
        emails_today: emails,
        whatsapp_log: log.error ? null : log.data ?? [],
        whatsapp_today: whatsapp,
        whatsapp_template: buddyTemplate(),
        whatsapp_consent_since: WHATSAPP_CONSENT_SINCE,
      },
    }, origin);
  }

  if (action === "send_whatsapp") {
    if (!SEND_ROLES.includes(caller.role)) return reply(403, { ok: false, error: "insufficient_role" }, origin);

    const ids = Array.isArray(params.ids) ? [...new Set(params.ids.map(String))] : [];
    const resend = params.resend === true;
    if (ids.length === 0) return reply(400, { ok: false, error: "no_recipients" }, origin);
    if (ids.length > MAX_PER_SEND) return reply(400, { ok: false, error: "too_many_recipients" }, origin);
    if (!ids.every((id) => UUID.test(id))) return reply(400, { ok: false, error: "invalid_ids" }, origin);

    // No record, no send: the attempt log must exist before anything goes to Meta (each message costs money).
    const probe = await db.from("website_buddy_whatsapp").select("id", { count: "exact", head: true }).limit(1);
    if (probe.error) {
      console.error("whatsapp log unavailable", probe.error.code);
      return reply(500, { ok: false, error: "needs_whatsapp_table" }, origin);
    }

    const { data: apps, error } = await db
      .from("website_buddy_applications")
      .select("id, name, phone, whatsapp_sent_at")
      .in("id", ids);
    if (error) {
      console.error("whatsapp lookup failed", error.code);
      return reply(500, { ok: false, error: error.code === "42703" ? "needs_migration" : "lookup_failed" }, origin);
    }
    // In the order the operator picked them, so a stop leaves the later picks unsent.
    const found = ((apps ?? []) as Array<{ id: string; name: string | null; phone: string | null; whatsapp_sent_at: string | null }>)
      .sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
    const foundIds = new Set(found.map((a) => a.id));
    const alreadySent = found.filter((a) => a.whatsapp_sent_at).map((a) => a.id);
    const targets = resend ? found : found.filter((a) => !a.whatsapp_sent_at);
    const template = buddyTemplate();

    const results: Array<{ id: string; ok: boolean; error: string | null }> = [];
    let stopped: string | null = null;
    for (const a of targets) {
      if (stopped) break;
      // The record first, as "sending"; updated with Meta's answer below.
      const { data: logRow, error: logError } = await db.from("website_buddy_whatsapp").insert({
        application_id: a.id,
        template: template.name.slice(0, 100),
        language: template.language.slice(0, 20),
        sent_by: caller.email,
        ok: false,
        error: "sending",
        resend: !!a.whatsapp_sent_at,
      }).select("id").single();
      if (logError || !logRow) {
        console.error("whatsapp log not saved", logError?.code);
        results.push({ id: a.id, ok: false, error: "log_failed" });
        continue;
      }

      const sent = await sendBuddyWhatsApp(String(a.phone ?? ""), String(a.name ?? ""));
      const err = sent.ok ? null : sent.error.slice(0, 120);
      const { error: doneError } = await db.from("website_buddy_whatsapp")
        .update({ ok: sent.ok, error: err, wa_message_id: sent.ok ? (sent.id ?? null) : null })
        .eq("id", logRow.id);
      if (doneError) console.error("whatsapp log not updated", doneError.code);
      // A failed resend keeps the earlier sent time; the error says the last try failed.
      const { error: rowError } = await db.from("website_buddy_applications")
        .update(sent.ok ? { whatsapp_sent_at: new Date().toISOString(), whatsapp_error: null } : { whatsapp_error: err })
        .eq("id", a.id);
      if (rowError) console.error("whatsapp status not saved", rowError.code);

      results.push({ id: a.id, ok: sent.ok, error: err });
      if (err && WHATSAPP_STOP_ERRORS.includes(err)) stopped = err;
    }

    const attempted = new Set(results.map((r) => r.id));
    return reply(200, {
      ok: true,
      data: {
        sent: results.filter((r) => r.ok).length,
        failed: results.filter((r) => !r.ok).length,
        results,
        already_sent: resend ? [] : alreadySent,
        skipped: ids.filter((id) => !foundIds.has(id)),
        stopped,
        not_attempted: targets.filter((a) => !attempted.has(a.id)).map((a) => a.id),
        template,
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
