/* plan-picker.js — Wochenplan wählen: Ziel → Karten → Tage schieben → anwenden
 *
 *   GoPlanPicker.open({
 *     host: { rest, me, toast },
 *     mode: "self" | "coach",      self: nur öffentliche Pläne, vorher Ziel-Frage; coach: alle Pläne
 *     userId, userName,            für wen (coach: Coachee)
 *     onDone(result),              nach dem Anwenden
 *   „Individuell“ (nur self): Coach wählen, Nachricht (200 Zeichen), Einverständnis → rpc/go_request_coach
 *     arrange: { courseId, weekdays, weeks }   direkt „Tage schieben“ für den laufenden Plan
 *   })
 *   GoPlanPicker.view({ host, courseId, exercisesOf(session) })   Plan nur ansehen, mit Übungen je Einheit
 *
 * Anwenden: rpc/go_apply_plan (go-wochenplan-wahl.sql) beendet alte Pläne, entfernt offene Termine ab heute
 * und erzeugt die neuen ab heute. Zurück oben links schließt die Ansicht, man landet wieder dort,
 * wo man hereingekommen ist (Woche oder Selbst Coaching).
 */
(function (global) {
  "use strict";

  /* gogogo-Hybrid-Prinzip (docs/ZIELE-WOCHENPLAENE.md), erscheint beim Weg zu den Plänen */
  var PRINZIP =
    "Einfach und wirksam: Grundübungen in jeder Variante.\n\n" +
    "Jede Einheit startet mit Mobilität: Hüftöffnung, Hängen, Hocksitz oder Kniebeuge. Mit Gewicht, sobald Du kräftig genug bist.\n\n" +
    "Danach Sprünge und Würfe, dann eine komplexe Übung. Geräte kommen zum Schluss.\n\n" +
    "Muskeln wachsen bei jeder Wiederholungszahl, solange die letzten Wiederholungen schwer werden.";

  /* Ziele wie im Editor (go/kurse/index.html GOALS), Schlüssel = courses.goals */
  var GOALS = [
    { key: "abnehmen", label: "Abnehmen", sub: "durch mehr Bewegung" },
    { key: "muskelaufbau", label: "Muskelaufbau", sub: "sichtbar stärker werden" },
    { key: "laufen", label: "Gesund laufen", sub: "ohne Knie- und Rückenschmerzen" },
    { key: "schmerzfrei", label: "Schmerzfreiheit im Alltag", sub: "" },
    { key: "hybrid", label: "Hybrid-Athletik", sub: "Kraft und Ausdauer" },
    { key: "hyrox", label: "Für HYROX trainieren", sub: "" },
    { key: "halbmarathon", label: "Für einen Halbmarathon trainieren", sub: "" },
    { key: "klimmzug", label: "Erste Klimmzüge schaffen", sub: "" },
    { key: "beweglich", label: "Beweglichkeit verbessern", sub: "" },
    { key: "haltung", label: "Körperhaltung optimieren", sub: "" },
    { key: "ruecken", label: "Rücken stärken", sub: "weniger Rückenschmerzen" },
    { key: "longevity", label: "Langlebigkeit (Longevity)", sub: "" },
    { key: "herz", label: "Herz-Kreislauf stärken", sub: "" },
    { key: "energie", label: "Mehr Energie im Alltag", sub: "" },
    { key: "schlaf", label: "Besser schlafen", sub: "" },
    { key: "stress", label: "Stressabbau", sub: "" },
    { key: "kopf", label: "Den Kopf freibekommen", sub: "" },
    { key: "routine", label: "Eine feste Routine aufbauen", sub: "" },
    { key: "gesund", label: "Gesund bleiben", sub: "fit für den Alltag" },
    { key: "muskeln", label: "Muskeln erhalten", sub: "stark bleiben mit den Jahren" },
    { key: "gelenke", label: "Gelenke schonen", sub: "Knie, Hüfte, Schulter" },
    { key: "praevention", label: "Verletzungsprävention", sub: "" },
    { key: "comeback", label: "Comeback nach einer Verletzung", sub: "" },
    { key: "knochen", label: "Knochen stärken", sub: "" },
    { key: "sturz", label: "Sturzprävention im Alter", sub: "" },
    { key: "schwangerschaft", label: "Fit nach der Schwangerschaft", sub: "" },
    { key: "balance", label: "Koordination und Balance", sub: "" },
    { key: "selbstbewusst", label: "Selbstbewusstsein stärken", sub: "" },
    { key: "leute", label: "Neue Leute kennenlernen", sub: "" },
    { key: "natur", label: "Zeit in der Natur verbringen", sub: "" },
    { key: "spielerisch", label: "Spielerisch bewegen", sub: "ohne Leistungsdruck" },
    { key: "tanzen", label: "Besser tanzen", sub: "" },
    { key: "bouldern", label: "Bouldern lernen", sub: "" },
    { key: "schwimmen", label: "Schwimmen lernen", sub: "" }
  ];
  var DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  var CAT = { kraft: "Kraft", ausdauer: "Ausdauer", zirkel: "Zirkel", alternative: "Bewegung", spontan: "Spontan" };

  var st = null;

  var CSS =
    ".gpl{position:fixed;inset:0;z-index:9800;background:#F3EEE4;color:#2A2118;display:flex;flex-direction:column;overflow:hidden}" +
    ".gpl__bar{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;padding:max(10px,env(safe-area-inset-top)) 8px 6px}" +
    ".gpl__bar h2{margin:0;text-align:center;font:600 24px/1.15 'Playfair Display',Georgia,serif}" +
    ".gpl__back{width:44px;height:44px;border:0;background:transparent;color:inherit;display:grid;place-items:center;padding:0;cursor:pointer}" +
    ".gpl__body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:6px 16px calc(28px + env(safe-area-inset-bottom))}" +
    ".gpl__lead{margin:4px 0 14px;font-size:15px;line-height:1.4}" +
    ".gpl__q{margin:4px 0 14px}.gpl__q small{display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:rgba(42,33,24,.6)}.gpl__q b{display:block;font:600 20px/1.2 'Playfair Display',Georgia,serif}" +
    ".gpl__goals{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0 0 12px}" +
    ".gpl__goals .gpl__goal{margin:0;padding:10px 12px;min-width:0}.gpl__goal>span:last-child{min-width:0;overflow-wrap:anywhere;hyphens:auto}.gpl__goals .gpl__goal b{font-size:14px;line-height:1.25}" +
    ".gpl__goal{display:flex;align-items:center;gap:12px;width:100%;text-align:left;margin:0 0 8px;padding:12px 14px;border-radius:14px;border:1.5px solid rgba(42,33,24,.2);background:#F6F1E8;color:inherit;font:inherit;cursor:pointer}" +
    ".gpl__goal b{display:block;font-size:16px}.gpl__goal small{display:block;font-size:13px;color:rgba(42,33,24,.65)}" +
    ".gpl__goal.is-on{border-color:#2A2118;background:#2A2118;color:#F6F1E8}.gpl__goal.is-on small{color:rgba(246,241,232,.75)}" +
    ".gpl__tick{flex:none;width:22px;height:22px;border-radius:50%;border:1.5px solid currentColor;display:grid;place-items:center;font-size:13px}" +
    ".gpl__btn{display:block;width:100%;min-height:50px;margin:12px 0 0;border:0;border-radius:999px;background:#2A2118;color:#F6F1E8;font:inherit;font-size:16px;font-weight:700;cursor:pointer}" +
    ".gpl__btn--quiet{background:transparent;color:#2A2118;border:1.5px solid #2A2118}" +
    ".gpl__btn:disabled{opacity:.4}" +
    ".gpl__rail{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:4px 16px 12px;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y}" +
    ".gpl__card{flex:0 0 82%;scroll-snap-align:center;background:#F6F1E8;border-radius:18px;overflow:hidden;border:1px solid rgba(42,33,24,.12);display:flex;flex-direction:column}" +
    ".gpl__art{position:relative;aspect-ratio:5/3;background:#E4DDD0;overflow:hidden}" +
    ".gpl__art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}" +
    ".gpl__play{position:absolute;right:10px;bottom:10px;min-height:34px;padding:0 12px;border-radius:999px;border:0;background:rgba(0,0,0,.65);color:#fff;font:inherit;font-size:13px;font-weight:700;display:inline-flex;align-items:center;gap:6px;cursor:pointer}" +
    ".gpl__pro{position:absolute;top:8px;left:8px;background:#2A2118;color:#F6F1E8;font-size:12px;font-weight:700;padding:3px 11px;border-radius:999px}" +
    ".gpl__free{position:absolute;top:8px;left:8px;background:#C7413B;color:#fff;font-size:12px;font-weight:700;padding:3px 11px;border-radius:999px}" +
    ".gpl__cbody{padding:12px 14px 14px;display:flex;flex-direction:column;gap:6px;flex:1}" +
    ".gpl__cbody h3{margin:0;font:600 21px/1.2 'Playfair Display',Georgia,serif;overflow-wrap:anywhere}" +
    ".gpl__meta{font-size:13px;color:rgba(42,33,24,.7)}" +
    ".gpl__days{margin:4px 0 0;padding:0;list-style:none;font-size:13px;line-height:1.5}" +
    ".gpl__days b{display:inline-block;width:32px}" +
    "body.gpl-open .app-pill{display:none !important}" +
    ".gpl__cbody .gpl__btn{margin-top:auto}" +
    ".gpl__empty{padding:24px 4px;font-size:15px;color:rgba(42,33,24,.7)}" +
    ".gpl .gpl__row{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:center;margin:0 0 8px;padding:0;border:0;border-radius:0;background:none;box-shadow:none}" +
    ".gpl__row>b{font-size:15px}" +
    ".gpl__slot{min-height:52px;border-radius:12px;border:1.5px dashed rgba(42,33,24,.25);display:flex}" +
    ".gpl__chip{flex:1;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:11px;background:#F6F1E8;border:1.5px solid rgba(42,33,24,.18);cursor:grab;user-select:none;-webkit-user-select:none;touch-action:none}" +
    ".gpl__chip small{display:block;font-size:12px;color:rgba(42,33,24,.6)}" +
    ".gpl__chip.is-picked{border-color:#2A2118;box-shadow:0 0 0 2px #2A2118}" +
    ".gpl__chip.is-drag{opacity:.35}" +
    ".gpl__ghost{position:fixed;z-index:9810;pointer-events:none;box-shadow:0 10px 30px rgba(0,0,0,.25);opacity:.95}" +
    ".gpl__grip{flex:none;width:18px;color:rgba(42,33,24,.45)}" +
    ".gpl__indiv-h{margin:4px 0 10px;text-align:center;font:600 30px/1.15 'Playfair Display',Georgia,serif}" +
    ".gpl__with{display:flex;align-items:center;justify-content:center;gap:10px;font-size:17px}" +
    ".gpl__select{min-height:44px;padding:0 16px;border-radius:12px;border:1.5px solid #2A2118;background:#fff;color:#2A2118;font:inherit;font-weight:700;cursor:pointer}" +
    ".gpl__stars{display:flex;justify-content:center;gap:6px;margin:14px 0 8px}" +
    ".gpl__star{width:38px;height:38px;color:rgba(42,33,24,.25)}.gpl__star.is-on{color:#2A2118}.gpl__star svg{width:100%;height:100%}" +
    ".gpl__about{margin:0 auto 14px;max-width:34ch;text-align:center;font-size:15px;line-height:1.45;color:rgba(42,33,24,.8)}" +
    ".gpl__field{display:grid;gap:4px;margin:0 0 10px}.gpl__field textarea{width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1.5px solid rgba(42,33,24,.25);background:#fff;font:inherit;font-size:16px;resize:none}" +
    ".gpl__field small{justify-self:end;color:rgba(42,33,24,.55);font-size:12px}" +
    ".gpl__vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}" +
    ".gpl__check{display:grid;grid-template-columns:22px 1fr;gap:10px;align-items:start;margin:0 0 8px;font-size:14px}.gpl__check input{width:20px;height:20px;margin:1px 0 0;accent-color:#2A2118}" +
    ".gpl__vday{margin:0 0 8px;border-radius:14px;background:#F6F1E8;border:1px solid rgba(42,33,24,.14);overflow:hidden}" +
    ".gpl__vday summary{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:center;padding:12px 14px;list-style:none;cursor:pointer}" +
    ".gpl__vday summary::-webkit-details-marker{display:none}" +
    ".gpl__vday summary span{font-size:15px;font-weight:600}.gpl__vday summary small{display:block;font-size:12px;font-weight:500;color:rgba(42,33,24,.6)}" +
    ".gpl__vlist{margin:0;padding:0 14px 12px 58px;font-size:14px;line-height:1.6}.gpl__vlist small{color:rgba(42,33,24,.6)}" +
    ".gpl__own{display:block;width:100%;box-sizing:border-box;min-height:50px;margin:0 0 4px;padding:0 14px;border-radius:14px;border:1.5px solid rgba(42,33,24,.2);background:#F6F1E8;color:#2A2118;font:inherit;font-size:16px}" +
    ".gpl__link{display:block;margin:14px auto 0;border:0;background:transparent;color:#2A2118;text-decoration:underline;font:inherit;font-size:14px;cursor:pointer}" +
    "@media (min-width:900px){.gpl__body{max-width:980px;margin:0 auto;width:100%}.gpl__card{flex-basis:320px}}";

  function ensureCss() {
    if (document.getElementById("gpl-css")) return;
    var s = document.createElement("style");
    s.id = "gpl-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function days(c) {
    return (c.course_sessions || [])
      .filter(function (s) { return s.block_no === 1 && !s.is_travel; })
      .sort(function (a, b) { return a.session_no - b.session_no; });
  }

  function mixText(c) {
    var n = {};
    days(c).forEach(function (s) { var k = s.category || "kraft"; n[k] = (n[k] || 0) + 1; });
    return ["kraft", "ausdauer", "zirkel", "alternative"].filter(function (k) { return n[k]; })
      .map(function (k) { return n[k] + "× " + CAT[k]; }).join(" · ");
  }

  function coverOf(c) {
    if (c.image_url) return c.image_url;
    var first = days(c).filter(function (s) { return s.category !== "alternative"; })[0];
    return global.GoCovers ? GoCovers.url(null, first ? first.category : "kraft") : "";
  }

  function thumbOf(url) {
    var m = String(url || "").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
    return m ? "https://img.youtube.com/vi/" + m[1] + "/hqdefault.jpg" : "";
  }

  var PLAN_SEL = "id,title,level,description,image_url,is_active,private_for,course_sessions!course_sessions_course_id_fkey(session_no,block_no,is_travel,category,title,unit_course_id)";
  function load() {
    var sel = PLAN_SEL;
    var extra = ",is_public,goals,preview_url,equipment,restrictions";
    var q = "courses?is_active=eq.true&private_for=is.null&order=title.asc,level.asc&limit=300&select=";
    return st.host.rest(q + sel + extra)
      .then(function (rows) { st.newCols = true; return rows; })
      .catch(function () { st.newCols = false; return st.host.rest(q + sel); })
      .then(function (rows) {
        st.plans = (rows || []).filter(function (c) {
          if (days(c).length < 2) return false;
          if (st.mode === "self" && st.newCols && !c.is_public) return false;
          if (st.mode === "self" && !st.newCols) return false;
          return true;
        });
      });
  }

  /* Vorabfrage = Profilziel: erstes gewähltes Ziel landet in go_accounts.training_goal (nur eigener Account) */
  function saveGoalToProfile() {
    var own = String(st.ownGoal || "").trim();
    if (st.mode !== "self" || (!st.goals.length && !own) || !st.host.me) return;
    /* eigenes Ziel (Freitext) geht vor */
    var g = own ? { label: own } : GOALS.filter(function (x) { return x.key === st.goals[0]; })[0];
    var me = st.host.me();
    if (!g || !me) return;
    st.host.rest("go_accounts?id=eq." + encodeURIComponent(me), { method: "PATCH", prefer: "return=minimal", body: { training_goal: g.label } })
      .then(function () {
        try {
          if (global.GoAccountSession) {
            var acc = GoAccountSession.load();
            if (acc) { acc.training_goal = g.label; GoAccountSession.save(acc); }
          }
        } catch (e) {}
      })
      .catch(function () {});
  }

  /* ---------- Schritte ---------- */
  /* Drei Fragen von allgemein zu spezifisch, damit man nicht alle Wochenpläne auf einmal sieht:
     1) Worum geht es Dir? (Bereich)  2) Was genau? (Ziel, nur mit passendem Plan)  3) Was hast Du zur Verfügung? (Ort/Equipment) */
  var TIERS = [
    { name: "Gesund und schmerzfrei", sub: "Rücken, Gelenke, Beweglichkeit, wieder einsteigen", keys: ["gesund", "schmerzfrei", "ruecken", "haltung", "gelenke", "beweglich", "balance", "praevention", "comeback", "knochen", "sturz", "schwangerschaft"] },
    { name: "Wohlfühlen", sub: "Energie, Kopf frei, Routine, Spaß mit anderen", keys: ["energie", "schlaf", "stress", "kopf", "routine", "longevity", "selbstbewusst", "leute", "natur", "spielerisch", "tanzen"] },
    { name: "Stärker und fitter", sub: "Abnehmen, Muskeln, Ausdauer, ein Wettkampf", keys: ["abnehmen", "muskelaufbau", "muskeln", "herz", "laufen", "hybrid", "hyrox", "halbmarathon", "klimmzug", "bouldern", "schwimmen"] }
  ];
  /* neue Ziele ohne Bereich landen bei „Gesund und schmerzfrei“ */
  GOALS.forEach(function (g) {
    if (!TIERS.some(function (t) { return t.keys.indexOf(g.key) !== -1; })) TIERS[0].keys.push(g.key);
  });
  var PLACES = [
    { key: "zuhause", label: "Nur mein Körper", sub: "Zuhause oder draußen, ohne Geräte" },
    { key: "hanteln", label: "Hanteln zuhause", sub: "Kurzhanteln, Kettlebell, Band" },
    { key: "gym", label: "Fitnessstudio", sub: "Geräte und Langhantel" }
  ];
  function placeOf(c) {
    var eq = c.equipment || [];
    if (eq.some(function (x) { return /Gym-Geräte|Langhantel|Schlitten/.test(x); })) return "gym";
    if (eq.some(function (x) { return /Kurzhantel|Kettlebell|Medizinball|Slam-Ball|Boxhandschuhe/.test(x); })) return "hanteln";
    return "zuhause";
  }
  /* wer mehr hat, kann auch das Einfachere: Gym → alle, Hanteln → Hanteln + ohne Geräte */
  function placeOk(c, place) {
    if (!place) return true;
    var p = placeOf(c);
    return place === "gym" || p === "zuhause" || (place === "hanteln" && p === "hanteln");
  }
  function plansFor(goal, place) {
    return (st.plans || []).filter(function (c) {
      return (!goal || (c.goals || []).indexOf(goal) !== -1) && placeOk(c, place);
    });
  }

  function paintGoals() {
    st.step = "goals";
    st.title.textContent = "Dein Ziel";
    var n = Math.max(0, Math.min(2, st.goalStep || 0));
    st.goalStep = n;
    var html = "";
    if (n === 0) {
      html = '<p class="gpl__q"><small>Frage 1 von 3</small><b>Worum geht es Dir am meisten?</b></p><div class="gpl__goals">' +
        TIERS.map(function (t, i) {
          return '<button type="button" class="gpl__goal' + (st.tier === i ? " is-on" : "") + '" data-gpp-tierpick="' + i + '"><span><b>' + esc(t.name) + "</b><small>" + esc(t.sub) + "</small></span></button>";
        }).join("") + "</div>" +
        (st.mode === "self" ? '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-indiv>Individuell mit Coach</button>' +
          /* ohne Fragen: alle freigegebenen Pläne (is_public) */
          '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-all>Alle öffentlichen Wochenpläne</button>' : "");
    } else if (n === 1) {
      var tier = TIERS[st.tier || 0];
      /* nur Ziele, zu denen es einen Plan gibt */
      var goals = GOALS.filter(function (g) { return tier.keys.indexOf(g.key) !== -1 && (!st.plans || plansFor(g.key).length); });
      html = '<p class="gpl__q"><small>Frage 2 von 3</small><b>Was genau?</b></p><div class="gpl__goals">' +
        goals.map(function (g) {
          return '<button type="button" class="gpl__goal' + (st.goals[0] === g.key ? " is-on" : "") + '" data-gpp-goal="' + g.key + '"><span><b>' + esc(g.label) + "</b>" + (g.sub ? "<small>" + esc(g.sub) + "</small>" : "") + "</span></button>";
        }).join("") + "</div>" +
        '<button type="button" class="gpl__link" data-gpp-tier="0">Zurück</button>';
    } else {
      var goal = st.goals[0] || "";
      var opts = PLACES.filter(function (p) { return plansFor(goal, p.key).length; });
      html = '<p class="gpl__q"><small>Frage 3 von 3</small><b>Was hast Du zum Trainieren?</b></p><div class="gpl__goals">' +
        opts.map(function (p) {
          var k = plansFor(goal, p.key).length;
          return '<button type="button" class="gpl__goal" data-gpp-place="' + p.key + '"><span><b>' + esc(p.label) + "</b><small>" + esc(p.sub) + " · " + k + (k === 1 ? " Plan" : " Pläne") + "</small></span></button>";
        }).join("") + "</div>" +
        '<button type="button" class="gpl__link" data-gpp-tier="1">Zurück</button>';
    }
    st.body.innerHTML = html;
    if (st.body) st.body.scrollTop = 0;
  }

  /* ---------- Individuell: Coach anfragen ---------- */
  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.7 6.3.9-4.55 4.43 1.07 6.27L12 17.15 6.38 20.1l1.07-6.27L2.9 9.4l6.3-.9z"/></svg>';
  var JOSCHA = "2d3ab029-0a5f-4388-8da7-52501a87dc8c";
  var COACH_TEXT = {};
  COACH_TEXT[JOSCHA] = "Mann mit einer ganzheitlichen Herangehensweise und Entwickler dieser App mit Hingabe und Interesse an Deiner Herausforderung und konkreten Zielen.";

  function loadCoaches() {
    if (st.coaches) return Promise.resolve(st.coaches);
    return st.host.rest("go_accounts?is_trainer=eq.true&select=id,name,nickname,about_me&order=name.asc&limit=50")
      .catch(function () { return []; })
      .then(function (rows) {
        /* auch der eigene Account bleibt drin (Joscha testet als Coach); Joscha immer dabei */
        st.coaches = (rows || []).slice();
        if (!st.coaches.some(function (c) { return String(c.id) === JOSCHA; })) {
          st.coaches.unshift({ id: JOSCHA, name: "Joscha" });
        }
        var ids = st.coaches.map(function (c) { return c.id; });
        return st.host.rest("go_coach_reviews?coach_id=in.(" + ids.map(encodeURIComponent).join(",") + ")&select=coach_id,stars")
          .catch(function () { return []; })
          .then(function (rv) {
            var sum = {}, n = {};
            (rv || []).forEach(function (r) { sum[r.coach_id] = (sum[r.coach_id] || 0) + r.stars; n[r.coach_id] = (n[r.coach_id] || 0) + 1; });
            st.coaches.forEach(function (c) { c.avg = n[c.id] ? sum[c.id] / n[c.id] : 0; c.count = n[c.id] || 0; });
            return st.coaches;
          });
      });
  }

  function paintIndividual() {
    st.step = "indiv";
    st.title.textContent = "";
    st.body.innerHTML = '<p class="gpl__empty">Lade …</p>';
    loadCoaches().then(function (list) {
      if (st.step !== "indiv") return;
      if (!st.coach) st.coach = list.filter(function (c) { return String(c.id) === JOSCHA; })[0] || list[0] || null;
      var c = st.coach;
      var first = c ? String(c.name || c.nickname || "").split(" ")[0] : "";
      var avg = c ? Math.round(c.avg || 0) : 0;
      var text = c ? (COACH_TEXT[String(c.id)] || c.about_me || "") : "";
      st.body.innerHTML =
        '<h2 class="gpl__indiv-h">Direkt rein</h2>' +
        '<div class="gpl__with"><span>mit</span><button type="button" class="gpl__select" data-gpp-coach>' + esc(first || "Coach wählen") + ' <span aria-hidden="true">▾</span></button></div>' +
        '<div class="gpl__stars" aria-label="' + (c && c.count ? (c.avg.toFixed(1) + " von 5 Sternen") : "Noch keine Bewertung") + '">' +
        [1, 2, 3, 4, 5].map(function (n) { return '<span class="gpl__star' + (n <= avg ? " is-on" : "") + '">' + STAR + "</span>"; }).join("") + "</div>" +
        (text ? '<p class="gpl__about">' + esc(text) + "</p>" : "") +
        '<label class="gpl__field"><span class="gpl__vh">Nachricht</span><textarea id="gpl-msg" maxlength="200" rows="4" placeholder="Schreib Deine Nachricht"></textarea><small id="gpl-count">0 / 200</small></label>' +
        '<label class="gpl__check"><input type="checkbox" id="gpl-wa" checked /> <span>' + esc(first || "Der Coach") + ' darf sich per WhatsApp bei mir melden.</span></label>' +
        '<label class="gpl__check"><input type="checkbox" id="gpl-plan" checked /> <span>' + esc(first || "Der Coach") + ' erstellt mir einen Plan und schreibt mir unter Aktuell.</span></label>' +
        '<button type="button" class="gpl__btn" data-gpp-send' + (c ? "" : " disabled") + ">Senden</button>";
      var ta = document.getElementById("gpl-msg");
      ta.addEventListener("input", function () { document.getElementById("gpl-count").textContent = ta.value.length + " / 200"; });
    });
  }

  function chooseCoach() {
    var list = st.coaches || [];
    if (!global.GoDialog) return;
    GoDialog.choose("Coach wählen", list.map(function (c) {
      return { label: String(c.name || c.nickname || "Coach").split(" ")[0] + (c.count ? " · " + c.avg.toFixed(1) + " ★" : ""), value: String(c.id) };
    })).then(function (id) {
      if (!id) return;
      st.coach = list.filter(function (c) { return String(c.id) === id; })[0] || st.coach;
      paintIndividual();
    });
  }

  function sendIndividual(btn) {
    var c = st.coach;
    if (!c) return;
    var msg = (document.getElementById("gpl-msg") || {}).value || "";
    var wa = !!(document.getElementById("gpl-wa") || {}).checked;
    var plan = !!(document.getElementById("gpl-plan") || {}).checked;
    if (!wa && !plan) {
      var note = btn.parentNode.querySelector(".gpl__err") || document.createElement("p");
      note.className = "gpl__empty gpl__err";
      note.textContent = "Wähl mindestens eins: WhatsApp oder Plan.";
      btn.insertAdjacentElement("afterend", note);
      return;
    }
    btn.disabled = true;
    st.host.rest("rpc/go_request_coach", {
      method: "POST",
      body: { p_coach: c.id, p_message: msg.slice(0, 200), p_whatsapp: wa, p_plan: plan }
    }).then(function () {
      /* Mail an den Coach (web3forms geht an die gogogo-Adresse) */
      st.host.rest("go_accounts?id=eq." + encodeURIComponent(st.userId) + "&select=name,phone").catch(function () { return []; }).then(function (rows) {
      var meRow = (rows && rows[0]) || {};
      try {
        var fd = new FormData();
        fd.append("access_key", "3ffad713-3ad6-491b-bf99-185a87b0d706");
        fd.append("subject", "gogogo: Neuer Coachee für " + (c.name || "Coach"));
        fd.append("from_name", "gogogo App");
        fd.append("message", "Coach: " + (c.name || "") + "\nNeuer Coachee: " + (meRow.name || "") + (wa && meRow.phone ? " (" + meRow.phone + ")" : "") +
          "\nWhatsApp ok: " + (wa ? "ja" : "nein") + "\nPlan + Nachricht unter Aktuell: " + (plan ? "ja" : "nein") +
          "\n\nNachricht:\n" + msg + "\n\nIn der App: Team → Meine Coachees.");
        fetch("https://api.web3forms.com/submit", { method: "POST", body: fd }).catch(function () {});
      } catch (eM) {}
      });
      var first = String(c.name || c.nickname || "Dein Coach").split(" ")[0];
      var done = st.onDone;
      close();
      if (global.GoDialog) GoDialog.alert(first + " meldet sich bei Dir.");
      if (done) done({ coach: c.id });
    }).catch(function (err) {
      btn.disabled = false;
      var m = String((err && err.message) || "");
      var note = btn.parentNode.querySelector(".gpl__err") || document.createElement("p");
      note.className = "gpl__empty gpl__err";
      note.textContent = /go_request_coach|function/.test(m) ? "go-coach-request.sql fehlt noch in Supabase." : "Senden hat nicht geklappt.";
      btn.insertAdjacentElement("afterend", note);
    });
  }

  /* ---------- Assistent (Entwurf nach EGym): Tage, Dauer, Einschränkung, dann drei Pläne ---------- */
  function paintADays() {
    st.step = "aDays"; st.title.textContent = "Dein Rhythmus";
    st.body.innerHTML = '<p class="gpl__q"><small>Frage 1 von 3</small><b>Wie viele Tage pro Woche?</b></p><div class="gpl__goals">' +
      [1, 2, 3, 4, 5, 6, 7].map(function (d) {
        return '<button type="button" class="gpl__goal' + (Number(st.assistAns.days) === d ? " is-on" : "") + '" data-gpp-adays="' + d + '"><span><b>' + d + (d === 1 ? " Tag" : " Tage") + "</b></span></button>";
      }).join("") + "</div>";
    if (st.body) st.body.scrollTop = 0;
  }
  function paintADuration() {
    st.step = "aDur"; st.title.textContent = "Dein Rhythmus";
    st.body.innerHTML = '<p class="gpl__q"><small>Frage 2 von 3</small><b>Wie lange pro Einheit?</b></p><div class="gpl__goals">' +
      [30, 45, 60, 75, 90].map(function (m) {
        return '<button type="button" class="gpl__goal' + (Number(st.assistAns.dur) === m ? " is-on" : "") + '" data-gpp-adur="' + m + '"><span><b>' + m + " Min</b></span></button>";
      }).join("") + "</div>" +
      '<button type="button" class="gpl__link" data-gpp-aback="days">Zurück</button>';
    if (st.body) st.body.scrollTop = 0;
  }
  function paintALimit() {
    st.step = "aLim"; st.title.textContent = "Dein Rhythmus";
    var opts = [["keine", "Nichts, alles geht"], ["ruecken", "Rücken schonen"], ["knie", "Knie schonen"], ["schulter", "Schulter schonen"], ["zeit", "Wenig Zeit"]];
    st.body.innerHTML = '<p class="gpl__q"><small>Frage 3 von 3</small><b>Sollen wir etwas schonen?</b></p><div class="gpl__goals">' +
      opts.map(function (o) {
        return '<button type="button" class="gpl__goal' + (st.assistAns.limit === o[0] ? " is-on" : "") + '" data-gpp-alim="' + o[0] + '"><span><b>' + esc(o[1]) + "</b></span></button>";
      }).join("") + "</div>" +
      '<button type="button" class="gpl__link" data-gpp-aback="dur">Zurück</button>';
    if (st.body) st.body.scrollTop = 0;
  }
  function rankedPlansAssist() {
    var list = (st.plans || []).slice().filter(function (c) {
      return (!st.goals.length || (c.goals || []).some(function (g) { return st.goals.indexOf(g) !== -1; })) &&
        (!st.place || placeOk(c, st.place));
    });
    var wantDays = Number(st.assistAns.days) || 0;
    function dn(c) { return days(c).length; }
    list.sort(function (a, b) {
      return (wantDays ? Math.abs(dn(a) - wantDays) - Math.abs(dn(b) - wantDays) : 0) ||
        (a.level || 9) - (b.level || 9) ||
        String(a.title).localeCompare(String(b.title), "de");
    });
    return list;
  }
  function paintAssistResult() {
    st.step = "aResult"; st.title.textContent = "Dein Vorschlag";
    var list = rankedPlansAssist();
    if (!list.length) {
      st.body.innerHTML = '<p class="gpl__empty">Zu Deinen Angaben gibt es noch keinen Plan.</p>' +
        '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-goals>Noch mal</button>';
      return;
    }
    /* auf drei auffüllen, falls zu wenige genau passen: weitere öffentliche Pläne (gleiche Ausrüstung) als Pro-Vorschläge */
    if (list.length < 3) {
      var have = {};
      list.forEach(function (c) { have[String(c.id)] = 1; });
      var extra = (st.plans || []).filter(function (c) {
        return !have[String(c.id)] && (!st.place || placeOk(c, st.place));
      }).sort(function (a, b) {
        return (a.level || 9) - (b.level || 9) || String(a.title).localeCompare(String(b.title), "de");
      });
      list = list.concat(extra).slice(0, 3);
    }
    var three = list.slice(0, 3);
    st.body.innerHTML = '<p class="gpl__lead">Drei Pläne für Dich. Einer gratis, zwei mit Pro. Du kannst später jederzeit wechseln.</p>' +
      '<div class="gpl__rail">' + three.map(function (c, i) {
        var pro = i > 0;
        var img = thumbOf(c.preview_url) || coverOf(c);
        return '<article class="gpl__card">' +
          '<div class="gpl__art">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : "") +
          (pro ? '<span class="gpl__pro">Pro</span>' : '<span class="gpl__free">Gratis</span>') + "</div>" +
          '<div class="gpl__cbody"><h3>' + esc(c.title) + "</h3>" +
          '<span class="gpl__meta">' + (c.level ? "Level " + c.level + " · " : "") + esc(mixText(c)) + "</span>" +
          (pro
            ? '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-pro="' + esc(c.id) + '">Mit Pro freischalten</button>'
            : '<button type="button" class="gpl__btn" data-gpp-apply="' + esc(c.id) + '">Diesen nehmen</button>') +
          "</div></article>";
      }).join("") + "</div>";
    if (st.body) st.body.scrollTop = 0;
  }

  function paintList() {
    st.step = "list";
    st.title.textContent = "Wochenpläne";
    var list = (st.plans || []).slice();
    /* Einschränkung aus „Kurz zu Dir“: passende Pläne bleiben, auch wenn das Ziel ein anderes ist */
    var R = global.GoPlanRules, P = st.mode === "self" ? st.prefs : null;
    var lims = (P && P.limits) || [];
    if (st.goals.length) {
      list = list.filter(function (c) {
        return (c.goals || []).some(function (g) { return st.goals.indexOf(g) !== -1; }) ||
          (lims.length && R && R.limitHit && R.limitHit(c, lims));
      });
    }
    if (st.place) list = list.filter(function (c) { return placeOk(c, st.place); });
    /* passende Anzahl Kraft-Einheiten zuerst (Onboarding), dann Level */
    var want = global.GoPlanRules && st.prefs ? GoPlanRules.kraftWant(st.prefs) : null;
    function kn(c) { return days(c).filter(function (s) { return (s.category || "kraft") === "kraft"; }).length; }
    list.sort(function (a, b) {
      return (R && R.fit && P ? R.fit(a, P) - R.fit(b, P) : 0) ||
        (want == null ? 0 : Math.abs(kn(a) - want) - Math.abs(kn(b) - want)) ||
        (a.level || 9) - (b.level || 9) || String(a.title).localeCompare(String(b.title), "de");
    });
    var lead = st.mode === "coach"
      ? "Für " + esc(st.userName || "Coachee") + ": Plan wählen, dann die Tage schieben."
      : st.goals.length ? "Passend zu Deinem Ziel. Wischen, dann „Anwenden“." : "Wischen, dann „Anwenden“.";
    if (!list.length) {
      st.body.innerHTML = '<p class="gpl__empty">' +
        (st.newCols === false ? "Noch keine Pläne freigegeben (go-wochenplan-wahl.sql ausführen)." :
          st.goals.length ? "Zu diesem Ziel gibt es noch keinen Plan." : "Noch keine Pläne freigegeben.") + "</p>" +
        (st.mode === "self" ? '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-goals>Ziel ändern</button>' : "");
      return;
    }
    st.body.innerHTML = (st.mode === "coach" ? '<p class="gpl__lead">' + lead + "</p>" : "") +
      '<div class="gpl__rail">' + list.map(function (c) {
        var thumb = thumbOf(c.preview_url);
        var img = thumb || coverOf(c);
        return '<article class="gpl__card">' +
          '<div class="gpl__art">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" />' : "") +
          (c.preview_url ? '<button type="button" class="gpl__play" data-gpp-play="' + esc(c.id) + '">▶ Video</button>' : "") +
          "</div>" +
          '<div class="gpl__cbody"><h3>' + esc(c.title) + "</h3>" +
          '<span class="gpl__meta">' + (c.level ? "Level " + c.level + " · " : "") + esc(mixText(c)) + "</span>" +
          '<ul class="gpl__days">' + days(c).map(function (s) {
            return "<li><b>" + DAYS[s.session_no - 1] + "</b>" + esc(s.title) + "</li>";
          }).join("") + "</ul>" +
          '<button type="button" class="gpl__btn" data-gpp-apply="' + esc(c.id) + '">' + (st.onPick ? "Auswählen" : "Anwenden") + "</button></div></article>";
      }).join("") + "</div>" +
      (st.mode === "coach" ? '<button type="button" class="gpl__btn gpl__btn--quiet" data-gpp-close>Abbrechen</button>' : "") +
      (st.mode === "self" ? '<button type="button" class="gpl__link" data-gpp-goals>Ziel ändern</button>' : "");
  }

  function startArrange(id, weekdays) {
    var c = (st.plans || []).filter(function (p) { return String(p.id) === String(id); })[0];
    if (!c) return;
    var ds = days(c);
    if (weekdays && weekdays.length === ds.length) {
      /* laufender Plan: aktuelle Wochentage übernehmen */
      var cur = [null, null, null, null, null, null, null];
      weekdays.forEach(function (wd, i) { if (wd >= 0 && wd < 7 && cur[wd] == null) cur[wd] = i; });
      if (cur.filter(function (x) { return x != null; }).length === ds.length) {
        st.arr = { plan: c, ds: ds, order: cur, picked: null };
        paintArrange();
        return;
      }
    }
    /* order[weekday] = Index in ds. Start: Reihenfolge des Plans, Zirkel auf Freitag */
    var order = [0, 1, 2, 3, 4, 5, 6].map(function (i) { return i < ds.length ? i : null; });
    var zi = ds.findIndex(function (s) { return s.category === "zirkel"; });
    if (zi !== -1 && zi !== 4) {
      var pos = order.indexOf(zi);
      var tmp = order[4];
      order[4] = zi;
      order[pos] = tmp;
    }
    /* Regeln aus dem Onboarding: fester Termin, Abstand der Kraft-Einheiten, Vereinstage (plan-rules.js) */
    var note = "";
    if (st.prefs && global.GoPlanRules && ds.length === 7) {
      var ruled = GoPlanRules.arrange(ds, st.prefs);
      if (ruled && ruled.filter(function (x) { return x != null; }).length === ds.length) {
        order = ruled;
        note = GoPlanRules.note(ds, order, st.prefs);
      }
    }
    st.arr = { plan: c, ds: ds, order: order, picked: null, note: note };
    paintArrange();
  }

  function paintArrange() {
    st.step = "arrange";
    st.title.textContent = "Tage schieben";
    var a = st.arr;
    st.body.innerHTML =
      '<p class="gpl__lead"><b>' + esc(a.plan.title) + "</b>" + (a.plan.level ? " · Level " + a.plan.level : "") +
      "<br>Zieh die Einheiten auf den passenden Tag. Oder tipp zwei an, dann tauschen sie.</p>" +
      (a.note ? '<p class="gpl__lead" style="margin-top:-4px">' + esc(a.note) + "</p>" : "") +
      DAYS.map(function (d, wd) {
        var i = a.order[wd];
        var s = i == null ? null : a.ds[i];
        return '<div class="gpl__row"><b>' + d + '</b><div class="gpl__slot" data-gpp-slot="' + wd + '">' +
          (s ? '<div class="gpl__chip' + (a.picked === wd ? " is-picked" : "") + '" data-gpp-chip="' + wd + '">' +
            '<svg class="gpl__grip" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>' +
            "<span>" + esc(s.title) + "<small>" + esc(CAT[s.category] || s.category || "") + "</small></span></div>" : "") +
          "</div></div>";
      }).join("") +
      '<button type="button" class="gpl__btn" data-gpp-confirm>' + (st.arrangeOnly ? "Speichern" : st.mode === "coach" ? "Zuordnen" : "Übernehmen") + "</button>" +
      (st.arrangeOnly ? "" : '<button type="button" class="gpl__link" data-gpp-back-list>Anderen Plan wählen</button>');
  }

  function swap(a, b) {
    if (a === b || a == null || b == null) return;
    var o = st.arr.order;
    var t = o[a];
    o[a] = o[b];
    o[b] = t;
  }

  function confirmApply(btn) {
    var a = st.arr;
    var weekdays = a.ds.map(function (s, i) { return a.order.indexOf(i); });
    if (weekdays.length !== 7 || weekdays.some(function (w) { return w < 0; })) {
      if (st.host.toast) st.host.toast("Der Plan braucht 7 Tage.");
      return;
    }
    btn.disabled = true;
    st.host.rest("rpc/go_apply_plan", {
      method: "POST",
      body: st.weeks ? { p_user: st.userId, p_course: a.plan.id, p_weekdays: weekdays, p_weeks: st.weeks } : { p_user: st.userId, p_course: a.plan.id, p_weekdays: weekdays }
    }).then(function (res) {
      var r = res || {};
      /* Nutzer selbst: keine Meldung mit Zahlen (verwirrend), der Kalender zeigt den Plan. Coach: kurze Bestätigung */
      if (st.mode === "coach" && st.host.toast) st.host.toast("Wochenplan eingetragen");
      var done = st.onDone;
      close();
      if (done) done(r);
    }).catch(function (err) {
      btn.disabled = false;
      var m = String((err && err.message) || "");
      var msg = /go_apply_plan|function/.test(m) ? "go-wochenplan-wahl.sql fehlt noch in Supabase." : /not public/.test(m) ? "Dieser Plan ist nicht freigegeben." : "Anwenden hat nicht geklappt.";
      var note = btn.parentNode.querySelector(".gpl__err") || document.createElement("p");
      note.className = "gpl__empty gpl__err";
      note.textContent = msg;
      btn.insertAdjacentElement("afterend", note);
    });
  }

  /* ---------- Ziehen (Pointer) ---------- */
  function bindDrag(root) {
    var drag = null;
    root.addEventListener("pointerdown", function (e) {
      var chip = e.target.closest("[data-gpp-chip]");
      if (!chip || st.step !== "arrange") return;
      var r = chip.getBoundingClientRect();
      drag = { from: Number(chip.getAttribute("data-gpp-chip")), chip: chip, x0: e.clientX, y0: e.clientY, dy: e.clientY - r.top, moved: false, ghost: null, w: r.width, left: r.left };
      try { chip.setPointerCapture(e.pointerId); } catch (eC) {}
    });
    root.addEventListener("pointermove", function (e) {
      if (!drag) return;
      if (!drag.moved && Math.abs(e.clientY - drag.y0) + Math.abs(e.clientX - drag.x0) < 6) return;
      if (!drag.moved) {
        drag.moved = true;
        drag.ghost = drag.chip.cloneNode(true);
        drag.ghost.classList.add("gpl__ghost");
        drag.ghost.style.width = drag.w + "px";
        drag.ghost.style.left = drag.left + "px";
        document.body.appendChild(drag.ghost);
        drag.chip.classList.add("is-drag");
      }
      drag.ghost.style.top = (e.clientY - drag.dy) + "px";
    });
    function end(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      if (d.ghost) d.ghost.remove();
      if (!d.moved) return; /* Tipp: über click */
      d.chip.classList.remove("is-drag");
      var el = document.elementFromPoint(e.clientX, e.clientY);
      var slot = el && el.closest ? el.closest("[data-gpp-slot]") : null;
      if (slot) swap(d.from, Number(slot.getAttribute("data-gpp-slot")));
      st.arr.picked = null;
      st.suppressClick = true;
      setTimeout(function () { if (st) st.suppressClick = false; }, 0);
      paintArrange();
    }
    root.addEventListener("pointerup", end);
    root.addEventListener("pointercancel", function () {
      if (drag && drag.ghost) drag.ghost.remove();
      if (drag) drag.chip.classList.remove("is-drag");
      drag = null;
    });
  }

  function showPlans() {
    saveGoalToProfile();
    if (st.assist) { return st.assistDone ? paintAssistResult() : paintADays(); }
    paintList();
    /* gogogo-Hybrid-Prinzip: einmal je Öffnen, wenn die Pläne erscheinen */
    if (!st.prinzipShown && global.GoDialog) {
      st.prinzipShown = true;
      global.GoDialog.alert("So trainierst Du mit gogogo", { body: PRINZIP, center: true, ok: "Pläne ansehen" });
    }
  }

  function onClick(e) {
    if (st.suppressClick) { st.suppressClick = false; return; }
    var t = e.target;
    if (t.closest("[data-gpp-close]")) return back();
    var tp = t.closest("[data-gpp-tierpick]");
    if (tp) {
      st.tier = parseInt(tp.getAttribute("data-gpp-tierpick"), 10) || 0;
      st.goalStep = 1;
      return paintGoals();
    }
    var g = t.closest("[data-gpp-goal]");
    if (g) {
      st.goals = [g.getAttribute("data-gpp-goal")];
      st.place = "";
      /* Ort schon im Onboarding beantwortet: Frage 3 überspringen */
      var known = st.prefs && st.prefs.place;
      if (known && plansFor(st.goals[0], known).length) { st.place = known; return showPlans(); }
      /* nur ein Ort mit Plänen: Frage 3 überspringen */
      var places = PLACES.filter(function (p) { return plansFor(st.goals[0], p.key).length; });
      if (places.length > 1) { st.goalStep = 2; return paintGoals(); }
      return showPlans();
    }
    var pl = t.closest("[data-gpp-place]");
    if (pl) {
      st.place = pl.getAttribute("data-gpp-place");
      return showPlans();
    }
    var tierBtn = t.closest("[data-gpp-tier]");
    if (tierBtn) {
      st.goalStep = parseInt(tierBtn.getAttribute("data-gpp-tier"), 10) || 0;
      paintGoals();
      if (st.body) st.body.scrollTop = 0;
      return;
    }
    if (t.closest("[data-gpp-next]")) return showPlans();
    var ad = t.closest("[data-gpp-adays]");
    if (ad) { st.assistAns.days = Number(ad.getAttribute("data-gpp-adays")); return paintADuration(); }
    var adu = t.closest("[data-gpp-adur]");
    if (adu) { st.assistAns.dur = Number(adu.getAttribute("data-gpp-adur")); return paintALimit(); }
    var ali = t.closest("[data-gpp-alim]");
    if (ali) { st.assistAns.limit = ali.getAttribute("data-gpp-alim"); st.assistDone = true; return paintAssistResult(); }
    var ab = t.closest("[data-gpp-aback]");
    if (ab) { return ab.getAttribute("data-gpp-aback") === "days" ? paintADays() : paintADuration(); }
    var pro = t.closest("[data-gpp-pro]");
    if (pro) { if (global.GoDialog) global.GoDialog.alert("gogogo Pro", { body: "Dieser Plan gehört zu gogogo Pro. Bald verfügbar für 20 € im Monat. Der Algorithmus passt Deinen Plan dann über die Wochen immer besser an.", center: true }); return; }
    if (t.closest("[data-gpp-goals]")) { st.goalStep = 0; st.goals = []; st.place = ""; st.assistDone = false; return paintGoals(); }
    if (t.closest("[data-gpp-indiv]")) return paintIndividual();
    if (t.closest("[data-gpp-all]")) { st.goalStep = 0; st.goals = []; st.place = ""; return showPlans(); }
    if (t.closest("[data-gpp-coach]")) return chooseCoach();
    var send = t.closest("[data-gpp-send]");
    if (send) return sendIndividual(send);
    var play = t.closest("[data-gpp-play]");
    if (play) {
      var c = (st.plans || []).filter(function (p) { return String(p.id) === play.getAttribute("data-gpp-play"); })[0];
      if (c && global.GoExMedia && GoExMedia.open) GoExMedia.open(c.title, c.preview_url);
      else if (c) global.open(c.preview_url, "_blank", "noopener");
      return;
    }
    var ap = t.closest("[data-gpp-apply]");
    if (ap) {
      /* Nur auswählen (Coach-Portal: Feld „Wochenplan“): Plan zurückgeben, nichts anlegen */
      if (st.onPick) { var cb = st.onPick, pid = ap.getAttribute("data-gpp-apply"); close(); cb(pid); return; }
      return startArrange(ap.getAttribute("data-gpp-apply"));
    }
    if (t.closest("[data-gpp-back-list]")) return paintList();
    var conf = t.closest("[data-gpp-confirm]");
    if (conf) return confirmApply(conf);
    var chip = t.closest("[data-gpp-chip]");
    if (chip) {
      var wd = Number(chip.getAttribute("data-gpp-chip"));
      if (st.arr.picked == null) st.arr.picked = wd;
      else { swap(st.arr.picked, wd); st.arr.picked = null; }
      return paintArrange();
    }
    var slot = t.closest("[data-gpp-slot]");
    if (slot && st.arr && st.arr.picked != null) {
      swap(st.arr.picked, Number(slot.getAttribute("data-gpp-slot")));
      st.arr.picked = null;
      paintArrange();
    }
  }

  /* Zurück: Schritt zurück, auf der ersten Seite schließen (dann ist man wieder in Woche bzw. Selbst Coaching) */
  function back() {
    if (st.step === "aDays") return paintGoals();
    if (st.step === "aDur") return paintADays();
    if (st.step === "aLim") return paintADuration();
    if (st.step === "aResult") { st.assistDone = false; return paintALimit(); }
    if (st.step === "arrange" && !st.arrangeOnly) return st.assist ? paintAssistResult() : paintList();
    if (st.step === "indiv") return paintGoals();
    if (st.step === "list" && st.mode === "self") return paintGoals();
    /* erster Schritt: eine Ebene zurück ins öffnende Menü, nicht ganz raus */
    var cb = st.onBack;
    close();
    if (cb) cb();
  }

  function close() {
    if (!st) return;
    if (st.root) st.root.remove();
    document.body.classList.remove("gpl-open");
    st = null;
  }

  function open(opts) {
    opts = opts || {};
    if (!opts.host || !opts.host.rest) return;
    ensureCss();
    if (st) close();
    var root = document.createElement("div");
    root.className = "gpl";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.innerHTML =
      '<div class="gpl__bar"><button type="button" class="gpl__back" data-gpp-close aria-label="Zurück">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 6.5 8.2 12l6 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "</button><h2></h2><span></span></div>" +
      '<div class="gpl__body"><p class="gpl__empty">Lade …</p></div>';
    document.body.appendChild(root);
    document.body.classList.add("gpl-open");
    st = {
      root: root, body: root.querySelector(".gpl__body"), title: root.querySelector("h2"),
      host: opts.host, mode: opts.mode === "coach" ? "coach" : "self",
      userId: opts.userId || (opts.host.me && opts.host.me()), userName: opts.userName || "",
      onDone: opts.onDone, onEditWeek: opts.onEditWeek, onPick: opts.onPick, goals: [], plans: null, step: "load",
      arrangeOnly: !!(opts.arrange && opts.arrange.courseId), weeks: (opts.arrange && opts.arrange.weeks) || 0,
      onBack: (typeof opts.onBack === "function" ? opts.onBack : null),
      assist: !!opts.assist, assistAns: {}, assistDone: false
    };
    st.title.textContent = "Wochenpläne";
    root.addEventListener("click", onClick);
    bindDrag(root);
    var s0 = st;
    var arr = opts.arrange;
    var ready = load();
    /* Onboarding-Antworten (go-training-prefs.sql): Ort vorbelegen, Pläne nach Kraft-Anzahl sortieren, Tage verteilen */
    var prefJob = st.userId ? st.host.rest("go_accounts?id=eq." + encodeURIComponent(st.userId) + "&select=training_prefs")
      .then(function (rows) { if (st === s0) st.prefs = (rows && rows[0] && rows[0].training_prefs) || null; })
      .catch(function () {}) : Promise.resolve();
    ready = Promise.all([ready, prefJob]).then(function () {});
    if (arr && arr.courseId) {
      /* privater Coachee-Plan fehlt in der Liste: einzeln nachladen */
      ready = ready.then(function () {
        if ((st.plans || []).some(function (p) { return String(p.id) === String(arr.courseId); })) return;
        return st.host.rest("courses?id=eq." + encodeURIComponent(arr.courseId) + "&select=" + PLAN_SEL)
          .then(function (rows) { if (rows && rows[0]) st.plans.push(rows[0]); });
      });
    }
    ready.then(function () {
      if (st !== s0) return;
      if (arr && arr.courseId) {
        startArrange(arr.courseId, arr.weekdays);
        if (st.step !== "arrange") st.body.innerHTML = '<p class="gpl__empty">Plan nicht gefunden.</p>';
        return;
      }
      if (st.mode === "self") paintGoals(); else paintList();
    }).catch(function () {
      if (st !== s0) return;
      st.body.innerHTML = '<p class="gpl__empty">Pläne konnten nicht geladen werden.</p>';
    });
  }

  /* ---------- Nur ansehen: Tage mit Übungen, nichts änderbar ---------- */
  function view(opts) {
    opts = opts || {};
    if (!opts.host || !opts.host.rest || !opts.courseId) return;
    ensureCss();
    if (st) close();
    var root = document.createElement("div");
    root.className = "gpl";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.innerHTML =
      '<div class="gpl__bar"><button type="button" class="gpl__back" data-gpp-close aria-label="Zurück">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 6.5 8.2 12l6 5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
      "</button><h2>Plan ansehen</h2><span></span></div>" +
      '<div class="gpl__body"><p class="gpl__empty">Lade …</p></div>';
    document.body.appendChild(root);
    document.body.classList.add("gpl-open");
    st = { root: root, body: root.querySelector(".gpl__body"), title: root.querySelector("h2"), host: opts.host, step: "view", mode: "view" };
    root.addEventListener("click", function (e) { if (e.target.closest("[data-gpp-close]")) close(); });
    var s0 = st;
    var plan = null;
    opts.host.rest("courses?id=eq." + encodeURIComponent(opts.courseId) + "&select=" + PLAN_SEL)
      .then(function (rows) {
        plan = rows && rows[0];
        if (!plan) throw new Error("none");
        var units = days(plan).map(function (d) { return d.unit_course_id; }).filter(Boolean);
        if (!units.length) return [];
        return opts.host.rest("course_sessions?course_id=in.(" + units.map(encodeURIComponent).join(",") +
          ")&block_no=eq.1&is_travel=eq.false&select=course_id,title,category,blocks,session_no&order=session_no.asc")
          .catch(function () { return []; });
      })
      .then(function (unitRows) {
        if (st !== s0) return;
        var byUnit = {};
        (unitRows || []).forEach(function (r) { if (!byUnit[r.course_id]) byUnit[r.course_id] = r; });
        st.title.textContent = shortTitle(plan.title);
        st.body.innerHTML = '<p class="gpl__lead">' + (plan.level ? "Level " + plan.level + " · " : "") + esc(mixText(plan)) + "</p>" +
          days(plan).map(function (d) {
            var ses = d.unit_course_id ? byUnit[d.unit_course_id] : null;
            var ex = ses && opts.exercisesOf ? (opts.exercisesOf(ses) || []) : [];
            return '<details class="gpl__vday"' + (ex.length ? "" : " disabled") + "><summary><b>" + DAYS[d.session_no - 1] + "</b><span>" + esc(d.title) +
              "<small>" + esc(CAT[d.category] || d.category || "") + (ex.length ? " · " + ex.length + (ex.length === 1 ? " Übung" : " Übungen") : "") + "</small></span></summary>" +
              (ex.length ? '<ol class="gpl__vlist">' + ex.map(function (x) {
                return "<li>" + esc(x.name || x.label || "") + (x.note ? " <small>" + esc(x.note) + "</small>" : "") + "</li>";
              }).join("") + "</ol>" : "") + "</details>";
          }).join("");
      })
      .catch(function () {
        if (st !== s0) return;
        st.body.innerHTML = '<p class="gpl__empty">Plan konnte nicht geladen werden.</p>';
      });
  }

  /* „Bulletproof Knees – Läuferkraft …“ → „Bulletproof Knees“ */
  function shortTitle(t) {
    return String(t || "").split(/\s[–—-]\s|\s·\s|:|\(/)[0].trim() || String(t || "");
  }

  global.GoPlanPicker = { open: open, close: close, view: view, shortTitle: shortTitle, GOALS: GOALS };
})(window);
