# Pet Buddy onboarding: setup (6 Dec 2026)

What this adds:

- **Website:** after the "Join as a Pet Buddy" form is sent, the form is replaced by the Google Play and App Store
  buttons, so the applicant can join straight away. `https://petlifeindia.co/app` is one link for every phone:
  Android goes to Google Play, iPhone and iPad go to the App Store, and a computer sees both buttons.
- **submit-form:** each new applicant is emailed the app links from hr@petlifeindia.co. (It can also send a WhatsApp
  message, but that is switched off: see step 3.)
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

## 3. WhatsApp: OFF for now (owner decision, 6 Dec 2026)

**Skip this step.** Meta charges for every template message, and there are no paid services for now. Without the two
secrets below, submit-form sends no WhatsApp message and costs nothing. The admin page's per-row **WhatsApp** link
(free, sent from your own WhatsApp) is the way to message applicants.

The rest of this section is kept for the day automatic messages are wanted.

WhatsApp only lets a business start a conversation with a template Meta has approved. In WhatsApp Manager, create:

| Field | Value |
|---|---|
| Name | `pet_buddy_app_links` |
| Category | Utility |
| Language | English (`en`) |
| Body | `Hi {{1}}, thank you for applying to be a Pet Buddy on Petlife! Download the Petlife app to set up your profile: choose Pet Buddy, add your services and prices, and verify your ID.` |
| Sample for {{1}} | `Priya` |
| Button | Visit website, text `Get the app`, static URL `https://petlifeindia.co/app` |

Meta may move it to the Marketing category. It still works, just at the marketing price. The form now asks
applicants to agree to messages by email and WhatsApp.

Once it is **Approved**, set two secrets on the website project. Use the same phone number ID and permanent token as
the app's WhatsApp sender:

```powershell
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_PHONE_NUMBER_ID=<phone number id>
npx.cmd supabase secrets set --project-ref fazxqwlaxrahqpojousl WHATSAPP_ACCESS_TOKEN=<token>
```

If the template gets a different name or language, also set `WHATSAPP_BUDDY_TEMPLATE` or
`WHATSAPP_BUDDY_TEMPLATE_LANG`. The admin page shows "WhatsApp failed" with Meta's error code if a send is refused.
Code 132001 means the template name or language doesn't match.

Until then, every row on the admin page has a **WhatsApp** link. It opens a chat in your own WhatsApp with the app
link already typed in.

## 4. Check

1. Send the form once from petlifeindia.co with your own email and number. You should see the store buttons, get the
   welcome email from hr@petlifeindia.co (and the WhatsApp message, if step 3 is done), and HR should get the usual
   notice.
2. Open the admin panel → Onboarding → **Website applications**. The test row should show "Welcome email".
