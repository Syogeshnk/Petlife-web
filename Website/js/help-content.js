/* Petlife "Ask us" helper: the questions and answers (owner 6 Dec 2026).
 *
 * This is the only file to edit when an answer changes. js/help.js draws the panel from it.
 *
 * HOW TO EDIT
 * - Each topic has a title, a one-line blurb and a list of items. Each item is one question:
 *     q         the question, as the visitor sees it (also the email subject: "Question from the website: <q>")
 *     a         the answer: a list of paragraphs. A paragraph that is itself a list ["…", "…"] shows as bullet points.
 *     links     optional buttons under the answer: { label, href }. Only two kinds of href are shown:
 *               a page on this site ("/privacy", "/#join") or an email to a petlifeindia.co address
 *               ("mailto:info@petlifeindia.co"). Anything else is left out, so a link can never point elsewhere.
 *     keywords  extra words that help the search box find this question. Visitors never see them.
 *     confirm   while this is set, the question is HIDDEN from visitors. Delete the line to show it.
 * - Answers are plain text: no HTML. A typo can't break the page, it just shows as typed.
 * - Every answer automatically ends with "Still need help?" and the email link below. Don't add it by hand.
 * - Keep facts to what the website and the app already say. Contact is by email only: no phone numbers or chat links.
 * - Visitors see a change within an hour (the site's cache rule for js/). No version bump is needed for this file.
 *
 * support@petlifeindia.co: the site's Delete account page and Privacy Policy name it, but on 6 Dec 2026 nothing in the
 * repos confirmed a Cloudflare Email Routing rule for it, so this helper sends everyone to info@petlifeindia.co.
 * Once support@ is confirmed, the two answers marked "support@" below can name it again.
 */
