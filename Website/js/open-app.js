/* https://petlifeindia.co/app (owner 6 Dec 2026): one link for every phone.
   Runs in <head>, before the page draws, so a phone goes straight to its store. A computer (or anything we can't
   tell) stays on the page and sees both store buttons. iPadOS reports itself as a Mac, so a Mac with a touch
   screen counts as an iPad. */
(function () {
  var PLAY = "https://play.google.com/store/apps/details?id=co.petlife.app&hl=en_IN";
  var APP_STORE = "https://apps.apple.com/in/app/petlife-india/id6839346099";
  var ua = navigator.userAgent || "";
  var isAndroid = /android/i.test(ua);
  var isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var target = isAndroid ? PLAY : isIOS ? APP_STORE : "";
  if (!target) return;
  window.location.replace(target);
  // If the store does not open (an in-app browser that blocks it), the buttons are still there to tap.
  document.addEventListener("DOMContentLoaded", function () {
    var note = document.getElementById("openAppNote");
    if (note) note.textContent = "Opening " + (isAndroid ? "Google Play" : "the App Store") + "… If nothing happens, tap the button below.";
  });
})();
