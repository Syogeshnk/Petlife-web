/* Petlife "Ask us" helper (owner 6 Dec 2026).
 *
 * A scripted question-and-answer panel: topic buttons, the questions under each, short answers, and a search box that
 * matches the questions by keyword. No AI, no outside service, no cookies, no local or session storage: it keeps
 * nothing about the visitor, and what they type in the search box never leaves this page. Contact is by email only.
 *
 * The questions and answers live in js/help-content.js; this file only draws them. main.js loads this file after the
 * page has loaded (help.js?v=<version>), and this file loads css/help.css and js/help-content.js with the same version.
 * If the stylesheet fails to load, nothing is shown. If the answers fail to load, the panel still offers the email link.
 */
(function () {
  "use strict";

  if (window.__petlifeHelpLoaded) return;
  window.__petlifeHelpLoaded = true;

  const FALLBACK_EMAIL = "info@petlifeindia.co";
  const SUBJECT_PREFIX = "Question from the website";
  const MAX_RESULTS = 5;
  const SHEET_QUERY = "(max-width: 600px)";

  /* ---------- Where our own files are: next to this script, with its version ---------- */
  const selfSrc = (document.currentScript && document.currentScript.src) || new URL("/js/help.js", location.href).href;
  const version = new URL(selfSrc).searchParams.get("v") || "";
  const sibling = (rel) => {
    const u = new URL(rel, selfSrc);
    if (version) u.searchParams.set("v", version);
    return u.href;
  };

  const loadCss = () =>
    new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = sibling("../css/help.css");
      link.onload = resolve;
      link.onerror = reject;
      document.head.appendChild(link);
    });

  const loadContent = () =>
    new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = sibling("help-content.js");
      s.onload = () => resolve(window.PETLIFE_HELP);
      s.onerror = () => resolve(null);
      document.body.appendChild(s);
    });

  /* ---------- Content: checked before use, so an editing slip can't break the page ---------- */
  const isOwnEmail = (v) => typeof v === "string" && /^[a-z0-9._%+-]+@petlifeindia\.co$/i.test(v);
  // Only a page on this site or an email to a petlifeindia.co address. Nothing else is ever drawn as a link.
  const safeHref = (href) => {
    if (typeof href !== "string") return "";
    if (/^\/(?!\/)[^\s]*$/.test(href)) return href;
    const m = /^mailto:([^?\s]+)$/i.exec(href);
    if (m && isOwnEmail(m[1])) return href;
    return "";
  };

  const cleanAnswer = (a) => {
    const list = Array.isArray(a) ? a : [a];
    return list
      .map((p) => (Array.isArray(p) ? p.filter((x) => typeof x === "string" && x.trim()) : typeof p === "string" ? p : null))
      .filter((p) => (Array.isArray(p) ? p.length : p && p.trim()));
  };

  const cleanContent = (raw) => {
    const out = { email: FALLBACK_EMAIL, topics: [] };
    if (!raw || typeof raw !== "object") return out;
    if (isOwnEmail(raw.email)) out.email = raw.email;
    (Array.isArray(raw.topics) ? raw.topics : []).forEach((t) => {
      if (!t || typeof t.title !== "string") return;
      const items = (Array.isArray(t.items) ? t.items : [])
        // An item marked `confirm` is waiting for the owner and is never shown.
        .filter((it) => it && !it.confirm && typeof it.q === "string" && it.q.trim())
        .map((it) => ({
          q: it.q.trim(),
          a: cleanAnswer(it.a),
          links: (Array.isArray(it.links) ? it.links : [])
            .filter((l) => l && typeof l.label === "string" && safeHref(l.href))
            .map((l) => ({ label: l.label, href: safeHref(l.href) })),
          keywords: typeof it.keywords === "string" ? it.keywords : "",
          topic: t.title,
        }))
        .filter((it) => it.a.length);
      if (items.length) out.topics.push({ title: t.title, blurb: typeof t.blurb === "string" ? t.blurb : "", items });
    });
    return out;
  };

  /* ---------- Search: words typed vs the questions, their keywords and answers. Nothing is sent or kept. ---------- */
  const STOPWORDS = new Set(
    ("a about am an and any are as at be but by can could do does doing for from get got had has have hi hello hey how i " +
      "if im in into is it its me my of on or our please so tell that the their them then there they this to us was we " +
      "what whats when where which who why will with would you your").split(" ")
  );
  const words = (s) => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const queryWords = (s) => words(s).filter((w) => !STOPWORDS.has(w));

  const sharedPrefix = (x, y) => {
    let i = 0;
    while (i < x.length && i < y.length && x[i] === y[i]) i += 1;
    return i;
  };
  // "cancel" finds "cancellation", "verify" finds "verification", "pay" finds "payment".
  const wordMatch = (t, w) => {
    if (t === w) return 1.25;
    if (t.length >= 3 && w.startsWith(t)) return 1;
    if (w.length >= 4 && t.startsWith(w)) return 1;
    if (t.length >= 5 && w.length >= 5 && sharedPrefix(t, w) >= 5) return 0.75;
    return 0;
  };

  const buildIndex = (content) => {
    const seen = new Set();
    const index = [];
    content.topics.forEach((t) =>
      t.items.forEach((it) => {
        if (seen.has(it.q)) return; // the same question under two topics shows once
        seen.add(it.q);
        const answerText = it.a.map((p) => (Array.isArray(p) ? p.join(" ") : p)).join(" ");
        index.push({
          item: it,
          fields: [
            { weight: 3, words: queryWords(it.q) },
            { weight: 2, words: queryWords(it.keywords) },
            { weight: 1, words: queryWords(answerText) },
          ],
        });
      })
    );
    return index;
  };

  const search = (index, query) => {
    const terms = queryWords(query);
    if (!terms.length) return { terms, results: [] };
    const scored = [];
    index.forEach((entry, order) => {
      let score = 0;
      terms.forEach((t) => {
        let best = 0;
        entry.fields.forEach((f) =>
          f.words.forEach((w) => {
            const m = wordMatch(t, w);
            if (m) best = Math.max(best, m * f.weight);
          })
        );
        score += best;
      });
      if (score > 0) scored.push({ item: entry.item, score, order });
    });
    scored.sort((x, y) => y.score - x.score || x.order - y.order);
    return { terms, results: scored.slice(0, MAX_RESULTS).map((s) => s.item) };
  };

  /* ---------- Small DOM helpers (text only: nothing from the content is ever parsed as HTML) ---------- */
  const el = (tag, props, kids) => {
    const node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach((k) => {
        if (k === "text") node.textContent = props[k];
        else if (k === "class") node.className = props[k];
        else if (k === "on") Object.keys(props.on).forEach((evt) => node.addEventListener(evt, props.on[evt]));
        else node.setAttribute(k, props[k]);
      });
    }
    (kids || []).forEach((kid) => kid && node.appendChild(kid));
    return node;
  };

  const SVG_NS = "http://www.w3.org/2000/svg";
  const icon = (paths, cls) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "plh-icon" + (cls ? " " + cls : ""));
    paths.forEach((d) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    });
    return svg;
  };
  const ICON_ASK = [
    "M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z",
    "M9.8 7.9a2.3 2.3 0 0 1 4.4.8c0 1.5-2.2 1.9-2.2 3.1",
    "M12 14.3h.01",
  ];
  const ICON_CLOSE = ["M6 6l12 12", "M18 6L6 18"];
  const ICON_BACK = ["M15 5l-7 7 7 7"];
  const ICON_NEXT = ["M9 5l7 7-7 7"];
  const ICON_SEARCH = ["M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z", "M15.5 15.5L20 20"];
  const ICON_MAIL = ["M4 6.5h16v11H4z", "M4.5 7l7.5 6 7.5-6"];

  /* ---------- The panel ---------- */
  const build = (content) => {
    const index = buildIndex(content);
    const sheetMedia = window.matchMedia(SHEET_QUERY);
    let isOpen = false;
    let current = null; // the view on screen: { kind: "home" | "topic" | "answer" | "results", ... }
    let announceTimer = 0;

    const mailto = (title) =>
      "mailto:" + content.email + "?subject=" + encodeURIComponent(title ? SUBJECT_PREFIX + ": " + title : SUBJECT_PREFIX);

    const launcherLabel = el("span", { class: "plh-launcher__label", text: "Ask us" });
    const launcherIcon = el("span", { class: "plh-launcher__icon" }, [icon(ICON_ASK)]);
    const launcher = el("button", {
      class: "plh-launcher is-tucked",
      type: "button",
      "aria-haspopup": "dialog",
      "aria-expanded": "false",
      "aria-controls": "plh-panel",
    }, [launcherIcon, launcherLabel]);

    const backdrop = el("div", { class: "plh-backdrop", hidden: "" });

    const title = el("h2", { class: "plh-title", id: "plh-title", tabindex: "-1", text: "Ask us" });
    const subtitle = el("p", { class: "plh-subtitle", id: "plh-subtitle", text: "Quick answers about Petlife" });
    const closeBtn = el("button", { class: "plh-close", type: "button", "aria-label": "Close help" }, [icon(ICON_CLOSE)]);

    const searchInput = el("input", {
      class: "plh-search__input",
      id: "plh-q",
      type: "search",
      autocomplete: "off",
      autocapitalize: "off",
      spellcheck: "false",
      enterkeyhint: "search",
      maxlength: "80",
      placeholder: "Search, e.g. cancel a booking",
    });
    const searchBox = el("div", { class: "plh-search", role: "search" }, [
      el("label", { class: "plh-sr", for: "plh-q", text: "Search the questions" }),
      icon(ICON_SEARCH, "plh-search__icon"),
      searchInput,
    ]);

    const body = el("div", { class: "plh-body" });
    const live = el("p", { class: "plh-sr", "aria-live": "polite", "aria-atomic": "true" });

    const panel = el("div", {
      class: "plh-panel",
      id: "plh-panel",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "plh-title",
      "aria-describedby": "plh-subtitle",
      hidden: "",
    }, [
      el("div", { class: "plh-head" }, [el("div", { class: "plh-head__text" }, [title, subtitle]), closeBtn]),
      searchBox,
      body,
      live,
    ]);

    const root = el("div", { class: "plh", id: "plh-root" }, [backdrop, panel, launcher]);
    if (!content.topics.length) searchBox.hidden = true; // answers didn't load: offer the email link only
    document.body.appendChild(root);

    /* ----- Views ----- */
    const handoff = (subjectTitle) =>
      el("div", { class: "plh-handoff" }, [
        el("p", { class: "plh-handoff__title", text: "Still need help?" }),
        el("a", { class: "plh-handoff__link", href: mailto(subjectTitle) }, [
          icon(ICON_MAIL),
          el("span", { text: "Email " + content.email }),
        ]),
        el("p", { class: "plh-handoff__note", text: "Opens your email app. Nothing is sent until you send it." }),
      ]);

    const backButton = (label, onBack) =>
      el("button", { class: "plh-back", type: "button", on: { click: onBack } }, [icon(ICON_BACK), el("span", { text: label })]);

    const heading = (text) => el("h3", { class: "plh-view-title", tabindex: "-1", text });

    const choice = (main, sub, onPick, cls) =>
      el("li", null, [
        el("button", { class: "plh-choice" + (cls ? " " + cls : ""), type: "button", on: { click: onPick } }, [
          el("span", { class: "plh-choice__text" }, [
            el("span", { class: "plh-choice__main", text: main }),
            sub ? el("span", { class: "plh-choice__sub", text: sub }) : null,
          ]),
          icon(ICON_NEXT, "plh-choice__chev"),
        ]),
      ]);

    const show = (view, nodes, focusTarget) => {
      current = view;
      body.replaceChildren(...nodes.filter(Boolean));
      body.scrollTop = 0;
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    };

    const renderHome = (focus) => {
      const nodes = [];
      if (content.topics.length) {
        nodes.push(el("p", { class: "plh-label", id: "plh-topics-label", text: "Choose a topic" }));
        nodes.push(
          el("ul", { class: "plh-list", "aria-labelledby": "plh-topics-label" },
            content.topics.map((t) => choice(t.title, t.blurb, () => renderTopic(t, true), "plh-choice--topic")))
        );
      } else {
        nodes.push(el("p", { class: "plh-text", text: "Our answers couldn't load just now. Email us and we'll help." }));
      }
      nodes.push(handoff(""));
      show({ kind: "home" }, nodes, focus ? title : null);
    };

    const renderTopic = (topic, focus) => {
      const h = heading(topic.title);
      show({ kind: "topic", topic }, [
        backButton("All topics", () => renderHome(true)),
        h,
        el("ul", { class: "plh-list" }, topic.items.map((it) => choice(it.q, "", () => renderAnswer(it, { kind: "topic", topic })))),
        handoff(""),
      ], focus ? h : null);
    };

    const renderAnswer = (item, from) => {
      const h = heading(item.q);
      const parts = item.a.map((p) =>
        Array.isArray(p)
          ? el("ul", { class: "plh-bullets" }, p.map((x) => el("li", { text: x })))
          : el("p", { class: "plh-text", text: p })
      );
      const links = item.links.length
        ? el("div", { class: "plh-links" }, item.links.map((l) =>
            el("a", { class: "plh-link", href: l.href, on: { click: () => { if (l.href.charAt(0) === "/") close(false); } } }, [
              el("span", { text: l.label }),
            ])))
        : null;
      const backLabel = from.kind === "results" ? "Search results" : from.topic.title;
      const onBack = () => {
        if (from.kind === "results") renderResults(searchInput.value, true);
        else renderTopic(from.topic, true);
      };
      show({ kind: "answer", item, from }, [backButton(backLabel, onBack), h, ...parts, links, handoff(item.q)], h);
    };

    const announce = (text) => {
      window.clearTimeout(announceTimer);
      announceTimer = window.setTimeout(() => { live.textContent = text; }, 450);
    };

    const renderResults = (query, focus) => {
      const { terms, results } = search(index, query);
      const h = heading(results.length ? "Matching questions" : "No match");
      const nodes = [h];
      if (results.length) {
        nodes.push(el("ul", { class: "plh-list" },
          results.map((it) => choice(it.q, it.topic, () => renderAnswer(it, { kind: "results" })))));
        announce(results.length === 1 ? "1 question matches." : results.length + " questions match.");
      } else {
        nodes.push(el("p", { class: "plh-text", text: terms.length
          ? "No match. Try a topic, or ask us by email."
          : "Type a word or two, like \"booking\" or \"verification\"." }));
        announce(terms.length ? "No questions match." : "");
      }
      nodes.push(el("button", { class: "plh-back plh-back--plain", type: "button", on: { click: () => {
        searchInput.value = "";
        renderHome(true);
      } } }, [el("span", { text: "Show all topics" })]));
      nodes.push(handoff(""));
      show({ kind: "results" }, nodes, focus ? h : null);
    };

    searchInput.addEventListener("input", () => {
      if (searchInput.value.trim()) renderResults(searchInput.value, false);
      else if (current && current.kind !== "home") { live.textContent = ""; renderHome(false); }
    });
    searchInput.addEventListener("keydown", (e) => {
      // Enter moves to the first result, so a keyboard user can go straight on.
      if (e.key === "Enter") {
        e.preventDefault();
        const first = body.querySelector(".plh-choice");
        if (first) first.focus();
      }
    });

    /* ----- Open, close, focus ----- */
    const focusables = () =>
      Array.from(panel.querySelectorAll("button, a[href], input")).filter((n) => !n.disabled && n.getClientRects().length);

    const open = () => {
      if (isOpen) return;
      isOpen = true;
      panel.hidden = false;
      backdrop.hidden = false;
      root.classList.add("is-open");
      launcher.setAttribute("aria-expanded", "true");
      launcherLabel.textContent = "Close";
      launcherIcon.replaceChildren(icon(ICON_CLOSE));
      if (sheetMedia.matches) document.documentElement.classList.add("plh-lock");
      if (!current) renderHome(false);
      updateTuck();
      title.focus({ preventScroll: true });
    };

    const close = (returnFocus) => {
      if (!isOpen) return;
      isOpen = false;
      panel.hidden = true;
      backdrop.hidden = true;
      root.classList.remove("is-open");
      launcher.setAttribute("aria-expanded", "false");
      launcherLabel.textContent = "Ask us";
      launcherIcon.replaceChildren(icon(ICON_ASK));
      document.documentElement.classList.remove("plh-lock");
      updateTuck();
      if (returnFocus) launcher.focus({ preventScroll: true });
    };

    launcher.addEventListener("click", () => (isOpen ? close(true) : open()));
    closeBtn.addEventListener("click", () => close(true));
    backdrop.addEventListener("click", () => close(true));

    document.addEventListener("keydown", (e) => {
      if (!isOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      const inside = panel.contains(active);
      if (e.shiftKey) {
        // The title takes focus on opening but sits before every control, so Shift+Tab from it wraps too.
        if (!inside || active === first || active === title) {
          e.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        e.preventDefault();
        first.focus();
      }
    });

    // On a large screen the panel is a card: a click anywhere else on the page closes it (and leaves focus there).
    document.addEventListener("pointerdown", (e) => {
      if (!isOpen || panel.contains(e.target) || launcher.contains(e.target) || backdrop.contains(e.target)) return;
      close(false);
    }, true);

    // Rotating a phone or resizing a window: only the bottom sheet locks the page behind it.
    const onMedia = () => document.documentElement.classList.toggle("plh-lock", isOpen && sheetMedia.matches);
    if (sheetMedia.addEventListener) sheetMedia.addEventListener("change", onMedia);
    else if (sheetMedia.addListener) sheetMedia.addListener(onMedia);

    /* ----- Keep clear of the forms, the phone menu, and any link at the very bottom of the page -----
       The button steps aside (fades out) while: a form's Send button is on screen; any part of a form passes under
       it; a form field has focus; the phone menu is open; or the page is scrolled to the very end and it would sit on
       a link there (nothing can scroll out from under it at that point). */
    const sendButtons = new Set();
    let fieldFocused = false;
    let menuOpen = false;
    let overForm = false;
    let overLastLink = false;

    function updateTuck() {
      launcher.classList.toggle("is-tucked", !isOpen && (sendButtons.size > 0 || fieldFocused || menuOpen || overForm || overLastLink));
    }

    // Where the button rests when shown, from its fixed offsets (not its on-screen box, which slides as it fades),
    // with a little room around it.
    const restingBox = () => {
      const cs = getComputedStyle(launcher);
      const de = document.documentElement;
      const right = de.clientWidth - parseFloat(cs.right);
      const bottom = de.clientHeight - parseFloat(cs.bottom);
      const m = 8;
      return { left: right - launcher.offsetWidth - m, top: bottom - launcher.offsetHeight - m, right: right + m, bottom: bottom + m };
    };
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const formCards = Array.from(document.querySelectorAll("form, .form-card"));
    const INTERACTIVE = "a[href], button, input, select, textarea, summary, label, [role='button']";
    let measureQueued = false;

    const measure = () => {
      measureQueued = false;
      const box = restingBox();
      overForm = formCards.some((f) => {
        const r = f.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && overlaps(box, r);
      });
      overLastLink = false;
      const de = document.documentElement;
      if (window.innerHeight + window.scrollY >= de.scrollHeight - 2) {
        const m = 10;
        const points = [
          [box.left + m, box.top + m], [box.right - m, box.top + m], [box.left + m, box.bottom - m],
          [box.right - m, box.bottom - m], [(box.left + box.right) / 2, (box.top + box.bottom) / 2],
        ];
        overLastLink = points.some(([x, y]) =>
          document.elementsFromPoint(x, y).some((n) => !root.contains(n) && n.closest(INTERACTIVE)));
      }
      updateTuck();
    };
    const queueMeasure = () => {
      if (measureQueued) return;
      measureQueued = true;
      window.requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", queueMeasure, { passive: true });
    window.addEventListener("resize", queueMeasure, { passive: true });

    const submits = document.querySelectorAll('form button[type="submit"], form input[type="submit"]');
    if (submits.length && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => (en.isIntersecting ? sendButtons.add(en.target) : sendButtons.delete(en.target)));
        updateTuck();
      });
      submits.forEach((b) => io.observe(b));
    }

    const isFormField = (n) =>
      n instanceof Element && !root.contains(n) && n.matches("form input, form select, form textarea");
    document.addEventListener("focusin", (e) => { fieldFocused = isFormField(e.target); updateTuck(); });
    document.addEventListener("focusout", () => {
      window.setTimeout(() => { fieldFocused = isFormField(document.activeElement); updateTuck(); }, 0);
    });

    const nav = document.getElementById("nav");
    if (nav && "MutationObserver" in window) {
      new MutationObserver(() => {
        menuOpen = nav.classList.contains("nav--menu-open");
        if (menuOpen && isOpen) close(false);
        updateTuck();
      }).observe(nav, { attributes: true, attributeFilter: ["class"] });
    }

    // First appearance: the button starts tucked and fades in a frame later, unless a form is already in the way.
    window.requestAnimationFrame(() => window.requestAnimationFrame(measure));
  };

  Promise.all([loadCss(), loadContent()])
    .then(([, raw]) => build(cleanContent(raw)))
    .catch(() => { /* No stylesheet: show nothing rather than an unstyled button. */ });
})();