(function () {
  "use strict";

  // Used in two topics, so it is written once.
  const deleteAccount = {
    q: "How do I delete my account?",
    a: [
      "In the app, go to Profile → the gear (Settings) → Delete Account. It happens straight away and can't be undone.",
      "You can't delete it while a booking is in progress or a safety report you're part of is open.",
      // support@: the Delete account page says support@petlifeindia.co here.
      "Without the app, email info@petlifeindia.co from your account's email with the subject \"Delete my account\". We reply within 30 days.",
    ],
    links: [{ label: "Delete account page", href: "/delete-account" }],
    keywords: "delete deletion remove close account data erase deactivate cancel account",
  };

  const getApp = { label: "Get the app", href: "/app" };

  window.PETLIFE_HELP = {
    // The "Still need help?" email link at the end of every answer.
    email: "info@petlifeindia.co",

    topics: [
      {
        id: "parents",
        title: "Pet Parents",
        blurb: "Booking, safety, payments and your account",
        items: [
          {
            q: "What is Petlife?",
            a: [
              "Petlife is a free app that connects you directly with verified Pet Buddies near you: vets, dog walkers, groomers, trainers, boarding, pet taxi and pet shops. You can also meet pets waiting to be adopted.",
            ],
            links: [getApp],
            keywords: "about app company platform services vet walker groomer trainer boarding taxi shop",
          },
          {
            q: "Which cities is Petlife in?",
            a: ["Petlife works across India. Open the app to see the verified Pet Buddies near you."],
            links: [getApp],
            // Search words only, never shown: so a visitor who types their city still finds this answer.
            keywords: "city cities town where location area available india near nearby serve service delhi ncr noida gurgaon gurugram mumbai pune bengaluru bangalore hyderabad chennai kolkata ahmedabad jaipur lucknow nashik mangaluru mangalore goa chandigarh indore kochi",
          },
          {
            q: "How does booking work?",
            a: [
              "Open the app and tap the paw (or Explore) to see verified Pet Buddies near you. Open a profile, tap Book, and pick the service, your pet and a time.",
              "The Pet Buddy accepts or declines, and you're both notified. Each visit starts with a code you read out to your Pet Buddy, and afterwards you review each other.",
            ],
            keywords: "book booking request appointment schedule start hire find",
          },
          {
            q: "What are the start and completion codes?",
            a: [
              "The app gives you one code to start the visit and another to finish it. When your Pet Buddy arrives, read them the start code; at the end, share the completion code the same way.",
              "Never share a code early: the codes protect you both if there's a dispute.",
            ],
            keywords: "code codes otp pin start completion finish visit share arrive",
          },
          {
            q: "How long does a Pet Buddy have to reply?",
            a: [
              "Your request shows the time they have to reply by: a few hours, and less when the booking is soon. A reply time never falls between 10 PM and 7 AM; it moves to 9 AM.",
              "If they don't reply in time, the request ends and you can book someone else.",
            ],
            keywords: "reply respond response accept wait time deadline expire expired pending hours",
          },
          {
            q: "How are Pet Buddies verified?",
            a: [
              "Every Pet Buddy verifies a government ID before they appear in search. They use DigiLocker (Aadhaar) or upload photos of an ID, plus a selfie that a Petlife reviewer checks by hand.",
              "Their phone number is verified over WhatsApp, and vets and trainers can add credentials that we check separately. Verified Buddies carry a ✔ badge.",
              "Verification confirms who someone is; it isn't a background check, so read their reviews and meet them first.",
            ],
            keywords: "verify verified verification id aadhaar digilocker kyc safe trust badge check background selfie",
          },
          {
            q: "What does Petlife cost, and how do I pay?",
            a: [
              "Petlife is free for Pet Parents: no booking charge, no platform fee, no surge pricing.",
              "You agree a price with your Pet Buddy and pay them directly, in full: cash, UPI or whatever suits you both. Petlife doesn't take, hold or refund payments.",
            ],
            keywords: "cost price free fee fees charge pay payment paying upi cash money refund",
          },
          {
            q: "Who sets the price?",
            a: [
              "Each Pet Buddy sets their own prices. The price on a booking is a quote you agree between you, and so are any cancellation terms or refunds.",
            ],
            keywords: "price prices pricing rate rates quote set charge expensive refund",
          },
          {
            q: "What is the SOS button?",
            a: [
              "The red SOS button in the app alerts Petlife Support straight away. Depending on what's happening, the other person on the booking and your emergency contacts are told too. Emergency contacts are up to three people you add in Settings. Your location at that moment goes only to Petlife's safety team; your emergency contacts are told who raised it, never where you are.",
            ],
            keywords: "sos emergency danger unsafe alert panic urgent safety contacts",
          },
          {
            q: "How do I stay safe, and how do I report someone?",
            a: [
              "Read reviews and meet before you hand over your pet, and tell your Pet Buddy about any biting or aggression in your pet's past.",
              "To report or block someone, tap ⋮ on their profile or in the chat, or use Help & Support on the booking. Reports are confidential. You can also email info@petlifeindia.co.",
            ],
            keywords: "safe safety report block abuse complaint harass problem issue behaviour bite aggressive",
          },
          {
            q: "How do I cancel a booking?",
            a: [
              "Open the booking and tap Cancel. You can add a short reason, and your Pet Buddy is notified.",
              "Frequent last-minute cancellations affect your reliability on Petlife. Any cancellation charge is between you and your Pet Buddy.",
            ],
            keywords: "cancel cancellation cancelling reschedule change booking refund",
          },
          {
            q: "How do reviews work?",
            a: [
              "After a completed booking, you and your Pet Buddy can review each other once. Reviews stay hidden until both are in (or a short time passes), so neither can influence the other.",
            ],
            keywords: "review reviews rating ratings rate stars feedback",
          },
          {
            q: "Can I adopt a pet?",
            a: [
              "Yes. Adopt a Pet lists indies, rescues and rehomed pets from verified shelters and foster homes near you, so you can meet them before you commit.",
            ],
            keywords: "adopt adoption rescue shelter foster rehome indie puppy kitten",
          },
          {
            q: "Is my location private?",
            a: [
              "Your exact location is never shown to anyone. Pet Buddies appear at an approximate spot, and a Pet Parent's location is never shown publicly.",
              "During a booking, only the Pet Parent on that booking sees the Pet Buddy's live location, and it stops when the visit ends.",
            ],
            keywords: "location privacy private address map gps tracking live track where",
          },
          deleteAccount,
          {
            q: "Does Petlife remind me about vaccinations?",
            a: [
              "Yes. Petlife tracks your pet's vaccination schedule, reminds you before a booster is due, and helps you find a vet nearby.",
            ],
            keywords: "vaccination vaccine vaccines booster reminder health vet records",
          },
        ],
      },

      {
        id: "buddies",
        title: "Pet Buddies",
        blurb: "Joining, verification and getting paid",
        items: [
          {
            q: "How do I join as a Pet Buddy?",
            a: [
              "Get the app at petlifeindia.co/app. Create your account, choose Pet Buddy on \"Who Are You?\", add your services, prices and working hours, verify your government ID, then publish your profile.",
              "Already a Pet Parent on Petlife? Add the Pet Buddy role in Settings.",
            ],
            links: [getApp, { label: "Pet Buddy form", href: "/#join" }],
            keywords: "join become sign signup register apply provider partner work earn buddy",
          },
          {
            q: "What do I need to join?",
            a: [
              "You must be 18 or over. You'll need:",
              [
                "a mobile number, verified over WhatsApp;",
                "a government ID, through DigiLocker (Aadhaar) or photos of an ID, plus a selfie;",
                "your services, prices, working hours and service area.",
              ],
              "Vets and trainers can add credentials, and Pet Taxi drivers add vehicle documents and their licence expiry date.",
            ],
            keywords: "need requirements documents age eligibility id aadhaar licence license vehicle credentials",
          },
          {
            q: "Which services can I offer?",
            a: ["Dog walking, vet care, pet taxi, pet shop, boarding, training and grooming."],
            keywords: "services offer walking walker vet taxi shop boarding training trainer grooming groomer",
          },
          {
            q: "Does Petlife take a commission? How do I get paid?",
            a: [
              "Joining is free and Petlife takes 0% commission today.",
              "The Pet Parent pays you directly, in full: cash, UPI or whatever suits you both. Petlife doesn't handle payments.",
            ],
            keywords: "commission fee fees paid pay payment payout earn earnings money upi cash free",
          },
          {
            q: "How do I set my prices and hours?",
            a: [
              "You set your own services, prices, working hours and service area in the app, and you choose which requests to accept.",
              "The price on a booking is a quote you agree with the Pet Parent.",
            ],
            keywords: "price prices pricing rate hours schedule availability timing area accept",
          },
          {
            q: "How does verification work?",
            a: [
              "There are two ways:",
              [
                "DigiLocker, the Government of India's service: you approve sharing on DigiLocker's own screen, and the name on your Petlife account must exactly match your Aadhaar.",
                "Uploaded photos of a government ID.",
              ],
              "Either way you also take a selfie, which a Petlife reviewer checks by hand. The photos are deleted once the review is decided; we keep only the last 4 digits and the decision.",
              "Then your profile appears in search with a ✔ badge.",
            ],
            keywords: "verify verification kyc id aadhaar digilocker selfie badge document upload review",
          },
          {
            confirm: "OWNER TO CONFIRM",
            q: "How long does verification take?",
            a: ["OWNER TO CONFIRM: nothing published says yet. Hidden until a confirmed answer is written here."],
            keywords: "verification time long days wait approval approved pending",
          },
          {
            q: "I applied with the form on the website. What next?",
            a: [
              "The page shows the app links straight away, and we email them to you as well. Download Petlife, choose Pet Buddy and set up your profile; you'll verify your government ID in the app.",
            ],
            links: [getApp, { label: "Pet Buddy form", href: "/#join" }],
            keywords: "applied application form website next status waiting heard",
          },
          {
            q: "How long do I have to reply to a request?",
            a: [
              "Each request shows the time you have to reply by: a few hours, less when the booking starts soon, and never between 10 PM and 7 AM.",
              "If you don't reply in time, the request ends.",
            ],
            keywords: "reply respond request accept decline deadline time hours expire",
          },
          {
            q: "Am I a Petlife employee?",
            a: ["No. Pet Buddies are independent providers who run their own work. Petlife introduces you to Pet Parents."],
            keywords: "employee employment job contract contractor independent salary staff",
          },
        ],
      },

      {
        id: "general",
        title: "General",
        blurb: "The app, contact, privacy and terms",
        items: [
          {
            q: "How do I get the app?",
            a: [
              "Petlife is on Google Play (Android) and the App Store (iPhone). petlifeindia.co/app opens the right store on your phone.",
            ],
            links: [getApp],
            keywords: "download app install android iphone ios play store apple google",
          },
          {
            q: "How can I contact Petlife?",
            a: [
              // support@: the owner's wording sends account and app questions to support@petlifeindia.co.
              "Email info@petlifeindia.co, including for anything about your account or the app. For jobs and partnerships, email hr@petlifeindia.co.",
              "We usually reply the same day.",
            ],
            links: [
              { label: "Email info@petlifeindia.co", href: "mailto:info@petlifeindia.co" },
              { label: "Email hr@petlifeindia.co", href: "mailto:hr@petlifeindia.co" },
            ],
            keywords: "contact email support help reach talk team human person customer care partnership",
          },
          {
            q: "Where is the Privacy Policy?",
            a: [
              "Our Privacy Policy explains what we collect, why, who sees it, and how to get a copy or delete it. This website sets no advertising or tracking cookies.",
            ],
            links: [{ label: "Privacy Policy", href: "/privacy" }],
            keywords: "privacy policy data personal information cookies dpdp collect",
          },
          {
            q: "Where are the Terms & Conditions?",
            a: [
              "They cover how Petlife works, what Pet Parents and Pet Buddies agree to, and how bookings and payments work between you.",
            ],
            links: [{ label: "Terms & Conditions", href: "/terms" }],
            keywords: "terms conditions legal agreement rules liability",
          },
          deleteAccount,
          {
            q: "Can I be both a Pet Parent and a Pet Buddy?",
            a: ["Yes. It's one account with two modes; switch any time from your profile."],
            keywords: "both roles switch mode parent buddy two accounts dual",
          },
          {
            q: "Do you have jobs?",
            a: ["See the Careers page, or email hr@petlifeindia.co."],
            links: [{ label: "Careers", href: "/careers" }],
            keywords: "jobs job career careers hiring internship work vacancy",
          },
          {
            q: "Am I talking to a person?",
            a: [
              "No. This helper shows set answers and doesn't save anything you type. To reach a person, email us using the link below.",
            ],
            keywords: "person human bot chatbot ai real agent talk chat live",
          },
        ],
      },
    ],
  };
})();
