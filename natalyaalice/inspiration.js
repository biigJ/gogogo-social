/* inspiration.js — Plus → Inspiration: Porträts von Menschen aus der Community, im Ton eines Design- und Lifestyle-Magazins
 *
 *   GoInspiration.init({ rest, me, myName, isAdmin, storage: { url, key }, openProfile, toast })
 *
 * Qualität: Nutzer reichen nur ihr eigenes Porträt ein (Entwurf → eingereicht). Admins prüfen, bearbeiten Text, Fotos und Film
 * und geben frei oder lehnen mit Begründung ab (go-inspiration-submit.sql, RLS sichert das auch serverseitig).
 *   GoInspiration.mount(el)          Liste der Beiträge (Admins: auch Entwürfe, „Neuer Beitrag“)
 *   GoInspiration.open(id)           einen Beitrag öffnen
 *   GoInspiration.forAccount(id)     Promise<Beitrag|null> zu einem Profil (für später: Film in der Freundessuche)
 *
 * Daten: go_inspiration (go-inspiration.sql). Fotos und Film im öffentlichen Speicher go-inspiration.
 * Film ≈ 30 s: Mini-Interview, Alltag, 1 bis 3 Trainingssequenzen (film_parts = Regie-Notizen fürs Team).
 */
(function (global) {
  "use strict";

  var host = null;
  var rows = null;
  var FACTS = [
    ["ziel", "Ziel"],
    ["besonderheit", "Besonderheit"],
    ["voraussetzungen", "Voraussetzungen"],
    ["trainingskonzept", "Trainingskonzept"],
    ["lifestyle", "Lifestyle"],
    ["geschichte", "Geschichte"]
  ];
  var CSS =
    ".gin-intro{margin:0 0 22px;font:400 16px/1.55 Inter,system-ui,sans-serif}" +
    ".gin-new{display:block;width:100%;min-height:46px;margin:0 0 22px;border:1.6px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    ".gin-stage{position:relative;margin-top:28px}" +
    ".gin-top .gin-new{margin:28px 0 22px}" +
    ".gin-list{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain;touch-action:pan-x pan-y;margin:0 -2px;padding:0 0 24px}" +
    ".gin-list::-webkit-scrollbar{display:none}" +
    ".gin-card{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always;box-sizing:border-box;display:block;width:100%;padding:0 2px;border:0;background:none;color:inherit;text-align:left;cursor:pointer}" +
    ".gin-list > .gin-empty{flex:1}" +
    ".gin-hand{position:absolute;z-index:2;left:86.7%;top:0;width:46px;height:46px;margin-left:-23px;padding:0;border:0;background:none;color:#F3EEE4;cursor:pointer;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6)) drop-shadow(0 0 8px rgba(0,0,0,.35));transition:opacity .25s ease}" +
    ".gin-hand svg{width:100%;height:100%;display:block}" +
    ".gin-hand.is-gone{opacity:0;pointer-events:none}" +
    /* Hand wischt 1,5 s nach links und rechts, sobald die Liste sichtbar ist */
    ".gin-hand.is-wave svg{animation:ginwave 1.5s ease-in-out}" +
    "@keyframes ginwave{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-14px)}40%,80%{transform:translateX(10px)}}" +
    ".gin-x{width:42px;height:42px;padding:0 !important;display:grid;place-items:center;border-radius:50% !important}" +
    /* Vorschau: ein Bild, darauf Name und ein, zwei Details; Tipp öffnet das Porträt */
    ".gin-card__img{position:relative;width:100%;aspect-ratio:4/5;overflow:hidden;background:rgba(127,127,127,.15)}" +
    ".gin-card__img img{display:block;width:100%;height:100%;object-fit:cover}" +
    ".gin-card__over{position:absolute;left:0;right:0;bottom:0;padding:70px 18px 18px;background:linear-gradient(transparent,rgba(0,0,0,.62));color:#fff}" +
    ".gin-card__over .gin-kicker{margin:0 0 6px;color:rgba(255,255,255,.88)}" +
    ".gin-card__over h3{margin:0;font:600 30px/1.1 'Playfair Display',Georgia,serif;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".gin-card__over .gin-kicker,.gin-card__over p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
    ".gin-card__noimg{position:absolute;inset:0;display:grid;place-items:center;font:600 14px/1 Inter,system-ui,sans-serif;opacity:.6}" +
    ".gin-prev{max-width:300px;margin:4px 0 22px}" +
    ".gin-card__over p{margin:6px 0 0;font:400 16px/1.4 'Playfair Display',Georgia,serif;font-style:italic;color:rgba(255,255,255,.92)}" +
    ".gin-card__film{position:absolute;left:14px;top:14px;padding:6px 10px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font:600 12px/1 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}" +
    ".gin-card__draft{position:absolute;right:14px;top:14px;padding:6px 10px;border-radius:999px;background:#FFE680;color:#3B2F00;font:700 12px/1 Inter,system-ui,sans-serif}" +
    ".gin-kicker{display:block;margin:14px 0 4px;font:600 12px/1.3 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase}" +
    ".gin-empty{margin:10px 0 30px;font:400 15px/1.5 Inter,system-ui,sans-serif}" +
    /* Beitrag: Vollbild */
    ".gin-page{position:fixed;inset:0;z-index:10040;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#F3EEE4;color:#2A2118}" +
    ".gin-page__bar{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 16px 10px;background:linear-gradient(#F3EEE4 70%,transparent)}" +
    ".gin-page__bar button{min-height:38px;padding:0 16px;border:1.4px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:600 14px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    ".gin-hero{width:100%;aspect-ratio:9/16;max-height:78vh;background:#000;display:block;object-fit:cover}" +
    ".gin-heroimg{width:100%;aspect-ratio:4/5;object-fit:cover;display:block}" +
    ".gin-body{max-width:620px;margin:0 auto;padding:26px 22px calc(60px + env(safe-area-inset-bottom,0px))}" +
    ".gin-body h1{margin:4px 0 14px;font:600 38px/1.08 'Playfair Display',Georgia,serif}" +
    ".gin-lead{margin:6px 0 26px;font:italic 500 19px/1.5 'Playfair Display',Georgia,serif}" +
    ".gin-text{margin:0 0 30px;font:400 17px/1.7 Inter,system-ui,sans-serif;white-space:pre-wrap}" +
    ".gin-facts{margin:0 0 32px;border-top:1px solid rgba(42,33,24,.2)}" +
    ".gin-fact{display:block;padding:14px 0 16px;border-bottom:1px solid rgba(42,33,24,.2)}" +
    ".gin-fact dt{margin:0 0 6px;font:600 12px/1.5 Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase}" +
    ".gin-fact dd{margin:0;font:400 15px/1.55 Inter,system-ui,sans-serif;white-space:pre-wrap}" +
    ".gin-photos{display:flex;flex-direction:column;gap:14px;margin:0 -22px 30px}" +
    ".gin-photos img{display:block;width:100%;object-fit:cover}" +
    ".gin-profile{display:block;width:100%;min-height:48px;border:0;border-radius:999px;background:#2A2118;color:#F3EEE4;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    /* Editor */
    ".gin-panel label{display:block;margin:0 0 14px;font:600 13px/1.3 Inter,system-ui,sans-serif}" +
    ".gin-panel input[type=text],.gin-panel textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:10px 12px;border:1px solid rgba(42,33,24,.35);border-radius:10px;background:transparent;color:inherit;font:400 15px/1.45 Inter,system-ui,sans-serif}" +
    ".gin-panel textarea{min-height:84px;resize:vertical}" +
    ".gin-panel h2{margin:26px 0 8px;font:600 22px/1.2 'Playfair Display',Georgia,serif}" +
    ".gin-panel .gin-hint{margin:-4px 0 12px;font:400 13px/1.45 Inter,system-ui,sans-serif}" +
    ".gin-panel .gin-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0 0 14px}" +
    ".gin-ed .gin-thumb{position:relative;width:84px;height:104px;overflow:hidden;border-radius:8px;background:#ddd}" +
    ".gin-ed .gin-thumb img{width:100%;height:100%;object-fit:cover}" +
    ".gin-ed .gin-thumb button{position:absolute;right:4px;top:4px;width:26px;height:26px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}" +
    ".gin-panel .gin-btn{min-height:40px;padding:0 16px;border:1.4px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:600 14px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    ".gin-panel .gin-btn.is-dark{background:#2A2118;color:#F3EEE4;border-color:#2A2118}" +
    ".gin-panel .gin-check{display:flex;gap:10px;align-items:center;font-weight:500}" +
    ".gin-panel summary{font:600 15px/1.4 Inter,system-ui,sans-serif;cursor:pointer;margin:0 0 12px}" +
    /* Layout des Beitrags (Ansicht und Editor gleich) */
    ".gin-art .gin-body{padding:18px 22px 4px}" +
    ".gin-art .gin-body--top{padding-top:26px}" +
    ".gin-fig{margin:22px 0}" +
    ".gin-fig img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover}" +
    ".gin-panel{margin-top:30px;border-top:1px solid rgba(42,33,24,.2);padding-bottom:calc(60px + env(safe-area-inset-bottom,0px)) !important}" +
    ".gin-note{max-width:620px;margin:0 auto;padding:4px 22px 10px;font:400 14px/1.5 Inter,system-ui,sans-serif}" +
    /* Eingabestellen: wie der fertige Text, leer drei dezent blinkende Punkte und leise der Hinweis */
    ".gin-ce{outline:none;min-height:1.3em;cursor:text;-webkit-user-select:text;user-select:text}" +
    ".gin-ce:empty::before{content:'\\2022\\2022\\2022';font:400 18px/1 Inter,system-ui,sans-serif;letter-spacing:.18em;vertical-align:middle;animation:ginblink 1.4s ease-in-out infinite}" +
    ".gin-ce:empty::after{content:attr(data-hint);margin-left:.5em;font:400 15px/1.4 Inter,system-ui,sans-serif;letter-spacing:0;opacity:.4;vertical-align:middle}" +
    ".gin-ce:focus:empty::after{opacity:.25}" +
    "@keyframes ginblink{0%,100%{opacity:.6}50%{opacity:.12}}" +
    ".gin-dd{display:block}" +
    /* Rahmen für Foto und Film, schon an ihrer Stelle im Layout */
    ".gin-frame{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:100%;box-sizing:border-box;margin:0;border:1.5px dashed rgba(42,33,24,.32);background:rgba(42,33,24,.05);color:#2A2118;text-align:center;cursor:pointer}" +
    ".gin-frame span{font:600 20px/1.2 'Playfair Display',Georgia,serif}" +
    ".gin-frame small{font:400 13px/1.4 Inter,system-ui,sans-serif;padding:0 24px}" +
    ".gin-frame--film{aspect-ratio:9/16;max-height:72vh;background:rgba(42,33,24,.1)}" +
    ".gin-frame--photo{aspect-ratio:4/5;margin:22px 0}" +
    ".gin-frame__acts{display:flex;gap:8px;justify-content:center;margin:8px 0}" +
    ".gin-mini{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border:1.2px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:600 13px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    /* Admin: Blöcke schieben */
    ".gin-blk{position:relative}" +
    ".gin-move{position:absolute;right:10px;top:10px;z-index:3;display:flex;gap:4px;align-items:center;padding:4px 4px 4px 10px;border-radius:999px;background:#F3EEE4;box-shadow:0 2px 8px rgba(0,0,0,.15);font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase}" +
    ".gin-move button{width:28px;height:28px;border:0;border-radius:50%;background:#2A2118;color:#F3EEE4;font-size:15px;cursor:pointer}" +
    ".gin-move button:disabled{opacity:.25}" +
    ".gin-cta{background:#2A2118 !important;color:#F3EEE4 !important;border-color:#2A2118 !important}" +
    ".gin-admin{min-height:40px;margin:-10px 0 22px;border-style:dashed;opacity:.75;font-size:14px}" +
    ".gin-mic.is-on{background:#C7413B !important;color:#fff !important;border-color:#C7413B !important}" +
    ".gin-wide{width:100%}";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ensureCss() {
    if (document.getElementById("gin-css")) return;
    var st = document.createElement("style");
    st.id = "gin-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function isAdmin() { return !!(host && host.isAdmin && host.isAdmin()); }
  var HAND_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.4 11.6V5.3a1.35 1.35 0 0 1 2.7 0v5.2h.5V3.6a1.35 1.35 0 0 1 2.7 0v6.9h.5V4.5a1.35 1.35 0 0 1 2.7 0v7.1h.5V7.3a1.35 1.35 0 0 1 2.7 0v7.6c0 4.4-3 7.6-7.2 7.6-2.6 0-4.6-1.2-6-3.3l-3.1-4.7a1.4 1.4 0 0 1 2.2-1.7l1.9 2.2z"/></svg>';
  var STATUS = { entwurf: "Entwurf", eingereicht: "Eingereicht", abgelehnt: "Abgelehnt" };
  function stOf(r) { return r.published ? "veroeffentlicht" : (r.status || "entwurf"); }
  /* Zum Einreichen nötig: Satz unter dem Namen, Besonderheit, ein Foto, Text ab 500 Zeichen. Film und Steckbrief können folgen */
  var MIN_TEXT = 500;
  function missingFor(d) {
    var out = [];
    if (!String(d.headline || "").trim()) out.push("Satz unter dem Namen");
    if (!String(d.besonderheit || "").trim()) out.push("Besonderheit (steht auf der Vorschau)");
    if (!(d.photos || []).filter(Boolean).length) out.push("mindestens ein Foto");
    var n = String(d.editorial || "").trim().length;
    if (n < MIN_TEXT) out.push("Text: " + n + " von " + MIN_TEXT + " Zeichen");
    return out;
  }
  function mine(r) { return !!(r && host.me && String(r.account_id || "") === String(host.me() || "")); }
  function cover(r) { return (r.photos || []).filter(Boolean)[0] || r.film_poster || ""; }
  /* Vorschau-Bild: dieselben Felder wie im Porträt (Foto 1 bzw. Filmbild, Besonderheit, Name, Satz).
     Genutzt in der Liste und als „So sieht Deine Vorschau aus“ im Editor. */
  function cardImg(r, badges) {
    var img = cover(r);
    return '<div class="gin-card__img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : '<span class="gin-card__noimg">Foto fehlt</span>') +
      (badges && !r.published ? '<span class="gin-card__draft">' + esc(STATUS[stOf(r)] || "Entwurf") + "</span>" : "") +
      '<div class="gin-card__over">' + (String(r.besonderheit || "").trim() ? '<span class="gin-kicker">' + esc(r.besonderheit) + "</span>" : "") +
      "<h3>" + esc(r.name || "Name") + "</h3>" + (String(r.headline || "").trim() ? "<p>" + esc(r.headline) + "</p>" : "") + "</div></div>";
  }
  function missing(err) { return /go_inspiration|relation|schema cache|PGRST20/i.test(String((err && err.message) || "")); }

  function load() {
    return host.rest("go_inspiration?select=*&order=sort.asc,created_at.desc&limit=200").then(function (r) {
      rows = r || [];
      return rows;
    });
  }

  function mount(el) {
    if (!host || !el) return;
    ensureCss();
    /* Vorschau mit Luft nach oben, Knopf darunter (Abstand ≥ Knopfhöhe) */
    el.innerHTML = '<div class="gin-stage"><div class="gin-list"><p class="gin-empty">Lädt …</p></div>' +
      '<button type="button" class="gin-hand is-gone" data-gin-hand aria-label="Wischen">' + HAND_SVG + "</button></div><div class=\"gin-top\" data-gin-top></div>";
    var top = el.querySelector("[data-gin-top]");
    var list = el.querySelector(".gin-list");
    el.onclick = function (e) {
      var t = e.target.closest && e.target.closest("[data-gin-open],[data-gin-new],[data-gin-hand]");
      if (!t) return;
      if (t.hasAttribute("data-gin-hand")) { GoDialog.alert("Wischen für weitere Porträts."); return; }
      if (t.hasAttribute("data-gin-admin-new")) { edit(null, function () { mount(el); }); return; }
      if (t.hasAttribute("data-gin-new")) {
        var own = (rows || []).filter(function (x) { return mine(x); })[0];
        edit(own || null, function () { mount(el); });
        return;
      }
      var r = (rows || []).filter(function (x) { return String(x.id) === t.getAttribute("data-gin-open"); })[0];
      if (r) openPage(r, function () { mount(el); });
    };
    load().then(function (list0) {
      /* Jeder genau ein eigenes Porträt (bis zur Freigabe änderbar), oben über den anderen; auch Admins.
         Admins können darunter zusätzlich Beispiele von Test-Accounts anlegen (Seeding), ohne die Ein-pro-Person-Regel zu brechen. */
      var ownAny = list0.filter(mine)[0];
      var topHtml = !ownAny
        ? '<button type="button" class="gin-new gin-cta" data-gin-new>Eigene Geschichte erzählen</button>'
        : !ownAny.published
          ? '<button type="button" class="gin-new" data-gin-new>Dein Beitrag: ' + esc(STATUS[stOf(ownAny)] || "") + " · bearbeiten</button>"
          : '<button type="button" class="gin-new" data-gin-new>' + (ownAny.pending_at ? "Deine Änderung wird geprüft · bearbeiten" : "Deinen Beitrag erweitern") + "</button>";
      if (isAdmin()) topHtml += '<button type="button" class="gin-new gin-admin" data-gin-admin-new>Beispiel anlegen (Admin)</button>';
      top.innerHTML = topHtml;
      if (!list0.length) {
        list.innerHTML = '<p class="gin-empty">Die ersten Porträts kommen bald.</p>';
        return;
      }
      list.innerHTML = list0.map(function (r) {
        return '<button type="button" class="gin-card" data-gin-open="' + esc(r.id) + '">' + cardImg(r, true) + "</button>";
      }).join("");
      /* Hand wischt 1,5 s links/rechts, sobald die Liste wirklich zu sehen ist (Plus baut die Seite vorher unsichtbar auf),
         jedes Mal beim Öffnen; verschwindet nach dem ersten Wischen. Nur bei mehr als einem Porträt. */
      var hand = el.querySelector("[data-gin-hand]");
      if (hand && list0.length > 1) {
        var swiped = false;
        var wave = function () {
          if (swiped) return;
          hand.style.top = Math.round((list.clientWidth || 340) * 0.09) + "px";
          hand.classList.remove("is-gone", "is-wave");
          void hand.offsetWidth;
          hand.classList.add("is-wave");
          setTimeout(function () { hand.classList.remove("is-wave"); }, 1600);
        };
        if ("IntersectionObserver" in global) {
          new IntersectionObserver(function (en) { if (en[0] && en[0].isIntersecting) wave(); }, { threshold: 0.6 }).observe(list);
        } else wave();
        list.addEventListener("scroll", function () { if (list.scrollLeft > 8) { swiped = true; hand.classList.add("is-gone"); } }, { passive: true });
      }
    }).catch(function (err) {
      list.innerHTML = '<p class="gin-empty">' + (missing(err) ? "Inspiration braucht go-inspiration.sql in Supabase." : "Laden ging gerade nicht.") + "</p>";
    });
  }

  /* ---------- Layout: dieselben Blöcke für Ansicht und Editor (Editor = fertiger Beitrag mit Eingabestellen) ---------- */
  /* Film steht immer oben und ist nicht verschiebbar; die übrigen Blöcke ordnen Admins */
  var BLOCKS = ["title", "editorial", "photo1", "facts", "photo2", "photo3"];
  var BLOCK_LABEL = { film: "Film", title: "Name + Satz", editorial: "Text", facts: "Steckbrief", photo1: "Foto 1", photo2: "Foto 2", photo3: "Foto 3" };
  function layoutOf(r) {
    var l = (r && Array.isArray(r.layout) ? r.layout : []).filter(function (k) { return BLOCKS.indexOf(k) >= 0; });
    BLOCKS.forEach(function (k) { if (l.indexOf(k) < 0) l.push(k); });
    return ["film"].concat(l);
  }
  /* Eingabestelle: sieht aus wie der fertige Text, leer blinken drei Punkte, daneben leise der Hinweis */
  function ce(key, cls, hint, val, tag) {
    tag = tag || "div";
    return "<" + tag + ' class="' + cls + ' gin-ce" contenteditable="true" data-ce="' + key + '" data-hint="' + esc(hint) + '" spellcheck="true">' + esc(val || "") + "</" + tag + ">";
  }
  function blockHtml(k, r, ed) {
    var photos = r.photos || [];
    if (k === "film") {
      if (r.film_url) return '<video class="gin-hero" src="' + esc(r.film_url) + '" ' + (cover(r) ? 'poster="' + esc(cover(r)) + '" ' : "") + 'playsinline controls preload="metadata"></video>' +
        (ed ? '<div class="gin-frame__acts"><label class="gin-mini">Film ersetzen<input type="file" accept="video/*" data-ge-film hidden /></label><button type="button" class="gin-mini" data-ge="rmfilm">Entfernen</button></div>' : "");
      return ed ? '<label class="gin-frame gin-frame--film"><span>Film, rund 30 Sekunden</span><small>Kurzes Interview · Alltag · 1 bis 3 Trainingsszenen</small><input type="file" accept="video/*" data-ge-film hidden /></label>' : "";
    }
    if (k === "title") {
      /* Name als Überschrift, darunter der Satz (headline) als Unterzeile; wie auf der Vorschau */
      if (!ed) return '<div class="gin-body gin-body--top"><h1>' + esc(r.name) + "</h1>" + (r.headline ? '<p class="gin-lead">' + esc(r.headline) + "</p>" : "") + "</div>";
      return '<div class="gin-body gin-body--top">' + ce("name", "gin-h1", "Dein Name", r.name, "h1") +
        ce("headline", "gin-lead", "Ein Satz, der neugierig macht", r.headline, "p") + "</div>";
    }
    if (k === "editorial") {
      if (!ed) return r.editorial ? '<div class="gin-body"><p class="gin-text">' + esc(r.editorial) + "</p></div>" : "";
      return '<div class="gin-body">' + ce("editorial", "gin-text", "Erzähl Deine Geschichte: wer Du bist, warum Du trainierst, wie Dein Alltag aussieht", r.editorial, "p") + "</div>";
    }
    if (k === "facts") {
      var rows = FACTS.filter(function (f) { return ed || String(r[f[0]] || "").trim(); }).map(function (f) {
        return '<div class="gin-fact"><dt>' + f[1] + "</dt><dd>" + (ed ? ce(f[0], "gin-dd", FACT_HINT[f[0]], r[f[0]]) : esc(r[f[0]])) + "</dd></div>";
      }).join("");
      return rows ? '<div class="gin-body"><dl class="gin-facts">' + rows + "</dl></div>" : "";
    }
    if (/^photo[123]$/.test(k)) {
      var i = +k.slice(5) - 1;
      var url = photos[i];
      if (!ed) return url ? '<figure class="gin-fig"><img src="' + esc(url) + '" alt="" loading="lazy" /></figure>' : "";
      if (url) return '<figure class="gin-fig"><img src="' + esc(url) + '" alt="" /><div class="gin-frame__acts"><label class="gin-mini">Ersetzen<input type="file" accept="image/*" data-ge-photo="' + i + '" hidden /></label><button type="button" class="gin-mini" data-ge="rmphoto" data-i="' + i + '">Entfernen</button></div></figure>';
      return '<label class="gin-frame gin-frame--photo"><span>Foto ' + (i + 1) + "</span><small>" + (i === 0 ? "Porträt" : i === 1 ? "Im Alltag" : "Beim Training") + '</small><input type="file" accept="image/*" data-ge-photo="' + i + '" hidden /></label>';
    }
    return "";
  }
  var FACT_HINT = {
    ziel: "Was willst Du erreichen?",
    besonderheit: "Kurz, steht auf der Vorschau, z. B. Architektin und Mutter von zwei Kindern",
    voraussetzungen: "Wo hast Du angefangen? Was bringst Du mit?",
    trainingskonzept: "Wie trainierst Du, wie oft, was genau?",
    lifestyle: "Beruf, Familie, Ernährung, Schlaf",
    geschichte: "Der Moment, in dem sich etwas geändert hat"
  };

  function openPage(r, onChange) {
    ensureCss();
    var page = document.createElement("div");
    page.className = "gin-page";
    var canEdit = isAdmin() || mine(r);
    page.innerHTML = '<div class="gin-page__bar"><button type="button" class="gin-x" data-gin-close aria-label="Schließen"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      (canEdit ? '<button type="button" data-gin-edit>' + (isAdmin() && stOf(r) === "eingereicht" ? "Prüfen" : !isAdmin() && r.published ? "Erweitern" : "Bearbeiten") + "</button>" : "") + "</div>" +
      '<article class="gin-art">' + layoutOf(r).map(function (k) { return blockHtml(k, r, false); }).join("") +
      (r.account_id && host.openProfile ? '<div class="gin-body"><button type="button" class="gin-profile gin-cta" data-gin-profile>Profil von ' + esc(String(r.name || "").split(" ")[0]) + " ansehen</button></div>" : "") +
      "</article>";
    document.body.appendChild(page);
    page.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-gin-close],[data-gin-edit],[data-gin-profile]");
      if (!t) return;
      if (t.hasAttribute("data-gin-close")) { page.remove(); return; }
      if (t.hasAttribute("data-gin-edit")) { page.remove(); edit(r, onChange); return; }
      if (t.hasAttribute("data-gin-profile")) { page.remove(); host.openProfile({ id: r.account_id, name: r.name }); }
    });
  }

  /* Upload in den Speicher go-inspiration: Fotos verkleinert (JPEG), Filme wie aufgenommen */
  function shrink(file, maxSide) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var src = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, maxSide / Math.max(img.width, img.height));
        var cv = document.createElement("canvas");
        cv.width = Math.round(img.width * k);
        cv.height = Math.round(img.height * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(src);
        cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error("Bild nicht lesbar")); }, "image/jpeg", 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(src); reject(new Error("Bild nicht lesbar")); };
      img.src = src;
    });
  }
  function upload(file, kind) {
    var st = host.storage;
    if (!st || !file) return Promise.reject(new Error("Upload nicht verfügbar"));
    var video = kind === "film";
    var ext = video ? (/quicktime/.test(file.type) ? "mov" : /webm/.test(file.type) ? "webm" : "mp4") : "jpg";
    var path = (video ? "films/" : "photos/") + (host.me() || "x") + "-" + Date.now() + "." + ext;
    var body = video ? Promise.resolve(file) : shrink(file, 1800);
    return body.then(function (b) {
      return fetch(st.url + "/storage/v1/object/go-inspiration/" + path, {
        method: "POST",
        headers: { apikey: st.key, Authorization: "Bearer " + st.key, "Content-Type": video ? (file.type || "video/mp4") : "image/jpeg", "x-upsert": "true" },
        body: b
      });
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(/Bucket not found/i.test(t) ? "Speicher fehlt: go-inspiration.sql ausführen" : /size|large/i.test(t) ? "Datei zu groß (max. 100 MB)" : "Upload ging nicht"); });
      return st.url + "/storage/v1/object/public/go-inspiration/" + path;
    });
  }

  /* Film: Länge (s) und Standbild bei 1 s als JPEG-Datei; null, wenn der Browser das Video nicht lesen kann */
  function filmMeta(file) {
    return new Promise(function (resolve) {
      var v = document.createElement("video");
      var src = URL.createObjectURL(file);
      var done = function (m) { try { URL.revokeObjectURL(src); } catch (e) {} resolve(m); };
      var t = setTimeout(function () { done(null); }, 15000);
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
      v.onerror = function () { clearTimeout(t); done(null); };
      v.onloadedmetadata = function () { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { clearTimeout(t); done(null); } };
      v.onseeked = function () {
        clearTimeout(t);
        var sec = isFinite(v.duration) ? Math.round(v.duration) : 0;
        try {
          var k = Math.min(1, 1200 / Math.max(v.videoWidth, v.videoHeight));
          var cv = document.createElement("canvas");
          cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
          cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
          cv.toBlob(function (b) { done({ sec: sec, poster: b ? new File([b], "poster.jpg", { type: "image/jpeg" }) : null }); }, "image/jpeg", 0.85);
        } catch (e) { done({ sec: sec, poster: null }); }
      };
    });
  }

  /* Editor = der Beitrag selbst: Text direkt an seiner Stelle tippen, einfügen oder diktieren, Foto- und Filmrahmen antippen.
     Admins schieben Blöcke mit ↑ ↓, verknüpfen das Profil, geben frei. */
  function edit(r, onChange) {
    var admin = isAdmin();
    if (!admin && r && !mine(r)) return;
    ensureCss();
    /* veröffentlicht: Nutzer und Prüfung (opts.pending) arbeiten auf der eingereichten Änderung, die freigegebene Fassung bleibt online */
    var live = !!(r && r.published);
    var usePending = live && r.pending && (!admin || (edit._pending === r.id));
    edit._pending = null;
    var d = Object.assign({ name: admin ? "" : (host.myName ? host.myName() : ""), headline: "", photos: [], film_parts: {}, published: false, film_sec: 30, sort: 0, status: "entwurf" }, r || {}, usePending ? r.pending : {});
    d.photos = (d.photos || []).slice(0, 3);
    d.layout = layoutOf(d);
    if (!admin) d.account_id = host.me();
    var parts = Object.assign({ interview: "", alltag: "", training: ["", "", ""] }, d.film_parts || {});
    while ((parts.training || []).length < 3) parts.training.push("");
    var page = document.createElement("div");
    page.className = "gin-page gin-ed";
    var lastCe = null;
    var speech = global.SpeechRecognition || global.webkitSpeechRecognition;

    function collect() {
      [].forEach.call(page.querySelectorAll("[data-ce]"), function (x) { d[x.getAttribute("data-ce")] = String(x.innerText || "").replace(/ /g, " ").trim(); });
      [].forEach.call(page.querySelectorAll("[data-p]"), function (x) { parts[x.getAttribute("data-p")] = x.value; });
      [].forEach.call(page.querySelectorAll("[data-pt]"), function (x) { parts.training[+x.getAttribute("data-pt")] = x.value; });
      var pub = page.querySelector("[data-ge-pub]");
      if (pub) d.published = !!pub.checked;
      var so = page.querySelector("[data-ge-sort]");
      if (so) d.sort = so.value;
    }
    function paint() {
      var stNow = stOf(d);
      var blocks = d.layout.map(function (k, i) {
        return '<section class="gin-blk" data-blk="' + k + '">' +
          (admin && k !== "film" ? '<div class="gin-move"><span>' + BLOCK_LABEL[k] + '</span><button type="button" data-ge="up" data-k="' + k + '"' + (i > 1 ? "" : " disabled") + ' aria-label="Nach oben">↑</button><button type="button" data-ge="down" data-k="' + k + '"' + (i < d.layout.length - 1 ? "" : " disabled") + ' aria-label="Nach unten">↓</button></div>' : "") +
          blockHtml(k, d, true) + "</section>";
      }).join("");
      page.innerHTML = '<div class="gin-page__bar"><button type="button" data-ge="cancel">Abbrechen</button>' +
        (!admin && live ? "" : '<button type="button" class="gin-cta" data-ge="save">' + (admin && usePending ? "Änderung übernehmen" : "Speichern") + "</button>") + "</div>" +
        (!admin && live && r.pending_at ? '<p class="gin-note">Deine Änderung wird geprüft. Bis zur Freigabe bleibt die bisherige Fassung online.</p>' : "") +
        (d.review_note && (stNow === "abgelehnt" || (live && !admin && !r.pending_at)) ? '<p class="gin-note"><b>Rückmeldung:</b> ' + esc(d.review_note) + "</p>" : "") +
        '<article class="gin-art">' + blocks + "</article>" +
        '<div class="gin-body gin-panel">' +
        "<h2>So sieht Deine Vorschau aus</h2>" +
        '<p class="gin-hint">Erstes Foto (sonst ein Bild aus dem Film), Besonderheit, Name und Satz. Tipp darauf öffnet das ganze Porträt.</p>' +
        '<div class="gin-prev" data-ge-prev>' + cardImg(d, false) + "</div>" +
        '<details><summary>Notizen zum Film</summary><p class="gin-hint">Für die Planung, erscheinen nicht im Beitrag.</p>' +
        '<label>Mini-Interview<textarea data-p="interview">' + esc(parts.interview) + "</textarea></label>" +
        '<label>Alltag<textarea data-p="alltag">' + esc(parts.alltag) + "</textarea></label>" +
        parts.training.slice(0, 3).map(function (t, i) { return "<label>Trainingsszene " + (i + 1) + '<textarea data-pt="' + i + '">' + esc(t) + "</textarea></label>"; }).join("") +
        "</details>" +
        (admin
          ? ""
          : '<div class="gin-row"><button type="button" class="gin-btn is-dark gin-wide gin-cta" data-ge="submit">' + (live ? "Änderung zur Prüfung einreichen" : stNow === "eingereicht" ? "Erneut einreichen" : "Zur Prüfung einreichen") + "</button></div>") +
        (r ? '<div class="gin-row"><button type="button" class="gin-btn" data-ge="delete">Beitrag löschen</button></div>' : "") +
        "</div>";
    }
    paint();
    document.body.appendChild(page);

    /* Einfügen nur als Text (keine fremden Formate im Layout) */
    page.addEventListener("paste", function (e) {
      if (!e.target.closest || !e.target.closest("[data-ce]")) return;
      e.preventDefault();
      var txt = (e.clipboardData || global.clipboardData).getData("text");
      document.execCommand("insertText", false, txt);
    });
    /* Vorschau im Editor wächst beim Tippen mit (Name, Satz, Besonderheit) */
    page.addEventListener("input", function (e) {
      var k = e.target.getAttribute && e.target.getAttribute("data-ce");
      if (k !== "name" && k !== "headline" && k !== "besonderheit") return;
      collect();
      var pv = page.querySelector("[data-ge-prev]");
      if (pv) pv.innerHTML = cardImg(d, false);
    });
    page.addEventListener("focusin", function (e) { if (e.target.closest && e.target.closest("[data-ce]")) lastCe = e.target.closest("[data-ce]"); });
    var accTimer = 0;
    page.addEventListener("input", function (e) {
      if (!e.target.hasAttribute || !e.target.hasAttribute("data-acc-q")) return;
      var q = String(e.target.value || "").trim();
      clearTimeout(accTimer);
      var res = page.querySelector("[data-acc-res]");
      if (q.length < 2) { res.innerHTML = ""; return; }
      accTimer = setTimeout(function () {
        var like = encodeURIComponent("*" + q.replace(/[*,()]/g, "") + "*");
        host.rest("go_accounts?or=(name.ilike." + like + ",nickname.ilike." + like + ")&deleted_at=is.null&select=id,name,nickname&limit=8").then(function (list) {
          res.innerHTML = (list || []).map(function (a) {
            return '<button type="button" class="gin-btn" data-ge="link" data-id="' + esc(a.id) + '" data-name="' + esc(a.name || a.nickname || "") + '">' + esc(a.name || "?") + (a.nickname ? " @" + esc(a.nickname) : "") + "</button>";
          }).join("") || '<p class="gin-hint">Niemand gefunden.</p>';
        }).catch(function () {});
      }, 250);
    });
    page.addEventListener("change", function (e) {
      var t = e.target;
      var isPhoto = t.hasAttribute("data-ge-photo"), isFilm = t.hasAttribute("data-ge-film");
      if (!isPhoto && !isFilm) return;
      var f = t.files && t.files[0];
      if (!f) return;
      collect();
      if (host.toast) host.toast(isFilm ? "Film wird hochgeladen …" : "Foto wird hochgeladen …");
      var meta = isFilm ? filmMeta(f) : Promise.resolve(null);
      upload(f, isFilm ? "film" : "photo").then(function (url) {
        if (isFilm) {
          d.film_url = url;
          /* Länge und Standbild für Vorschau (ohne Foto 1) und Film-Hinweis; klappt das nicht, bleibt 30 s ohne Standbild */
          return meta.then(function (m) {
            if (!m) return;
            if (m.sec) d.film_sec = m.sec;
            if (m.poster) return upload(m.poster, "photo").then(function (pu) { d.film_poster = pu; }, function () {});
          }).then(function () { paint(); });
        }
        else { var i = +t.getAttribute("data-ge-photo") || 0; var ph = d.photos.slice(); ph[i] = url; d.photos = ph; }
        paint();
      }).catch(function (err) { GoDialog.alert(String((err && err.message) || "Upload ging nicht")); });
    });
    page.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-ge]");
      if (!t) return;
      e.preventDefault();
      var a = t.getAttribute("data-ge");
      if (a === "cancel") { page.remove(); return; }
      if (a === "mic") { dictate(); return; }
      collect();
      if (a === "up" || a === "down") {
        var k = t.getAttribute("data-k"), i = d.layout.indexOf(k), j = a === "up" ? i - 1 : i + 1;
        if (i < 1 || j < 1 || j >= d.layout.length) return;
        var l = d.layout.slice(); l[i] = l[j]; l[j] = k; d.layout = l;
        paint();
        var moved = page.querySelector('[data-blk="' + k + '"]');
        if (moved) moved.scrollIntoView({ block: "center", behavior: "smooth" });
        return;
      }
      if (a === "link") { d.account_id = t.getAttribute("data-id"); d._accName = t.getAttribute("data-name"); if (!d.name) d.name = d._accName; paint(); return; }
      if (a === "unlink") { d.account_id = null; paint(); return; }
      if (a === "rmphoto") { var ph = d.photos.slice(); ph[+t.getAttribute("data-i")] = null; d.photos = ph; paint(); return; }
      if (a === "rmfilm") { d.film_url = null; d.film_poster = null; d.film_sec = 30; paint(); return; }
      if (a === "delete") {
        GoDialog.confirm("Beitrag über " + (d.name || "diese Person") + " löschen?", { ok: "Löschen", cancel: "Abbrechen" }).then(function (yes) {
          if (!yes) return;
          host.rest("go_inspiration?id=eq." + encodeURIComponent(r.id), { method: "DELETE", prefer: "return=minimal" })
            .then(function () { page.remove(); if (onChange) onChange(); })
            .catch(function () { GoDialog.alert("Löschen ging nicht."); });
        });
        return;
      }
      if (a === "reject") {
        GoDialog.prompt("Warum lehnst Du ab? Die Person sieht die Begründung.", "", { multiline: true, ok: "Ablehnen", cancel: "Abbrechen" }).then(function (why) {
          if (why === null) return;
          host.rest("go_inspiration?id=eq." + encodeURIComponent(r.id), { method: "PATCH", prefer: "return=minimal", body: { status: "abgelehnt", published: false, review_note: String(why || "").trim() || null, updated_at: new Date().toISOString() } })
            .then(function () { page.remove(); if (host.toast) host.toast("Abgelehnt"); if (onChange) onChange(); })
            .catch(function () { GoDialog.alert("Ging nicht."); });
        });
        return;
      }
      if (a === "approve") { d.published = true; a = "save"; }
      var submitting = a === "submit";
      if (submitting) a = "save";
      if (a !== "save") return;
      if (!String(d.name || "").trim()) { GoDialog.alert("Bitte einen Namen eintragen."); return; }
      if (submitting) {
        var miss = missingFor(d);
        if (miss.length) { GoDialog.alert("Zum Einreichen fehlt noch:", { body: miss.join("\n") + "\n\nDer Film kann später folgen." }); return; }
      }
      var photosClean = d.photos.filter(Boolean).slice(0, 3);
      var body = {
        account_id: d.account_id || null, name: String(d.name).trim(), headline: d.headline || null,
        ziel: d.ziel || null, besonderheit: d.besonderheit || null, voraussetzungen: d.voraussetzungen || null,
        trainingskonzept: d.trainingskonzept || null, lifestyle: d.lifestyle || null, geschichte: d.geschichte || null,
        editorial: d.editorial || null, photos: photosClean, film_url: d.film_url || null,
        film_poster: d.film_url ? d.film_poster || null : null, film_sec: parseInt(d.film_sec, 10) || 30, layout: d.layout.filter(function (k) { return k !== "film"; }),
        film_parts: { interview: parts.interview || "", alltag: parts.alltag || "", training: parts.training.filter(function (x) { return String(x || "").trim(); }) },
        published: admin ? !!d.published : false, sort: parseInt(d.sort, 10) || 0, updated_at: new Date().toISOString()
      };
      if (admin) { body.published = !!d.published; body.status = d.published ? "veroeffentlicht" : d.status || "entwurf"; delete body.account_id; delete body.sort; if (!r) { body.account_id = null; body.sort = 0; } }
      else { body.account_id = host.me(); body.status = submitting ? "eingereicht" : (d.status === "eingereicht" ? "eingereicht" : "entwurf"); delete body.sort; }
      var ask = submitting
        ? GoDialog.confirm("Zur Prüfung einreichen?", { body: "Wir schauen uns Deinen Beitrag an, bearbeiten ihn bei Bedarf und geben ihn frei.", ok: "Einreichen", cancel: "Abbrechen" })
        : Promise.resolve(true);
      ask.then(function (yes) {
        if (!yes) return;
        if (admin && usePending) { body.pending = null; body.pending_at = null; }
        var req = !admin && live
          ? host.rest("rpc/go_inspiration_propose", { method: "POST", body: { p_id: r.id, p_data: body } })
          : r
          ? host.rest("go_inspiration?id=eq." + encodeURIComponent(r.id), { method: "PATCH", prefer: "return=minimal", body: body })
          : host.rest("go_inspiration", { method: "POST", prefer: "return=minimal", body: Object.assign({ created_by: host.me() || null }, body) });
        req.then(function () { page.remove(); if (host.toast) host.toast(submitting ? "Eingereicht. Du hörst von uns." : admin && usePending ? "Änderung übernommen" : "Gespeichert"); if (onChange) onChange(); })
          .catch(function (err) { GoDialog.alert(missing(err) ? "Speichern geht erst mit go-inspiration.sql in Supabase." : "Speichern ging nicht."); });
      });
    });

    /* Diktieren: Spracherkennung des Browsers, Text landet an der zuletzt angetippten Stelle (sonst: Mikrofon der Tastatur) */
    function dictate() {
      var target = lastCe || page.querySelector('[data-ce="editorial"]');
      if (!speech || !target) { GoDialog.alert("Tipp auf eine Stelle und nutz das Mikrofon Deiner Tastatur."); return; }
      var rec = new speech();
      rec.lang = "de-DE";
      rec.interimResults = false;
      var btn = page.querySelector(".gin-mic");
      if (btn) { btn.classList.add("is-on"); btn.textContent = "Hört zu …"; }
      rec.onresult = function (ev) {
        var txt = [].map.call(ev.results, function (x) { return x[0].transcript; }).join(" ").trim();
        if (!txt) return;
        var cur = String(target.innerText || "").trim();
        target.innerText = cur ? cur + " " + txt : txt;
      };
      rec.onend = function () { if (btn) { btn.classList.remove("is-on"); btn.textContent = "Diktieren"; } };
      rec.onerror = rec.onend;
      try { rec.start(); } catch (e) { rec.onend(); }
    }
  }

  function forAccount(id) {
    if (!host || !id) return Promise.resolve(null);
    return host.rest("go_inspiration?account_id=eq." + encodeURIComponent(id) + "&published=is.true&select=*&limit=1")
      .then(function (r) { return (r && r[0]) || null; }).catch(function () { return null; });
  }

  global.GoInspiration = {
    init: function (h) { host = h; ensureCss(); },
    mount: mount,
    open: function (id) {
      var r = (rows || []).filter(function (x) { return String(x.id) === String(id); })[0];
      if (r) openPage(r); else host.rest("go_inspiration?id=eq." + encodeURIComponent(id) + "&select=*").then(function (x) { if (x && x[0]) openPage(x[0]); });
    },
    forAccount: forAccount,
    /* Admin-Reiter Inspiration: Beitrag im Editor öffnen */
    create: function (done) { if (host) edit(null, done); },
    edit: function (id, done, opts) {
      if (!host) return;
      if (opts && opts.pending) edit._pending = id;
      host.rest("go_inspiration?id=eq." + encodeURIComponent(id) + "&select=*").then(function (x) { if (x && x[0]) edit(x[0], done); });
    },
    view: function (id) {
      if (!host) return;
      host.rest("go_inspiration?id=eq." + encodeURIComponent(id) + "&select=*").then(function (x) { if (x && x[0]) openPage(x[0]); });
    }
  };
})(window);
