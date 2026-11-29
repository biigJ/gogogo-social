/* alternatives.js — Alternativen-Katalog (go-alternativen.sql)
 *
 * Aktuell → Kreis → Alternative: statt Kraft/Ausdauer/Sonstiges abzufragen, richtet sich die Auswahl nach dem Event.
 *   1. eventTags(ev)   Event → Schlüssel (Kategorie + Titel), wichtigster zuerst
 *   2. Hat der Coach dem Nutzer eine Auswahl zugeordnet: nur diese (passende zuerst)
 *      sonst Katalog nach Passung, Level des Wochenplans (±1) und Profilziel
 *
 * Gemeinsam genutzt von heute-v3.js (Auswahl), admin-inbox.js (Verwaltung), coach-portal.js (Zuordnung).
 * Host: { rest, me }
 */
(function (global) {
  "use strict";

  var FITS = [
    { key: "kraft_ganz", label: "Kraft Ganzkörper" },
    { key: "kraft_unten", label: "Kraft Unterkörper" },
    { key: "kraft_oben", label: "Kraft Oberkörper" },
    { key: "lauf", label: "Laufen" },
    { key: "rad", label: "Rad" },
    { key: "schwimmen", label: "Schwimmen" },
    { key: "ausdauer", label: "Ausdauer allgemein" },
    { key: "box", label: "Boxen" },
    { key: "zirkel", label: "Zirkel / HYROX" },
    { key: "mobil", label: "Mobilität" },
    { key: "bewegung", label: "Bewegung / Gehen" }
  ];
  var GOALS = ["Gesund laufen", "Rücken stärken", "Gesund bleiben", "Abnehmen", "Muskeln erhalten", "Gelenke schonen", "Hybrid Athlet"];
  var CATS = [
    { key: "kraft", label: "Kraft" },
    { key: "ausdauer", label: "Ausdauer" },
    { key: "alternative", label: "Bewegung" }
  ];
  var EMOJI = { kraft: "🏋️", ausdauer: "🏃", alternative: "🤸" };

  var host = null;
  var cache = { at: 0, rows: null };
  var ctx = { at: 0, uid: "", level: 1, goals: [], assigned: null };

  function rest(path, opts) { return host && host.rest ? host.rest(path, opts) : Promise.reject(new Error("no host")); }
  function me() { return host && host.me ? String(host.me() || "") : ""; }
  function fitLabel(k) { var f = FITS.filter(function (x) { return x.key === k; })[0]; return f ? f.label : k; }
  function splitList(v) { return String(v || "").split(/\s*,\s*/).map(function (x) { return x.trim(); }).filter(Boolean); }

  /* Event → Schlüssel, wichtigster zuerst. Titel schlägt Kategorie (Boxen ist oft „alternative“ oder „ausdauer“). */
  function eventTags(ev) {
    ev = ev || {};
    var t = String(ev.title || (ev.courses && ev.courses.title) || "").toLowerCase();
    var cat = String(ev.category || "");
    var out = [];
    function add() { for (var i = 0; i < arguments.length; i++) if (out.indexOf(arguments[i]) < 0) out.push(arguments[i]); }
    if (/box|pratze|kickbox|kampfsport/.test(t)) add("box", "zirkel", "ausdauer");
    if (cat === "zirkel" || /zirkel|hyrox|circle|crossfit|bootcamp/.test(t)) add("zirkel", "kraft_ganz", "ausdauer");
    if (/lauf|laufen|\brun|jogg|\d+\s*km|intervall|tempo/.test(t)) add("lauf", "ausdauer");
    if (/\brad\b|radfahr|bike|spinning|cycling|indoor ?cycle/.test(t)) add("rad", "ausdauer");
    if (/schwimm|swim/.test(t)) add("schwimmen", "ausdauer");
    if (/mobil|stretch|dehn|yoga|pilates|faszien/.test(t)) add("mobil", "bewegung");
    if (/schritte|spazier|gehen|wander/.test(t)) add("bewegung");
    if (cat === "kraft" || (!out.length && cat !== "ausdauer" && /kraft|training|basics|athletic|gym/.test(t))) {
      if (/bein|legs?\b|glute|\bpo\b|unterkörper|unterkoerper|squat|knie/.test(t)) add("kraft_unten", "kraft_ganz");
      else if (/oberkörper|oberkoerper|upper|push|pull|brust|rücken|arme|schulter/.test(t)) add("kraft_oben", "kraft_ganz");
      else add("kraft_ganz", "kraft_unten", "kraft_oben");
    }
    if (cat === "ausdauer") add("ausdauer", "lauf");
    if (!out.length) add("bewegung", "mobil");
    return out;
  }

  function loadCatalog(force) {
    if (!force && cache.rows && Date.now() - cache.at < 300000) return Promise.resolve(cache.rows);
    return rest("go_alternatives?select=*&order=sort.asc,title.asc").then(function (rows) {
      cache = { at: Date.now(), rows: rows || [] };
      return cache.rows;
    });
  }
  function invalidate() { cache.at = 0; ctx.at = 0; }

  /* Level aus dem aktiven Wochenplan (höchstes), Ziele aus Profil + vom Coach ergänzt, Auswahl des Coaches */
  function loadContext(uid) {
    uid = String(uid || me());
    if (ctx.uid === uid && Date.now() - ctx.at < 300000) return Promise.resolve(ctx);
    var id = encodeURIComponent(uid);
    return Promise.all([
      rest("enrollments?user_id=eq." + id + "&status=eq.aktiv&select=courses(level,is_system)").catch(function () { return []; }),
      rest("go_accounts?id=eq." + id + "&select=training_goal").catch(function () { return []; }),
      rest("go_accounts?id=eq." + id + "&select=coach_goals").catch(function () { return []; }),
      rest("go_alternative_assignments?coachee_id=eq." + id + "&select=alternative_id").catch(function () { return []; })
    ]).then(function (r) {
      var lv = 0;
      (r[0] || []).forEach(function (en) {
        var c = en.courses || {};
        if (!c.is_system && Number(c.level) > lv) lv = Number(c.level);
      });
      var goals = splitList((r[1][0] || {}).training_goal).concat(splitList((r[2][0] || {}).coach_goals));
      var assigned = (r[3] || []).map(function (x) { return String(x.alternative_id); });
      ctx = { at: Date.now(), uid: uid, level: Math.min(3, Math.max(1, lv || 1)), goals: goals, assigned: assigned.length ? assigned : null };
      return ctx;
    });
  }

  function fitScore(alt, tags) {
    var best = -1;
    (alt.fits || []).forEach(function (f) {
      var i = tags.indexOf(f);
      if (i >= 0 && (best < 0 || i < best)) best = i;
    });
    return best < 0 ? 0 : best === 0 ? 30 : best === 1 ? 20 : 10;
  }
  function rank(list, tags, c) {
    return list.map(function (a) {
      var d = Number(a.level || 1) - c.level;
      var s = fitScore(a, tags) + (d === 0 ? 20 : d === -1 ? 10 : d === 1 ? 4 : -20);
      (a.goals || []).forEach(function (g) { if (c.goals.indexOf(g) >= 0) s += 5; });
      return { a: a, s: s, fit: fitScore(a, tags) > 0, d: d };
    }).sort(function (x, y) { return y.s - x.s || (x.a.sort || 0) - (y.a.sort || 0); });
  }

  /* → { items, coached, level } ; Fehler (SQL fehlt) wirft weiter, Aufrufer fällt auf den alten Weg zurück */
  function suggest(ev, opts) {
    opts = opts || {};
    var tags = eventTags(ev);
    return Promise.all([loadCatalog(), loadContext(opts.userId)]).then(function (r) {
      var all = (r[0] || []).filter(function (a) { return a.is_active !== false; });
      var c = r[1];
      if (c.assigned) {
        var mine = all.filter(function (a) { return c.assigned.indexOf(String(a.id)) >= 0; });
        var ranked = rank(mine, tags, c);
        var fitting = ranked.filter(function (x) { return x.fit; });
        return { items: (fitting.length ? fitting : ranked).slice(0, 8).map(function (x) { return x.a; }), coached: true, level: c.level, tags: tags };
      }
      var pool = rank(all, tags, c).filter(function (x) { return x.fit && Math.abs(x.d) <= 1; });
      return { items: pool.slice(0, 5).map(function (x) { return x.a; }), coached: false, level: c.level, tags: tags };
    });
  }

  function label(a) { return ((EMOJI[a.category] || "✨") + " " + a.title).trim(); }
  function metaText(a) {
    return "L" + (a.level || 1) + " · " + (a.fits || []).map(fitLabel).join(", ") + (a.minutes ? " · " + a.minutes + " min" : "");
  }

  global.GoAlternatives = {
    init: function (h) { host = h; },
    FITS: FITS, GOALS: GOALS, CATS: CATS,
    fitLabel: fitLabel,
    eventTags: eventTags,
    loadCatalog: loadCatalog,
    loadContext: loadContext,
    invalidate: invalidate,
    suggest: suggest,
    label: label,
    metaText: metaText
  };
})(window);
