# Pet Buddy onboarding: setup (6 Dec 2026)

What this adds:

- **Website:** after the "Join as a Pet Buddy" form is sent, the form is replaced by the Google Play and App Store
  buttons, so the applicant can join straight away. `https://petlifeindia.co/app` is one link for every phone:
  Android goes to Google Play, iPhone and iPad go to the App Store, and a computer sees both buttons.
- **submit-form:** each new applicant is emailed the app links from hr@petlifeindia.co. (It can also send a WhatsApp
  message automatically: see step 3c.)
- **buddy-applications:** a new function for the admin panel's **Website applications** page. It lists the
  applications and emails the onboarding message to the ones you tick. It only answers callers whose app sign-in
  belongs to an admin with a fresh emailed code. It checks that with the app's Production project on every call.

All of this lives in the website's own Supabase project (`fazxqwlaxrahqpojousl`, the website's Supabase login),
not the app's.

## 1. Database (once)

In the website project open **SQL Editor**, paste `migrations/20261206000000_buddy_onboarding.sql` and run it. It is
safe to run twice.

## 2. Deploy the two functions

From PowerShell, signed in to the website's Supabase account (`npx.cmd supabase login`):

```powershell
cd "E:\Pet_Life_India\Petlife web\Petlife-web\Website"
npx.cmd supabase functions deploy submit-form --no-verify-jwt --use-api --project-ref fazxqwlaxrahqpojousl
npx.cmd supabase functions deploy buddy-applications --no-verify-jwt --use-api --project-ref fazxqwlaxrahqpojousl
```

`--no-verify-jwt` is needed on both. The website form sends a publishable key, which is not a JWT. The admin page
sends the app's sign-in, which this project cannot verify, so buddy-applications checks it with the app instead.

Both functions use the `RESEND_API_KEY` that is already set. Resend's free plan allows 100 emails a day in total,
counted per UTC day (it resets at 5:30 am IST). Each application now uses two of them: the notice to HR and the
welcome email. The admin page shows how many went out today and warns before a send that would pass 100.

## 3. WhatsApp from the admin page (owner, 6 Dec 2026 evening)

The morning decision was no WhatsApp at all, because Meta charges for every template message. In the evening the owner
asked for a **Send WhatsApp** button per applicant and **Send WhatsApp to selected** (up to 50) on the admin page. Each
send is confirmed first, with the count, and the page asks "Already sent on <date>. Send again?" before a repeat.

**a. The table for the send log (once).** In the website project open **SQL Editor**, paste
`migrations/20261206010000_buddy_whatsapp_log.sql` and run it. It is safe to run twice. buddy-applications refuses to
send until this table exists, because every attempt is recorded there first: who sent it, when, and Meta's answer.

**b. The template and secrets.** The template is `pet_buddy_get_app` (owner, 6 Dec 2026). The code sends it with
exactly **one** body variable, `{{1}}` = the applicant's first name. If the approved template has no variable, or more
than one, Meta refuses every send with code 132000. Set these on the website project, with the same phone number ID and
permanent token as the app's WhatsApp sender:

```powershell
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_PHONE_NUMBER_ID=<phone number id>
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_ACCESS_TOKEN=<token>
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_BUDDY_TEMPLATE=pet_buddy_get_app
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_BUDDY_TEMPLATE_LANG=<the template's language code>
```

The language must be the exact code the template was approved in (`en`, `en_US`, …). A mismatch is code 132001.

**c. Automatic messages from the form.** submit-form sends the same template to every new applicant whenever the two
secrets above exist. To keep sends to the admin page only, deploy submit-form from the commit that adds the
`WHATSAPP_BUDDY_AUTO` switch: with that commit, the form sends WhatsApp only if `WHATSAPP_BUDDY_AUTO=on` is also set.

**What the admin page shows:** a WhatsApp status per applicant ("Sent <date time>", "Failed: <reason>" or "Not sent"),
whether the applicant agreed on the form (the WhatsApp line went live at 5:35 pm IST on 6 Dec 2026; applications from
5:45 pm IST count as agreed, earlier ones show "No WhatsApp consent recorded"), and "WhatsApp sent today: N" from
midnight IST.

The per-row **WhatsApp** link stays: it opens a chat in your own WhatsApp with the app link typed in, at no cost.

## 4. Check

1. Send the form once from petlifeindia.co with your own email and number. You should see the store buttons, get the
   welcome email from hr@petlifeindia.co, and HR should get the usual notice. A WhatsApp message comes too only if
   automatic messages are on (step 3c).
2. Open the admin panel → Onboarding → **Website applications**. The test row should show "Welcome email".
3. With step 3 done: tick your own test row, press **Send WhatsApp to selected**, confirm, and check the message
   arrives. The row then shows "Sent <date time>", and "WhatsApp sent today" goes up by one.
