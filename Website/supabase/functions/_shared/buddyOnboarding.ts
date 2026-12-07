// Pet Buddy onboarding (owner 6 Dec 2026): the app links, the welcome email, plain-text-to-HTML for the emails
// the admin panel sends, and the WhatsApp template send. Used by submit-form (the moment someone applies) and
// buddy-applications (the admin panel's "Website applications" page).

/** One link for both phones: petlifeindia.co/app sends Android to Google Play and iPhone to the App Store. */
export const APP_LINK = "https://petlifeindia.co/app";
export const PLAY_URL = "https://play.google.com/store/apps/details?id=co.petlife.app&hl=en_IN";
export const APP_STORE_URL = "https://apps.apple.com/in/app/petlife-india/id6839346099";

/** Applicant-facing mail comes from HR, and replies go back to HR. */
export const APPLICANT_FROM_DEFAULT = "Petlife India <hr@petlifeindia.co>";
export const HR_INBOX = "hr@petlifeindia.co";

export const SERVICE_LABELS: Record<string, string> = {
  walker: "Dog Walker",
  vet: "Veterinarian",
  pet_taxi: "Pet Taxi",
  pet_shop: "Pet Shop",
  pet_boarding: "Pet Boarding",
  trainer: "Trainer",
  groomer: "Groomer",
};

/** How the service reads inside a sentence: "a Pet Buddy for dog walking". */
const SERVICE_PHRASES: Record<string, string> = {
  walker: "dog walking",
  vet: "vet care",
  pet_taxi: "pet taxi",
  pet_shop: "your pet shop",
  pet_boarding: "pet boarding",
  trainer: "pet training",
  groomer: "pet grooming",
};

export const servicePhrase = (service: string) => SERVICE_PHRASES[service] ?? "pet care";

/** The first word of the name, for "Hi Priya". Never empty, never with line breaks (WhatsApp refuses those). */
export function firstName(name: string): string {
  const first = name.replace(/[\r\n\t]+/g, " ").trim().split(/\s+/)[0] ?? "";
  return first.slice(0, 40) || "there";
}

export const esc = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

/** Fill {first_name}, {name} and {service} in an operator's subject or body. Unknown braces are left alone. */
export function fillPlaceholders(text: string, a: { name: string; service: string }): string {
  return text
    .replace(/\{first_name\}/g, firstName(a.name))
    .replace(/\{name\}/g, a.name.trim())
    .replace(/\{service\}/g, servicePhrase(a.service));
}

/**
 * Plain text → the website's email card. Blank lines make paragraphs, single line breaks stay, and web
 * addresses become links (escaped first, so nothing the operator types can inject markup).
 */
export function textToEmailHtml(text: string): string {
  const linkify = (s: string) =>
    s.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) => `<a href="${url}" style="color:#1F6B3C">${url}</a>`);
  const paragraphs = text.replace(/\r\n/g, "\n").trim().split(/\n{2,}/).map((p) =>
    `<p style="margin:0 0 14px;font:15px/1.55 sans-serif;color:#1C1C1E">${linkify(esc(p)).replace(/\n/g, "<br>")}</p>`
  );
  return `<div style="background:#F7F3ED;padding:28px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:20px;padding:28px">
      ${paragraphs.join("\n      ")}
    </div></div>`;
}

/**
 * The onboarding email, as plain text with placeholders. The admin panel shows the same text as its default
 * (keep the two in step: admin src/websiteApplications.ts DEFAULT_BODY).
 */
export const ONBOARDING_SUBJECT = "Welcome to Petlife: set up your Pet Buddy profile in the app";
export const ONBOARDING_BODY = `Hi {first_name},

Thank you for applying to join Petlife as a Pet Buddy for {service}. The Petlife app is live on Android and iPhone, so you can set up your Pet Buddy profile today.

Download Petlife: ${APP_LINK}
(It opens Google Play on Android and the App Store on iPhone.)
Android: ${PLAY_URL}
iPhone: ${APP_STORE_URL}

How to get started:
1. Create your account.
2. On "Who Are You?", choose Pet Buddy.
3. Add your name and where you are.
4. Pick your services, set your prices and add your working hours.
5. Verify your identity with Aadhaar or another government ID. Our team checks it before your profile goes live.
6. Review your details and publish.

Why Petlife:
- Free to join, with 0% commission. Pet Parents pay you directly, in full.
- You choose your services, prices, hours and area.
- A verified ID and good reviews help Pet Parents trust you.

If you get stuck at any step, just reply to this email and we'll help.

Regards,
Team Petlife India
https://petlifeindia.co`;

