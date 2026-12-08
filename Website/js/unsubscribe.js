/* https://petlifeindia.co/unsubscribe (owner 8 Dec 2026): the link at the foot of a Petlife outreach email.
   The link is /unsubscribe?p=<project ref>#t=<64 hex characters>. The token stays in the #fragment, which a browser
   never sends to a server, so it is not in this site's logs; it goes only to the Supabase project named by ?p, in the
   body of a POST, and only when the person presses the button. Opening the page changes nothing: mail scanners open
   links, and a link that unsubscribed on opening would opt people out who never asked.
   Only the two Petlife projects are accepted; any other ?p is treated as a broken link, never posted to.
   The function (app repo supabase/functions/outreach-unsubscribe, migration 0430) answers 200 {ok:true}, also for a
   second press; 404 invalid_link for a token it does not know; 400 for a malformed one. */
(function () {
  var PROJECTS = { hzpmdxvjxslwimznvzxk: "live", nftwohnmvjykkpunakcb: "test" };
  var MAILBOX = "hello@petlifeindia.co";

  var ref = new URLSearchParams(window.location.search).get("p") || "";
  var match = /(?:^#|&)t=([0-9a-f]{64})(?:&|$)/.exec(window.location.hash || "");
  var token = match ? match[1] : "";
  var project = Object.prototype.hasOwnProperty.call(PROJECTS, ref) ? PROJECTS[ref] : "";

  var button = document.getElementById("unsubButton");
  var status = document.getElementById("unsubStatus");
  var testNote = document.getElementById("unsubTest");

  // Not the hidden attribute: .btn sets display:inline-flex, which wins over [hidden].
  function hideButton() {
    button.style.display = "none";
  }

  function say(text, ok) {
    status.textContent = text;
    status.className = "form-card__status " + (ok ? "is-ok" : "is-error");
  }

  if (!project || !token) {
    hideButton();
    say(
      "This link is not complete. Open the whole link from the email again, or write to " + MAILBOX +
        " with the subject “unsubscribe” and we will remove you.",
      false
    );
    return;
  }
  if (project === "test") testNote.hidden = false;
  button.disabled = false;

  button.addEventListener("click", function () {
    button.disabled = true;
    button.textContent = "Unsubscribing…";
    status.className = "form-card__status";
    fetch("https://" + ref + ".supabase.co/functions/v1/outreach-unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: token }),
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    })
      .then(function (res) {
        if (res.ok) {
          hideButton();
          say("Done. Petlife will not contact you again, and the details we held about your business are deleted.", true);
          // The token has done its job: take it out of the address bar and the history entry.
          try {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          } catch (e) {
            /* an old browser: harmless */
          }
          return;
        }
        if (res.status === 404 || res.status === 400) {
          hideButton();
          say(
            "This link does not work any more. If Petlife contacts you again, write to " + MAILBOX +
              " with the subject “unsubscribe” and we will remove you.",
            false
          );
          return;
        }
        throw new Error("http " + res.status);
      })
      .catch(function () {
        button.disabled = false;
        button.textContent = "Try again";
        say("Something went wrong, and you are not unsubscribed yet. Try again, or write to " + MAILBOX + ".", false);
      });
  });
})();