/** The welcome email submit-form sends the moment someone applies. */
export function welcomeEmail(a: { name: string; service: string }) {
  const text = fillPlaceholders(ONBOARDING_BODY, a);
  return { subject: ONBOARDING_SUBJECT, text, html: textToEmailHtml(text) };
}

export type SendResult = { ok: true; id?: string } | { ok: false; error: string };

/** One email through Resend. Returns a result rather than throwing; logs the status only, never the body. */
export async function sendResendEmail(m: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
}): Promise<SendResult> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "email_not_configured" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: m.from ?? Deno.env.get("APPLICANT_FROM") ?? APPLICANT_FROM_DEFAULT,
      to: [m.to],
      subject: m.subject,
      html: m.html,
      ...(m.text ? { text: m.text } : {}),
      reply_to: m.replyTo ?? HR_INBOX,
    }),
  });
  if (!res.ok) {
    let name = `http_${res.status}`;
    try {
      const j = await res.json();
      if (typeof j?.name === "string") name = j.name.slice(0, 60);
    } catch { /* not JSON */ }
    console.error("Resend send failed", res.status, name);
    return { ok: false, error: name };
  }
  const j = await res.json().catch(() => ({}));
  return { ok: true, id: typeof j?.id === "string" ? j.id : undefined };
}

/**
 * Up to 100 emails in ONE Resend request (POST /emails/batch). Resend allows 2 requests a second, so one batch
 * call is what lets the admin panel send to 50 people at once. All or nothing: a refused batch sends none.
 */
export async function sendResendBatch(
  emails: Array<{ to: string; subject: string; html: string; text: string }>,
): Promise<{ ok: true; ids: Array<string | undefined> } | { ok: false; error: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "email_not_configured" };
  const from = Deno.env.get("APPLICANT_FROM") ?? APPLICANT_FROM_DEFAULT;
  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(emails.map((m) => ({
      from,
      to: [m.to],
      subject: m.subject,
      html: m.html,
      text: m.text,
      reply_to: HR_INBOX,
    }))),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const name = typeof j?.name === "string" ? j.name.slice(0, 60) : `http_${res.status}`;
    console.error("Resend batch failed", res.status, name);
    return { ok: false, error: name };
  }
  const data: Array<{ id?: string }> = Array.isArray(j?.data) ? j.data : [];
  return { ok: true, ids: emails.map((_, i) => data[i]?.id) };
}

/**
 * The approved template the Pet Buddy message uses. The owner named it on 6 Dec 2026: WHATSAPP_BUDDY_TEMPLATE =
 * pet_buddy_get_app (the default here too; it was pet_buddy_app_links before). The language must be the one the
 * template was approved in, or Meta answers 132001.
 */
export function buddyTemplate(): { name: string; language: string } {
  return {
    name: Deno.env.get("WHATSAPP_BUDDY_TEMPLATE") ?? "pet_buddy_get_app",
    language: Deno.env.get("WHATSAPP_BUDDY_TEMPLATE_LANG") ?? "en",
  };
}

/**
 * The WhatsApp message with the app link: the template from buddyTemplate(), sent with ONE body parameter, the
 * first name ({{1}}); a template with a different number of variables is refused by Meta (132000). Business-started
 * WhatsApp messages must use a template Meta has approved, and until WHATSAPP_ACCESS_TOKEN and
 * WHATSAPP_PHONE_NUMBER_ID are set on this project this returns not_configured and sends nothing.
 * Meta answering 200 means accepted, not delivered.
 */
export async function sendBuddyWhatsApp(phone10: string, name: string): Promise<SendResult> {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneNumberId) return { ok: false, error: "not_configured" };
  if (!/^[6-9][0-9]{9}$/.test(phone10)) return { ok: false, error: "not_a_mobile_number" };

  const { name: template, language } = buddyTemplate();
  try {
    const res = await fetch(`https://graph.facebook.com/v23.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: `91${phone10}`,
        type: "template",
        template: {
          name: template,
          language: { code: language },
          components: [{ type: "body", parameters: [{ type: "text", text: firstName(name) }] }],
        },
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      // 132001 = no such template / language on the account (not approved yet, or a different language code);
      // 131030 = number not allowed (test mode); 190 = token. Only the code is logged, never the token or number.
      const code = j?.error?.code ?? res.status;
      console.error("WhatsApp send failed", res.status, code);
      return { ok: false, error: `graph_${code}` };
    }
    return { ok: true, id: j?.messages?.[0]?.id };
  } catch (e) {
    console.error("WhatsApp send threw", e instanceof Error ? e.name : "unknown");
    return { ok: false, error: "network" };
  }
}
