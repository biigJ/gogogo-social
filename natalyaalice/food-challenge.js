/* food-challenge.js — Plus → Ernährung: 4 Wochen Einnahme gegen Verbrauch (go-food-challenge.sql)
 *
 *   GoFood.init(host)        host: { rest, me, myName, toast, friends(), coachId(), estimate(text, meal) → {kcal,protein,carbs,fat},
 *                                    getBmr() → Zahl|0, setBmr(n) → Promise, start() → Promise (Buchung), challenge() → {day,days,start,end,over}|null,
 *                                    openProfile?(p) }
 *   GoFood.onboard()         Start: so funktioniert's, Grundverbrauch, Bettgehzeit, dann Wochenplan anbieten
 *   GoFood.openWeek()        Wochenplan je Wochentag im Layout von „Tage bearbeiten“: Events + Mahlzeiten, darunter je Tag eine leere Zeile zum Hinzufügen
 *   GoFood.openDay(iso)      Tagesprotokoll: gegessen, verbraucht, Bilanz; Zeitleiste aus Events, geplanten und eingetragenen Mahlzeiten, Bewegung
 *   GoFood.mountPlus(el, owned)  Plus-Seite: Stand, Heute, Wochenplan, einladen, Coach; Einladungen annehmen
 *   GoFood.cardInfo(iso)     Karte in Aktuell: Titel/Text; GoFood.cardDue() → Karte nur ab Bettgehzeit bis 4 Uhr, solange der Tag offen ist
 *
 * Verbrauch = Grundverbrauch + erledigte Events (Minuten × kcal/Min je Art, Schritte × 0,04) + eingetragene Bewegung.
 * Kalorien der Mahlzeiten: Schätzung aus dem Text (host.estimate); KI-Berechnung kommt später.
 */
(function (global) {
  "use strict";

  var host = null;
  var settings = null; /* { bedtime, bmr } */
  var dayCache = {}; /* iso → { eat, burn } für die Karte in Aktuell */
  var MEALS = ["Frühstück", "Vormittag", "Mittagessen", "Pre-Workout", "Post-Workout", "Nachmittag", "Abendessen", "Abend-Snack"];
  var MOVES = [["Gehen", 4], ["Laufen", 10], ["Rad", 7], ["Kraft", 6], ["Schwimmen", 8], ["Haushalt / Garten", 4], ["Sonstiges", 5]];
  var KCAL_MIN = { kraft: 6, ausdauer: 9, zirkel: 10, alternative: 4 };
  var WD_ORDER = [1, 2, 3, 4, 5, 6, 0];
  var GOALS = [[0, "Halten (kein Defizit)"], [300, "300 kcal"], [500, "500 kcal"], [750, "750 kcal"]];
  var WD_SHORT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

  function rest(p, o) { return host.rest(p, o); }
  function me() { return String(host.me() || ""); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function todayIso() { return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }); }
  function addDays(iso, n) { var d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function wdOf(iso) { return new Date(iso + "T12:00:00Z").getUTCDay(); }
  function hhmm(ts) { return ts ? new Date(ts).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }) : ""; }
  function nowHHMM() { return hhmm(new Date().toISOString()); }
  function fmt(n) { return Math.round(n || 0).toLocaleString("de-DE"); }
  function dayLabel(iso) {
    if (iso === todayIso()) return "Heute";
    if (iso === addDays(todayIso(), -1)) return "Gestern";
    return new Date(iso + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" });
  }
  function berlinOffset(iso) {
    /* „+01:00“ bzw. „+02:00“ für den Tag (Sommerzeit) */
    var d = new Date(iso + "T12:00:00Z");
    var berlin = Number(d.toLocaleString("en-US", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false }));
    return berlin === 14 ? "+02:00" : "+01:00";
  }
  function toast(m) { if (host.toast) host.toast(m); }
  function fail(err) {
    var m = String((err && err.message) || "");
    GoDialog.alert(/go_food|relation|schema cache|PGRST20/i.test(m) ? "Dafür muss go-food-challenge.sql in Supabase laufen." : "Ging gerade nicht. Bitte nochmal versuchen.");
  }

  /* ---------- Einstellungen ---------- */
  function loadSettings() {
    if (!me()) return Promise.resolve({ bedtime: "22:30", bmr: 0 });
    return rest("go_food_settings?account_id=eq." + encodeURIComponent(me()) + "&select=bedtime,bmr,goal_deficit").then(function (r) {
      settings = (r && r[0]) || { bedtime: "22:30", bmr: 0, goal_deficit: 500 };
      return settings;
    }).catch(function () { settings = settings || { bedtime: "22:30", bmr: 0 }; return settings; });
  }
  function saveSettings(patch) {
    settings = Object.assign({ bedtime: "22:30", bmr: 0, goal_deficit: 500 }, settings || {}, patch || {});
    return rest("go_food_settings?on_conflict=account_id", {
      method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
      body: { account_id: me(), bedtime: settings.bedtime, bmr: settings.bmr || null, goal_deficit: Number(settings.goal_deficit) || 0, updated_at: new Date().toISOString() }
    });
  }
  function bmrNow() { return Number((settings && settings.bmr) || (host.getBmr && host.getBmr()) || 0) || 0; }
  function goal() { return settings && settings.goal_deficit != null ? Number(settings.goal_deficit) : 500; }
  /* Abend-Check: ab der Bettgehzeit bis 4 Uhr früh (nach Mitternacht gilt noch der Vortag) */
  function isEvening() {
    var b = String((settings && settings.bedtime) || "22:30").split(":");
    var bed = Number(b[0]) * 60 + Number(b[1] || 0);
    var n = nowHHMM().split(":"), now = Number(n[0]) * 60 + Number(n[1]);
    if (bed < 240) return now >= bed && now < 240;
    return now >= bed || now < 240;
  }
  function checkDay() {
    var n = nowHHMM().split(":");
    return Number(n[0]) < 4 ? addDays(todayIso(), -1) : todayIso();
  }
  /* Karte in Aktuell: nur zur Bettgehzeit und solange der Tag offen ist */
  function cardDue() {
    if (!settings || !isEvening()) return null;
    var d = checkDay();
    var c = dayCache[d];
    if (!c) { loadDay(d).then(function (x) { if (!x.closed) notifyChange(); }).catch(function () {}); return null; }
    if (c.closed) return null;
    return { day: d, startsAt: d + "T" + (settings.bedtime || "22:30") + ":00" + berlinOffset(d) };
  }
  function goalLine(diff) {
    var g = goal();
    var def = -diff;
    if (!g) return Math.abs(diff) <= 150 ? "Ziel halten ✓" : "Ziel halten: " + (diff > 0 ? "+" : "") + fmt(diff) + " kcal";
    return def >= g ? "Ziel Defizit " + fmt(g) + " kcal ✓" : "Ziel Defizit " + fmt(g) + " kcal: noch " + fmt(g - def) + " kcal";
  }

  /* ---------- Daten eines Tages ---------- */
  function eventsBetween(fromIso, toIso, uid) {
    var id = encodeURIComponent(uid || me());
    return rest("events?user_id=eq." + id + "&starts_at=gte." + encodeURIComponent(fromIso + "T00:00:00" + berlinOffset(fromIso)) +
      "&starts_at=lt." + encodeURIComponent(addDays(toIso, 1) + "T00:00:00" + berlinOffset(toIso)) +
      "&status=neq.ausgefallen&select=id,title,category,starts_at,status,duration_min,steps,distance_km,item_type&order=starts_at.asc&limit=200")
      .then(function (r) { return (r || []).filter(function (e) { return e.item_type !== "nutrition_log"; }); })
      .catch(function () { return []; });
  }
  function eventBurn(e) {
    if (!e || e.status !== "erledigt") return 0;
    var steps = Number(e.steps || 0);
    if (steps) return Math.round(steps * 0.04);
    var min = Number(e.duration_min || 0) || 45;
    var byMin = min * (KCAL_MIN[e.category] || 5);
    var byKm = Number(e.distance_km || 0) * 60;
    return Math.round(Math.max(byMin, byKm));
  }
  function loadDay(iso, uid) {
    var id = encodeURIComponent(uid || me());
    return Promise.all([
      rest("go_food_log?account_id=eq." + id + "&day=eq." + iso + "&select=*&order=at.asc.nullslast,created_at.asc").catch(function () { return []; }),
      rest("go_food_plan?account_id=eq." + id + "&weekday=eq." + wdOf(iso) + "&select=*&order=at.asc").catch(function () { return []; }),
      eventsBetween(iso, iso, uid),
      rest("go_food_days?account_id=eq." + id + "&day=eq." + iso + "&select=closed_at").catch(function () { return []; })
    ]).then(function (r) {
      var logs = r[0] || [], plan = r[1] || [], evs = r[2] || [];
      var eat = 0, move = 0;
      logs.forEach(function (l) { if (l.kind === "move") move += Number(l.kcal || 0); else eat += Number(l.kcal || 0); });
      var act = evs.reduce(function (s, e) { return s + eventBurn(e); }, 0) + move;
      var bmr = uid && uid !== me() ? 0 : bmrNow();
      var day = { iso: iso, logs: logs, plan: plan, events: evs, closed: !!(r[3] && r[3][0]), eat: eat, act: act, bmr: bmr, burn: bmr + act };
      if (!uid || uid === me()) dayCache[iso] = { eat: eat, burn: day.burn, closed: day.closed };
      return day;
    });
  }

  /* ---------- Overlay (Blatt von unten, Stil der Kalender-Blätter) ---------- */
  function css() {
    if (document.getElementById("gfood-css")) return;
    var st = document.createElement("style");
    st.id = "gfood-css";
    st.textContent =
      ".gfood{position:fixed;inset:0;z-index:10050;display:flex;flex-direction:column;justify-content:flex-end;background:rgba(20,16,12,.45)}" +
      ".gfood__card{max-height:calc(100dvh - env(safe-area-inset-top,0px) - 28px);overflow-y:auto;-webkit-overflow-scrolling:touch;background:#F3EEE4;color:#2A2118;border-radius:22px 22px 0 0;padding:20px 16px calc(18px + env(safe-area-inset-bottom,0px));box-sizing:border-box}" +
      ".gfood__title{margin:0 0 4px;text-align:center;font:600 22px/1.2 'Playfair Display',Georgia,serif}" +
      ".gfood__sub{margin:0 0 14px;text-align:center;font:400 14px/1.4 Inter,system-ui,sans-serif;opacity:.75}" +
      ".gfood__bal{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:4px 0 6px;text-align:center}" +
      ".gfood__bal b{display:block;font:700 22px/1.1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums}" +
      ".gfood__bal span{font:500 12px/1.3 Inter,system-ui,sans-serif;opacity:.7}" +
      ".gfood__bar{position:relative;height:10px;margin:6px 2px 4px;border-radius:999px;background:rgba(42,33,24,.12);overflow:hidden}" +
      ".gfood__bar i{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:#2A2118}" +
      ".gfood__bar i.is-over{background:#C7413B}" +
      ".gfood__note{margin:6px 0 14px;text-align:center;font:400 13px/1.4 Inter,system-ui,sans-serif;opacity:.7}" +
      ".gfood__h{margin:18px 0 8px;font:700 13px/1.2 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;opacity:.7}" +
      ".gfood .wr-dayrow{min-height:56px;cursor:pointer;text-align:left;width:100%;font:inherit;color:inherit}" +
      ".gfood .wr-days{display:flex;flex-direction:column;gap:8px}" +
      ".gfood .wr-dayrow.is-plan{border-style:dashed;background:transparent}" +
      ".gfood .wr-dayrow.is-ev{background:#E9E1D3}" +
      ".gfood .wr-dayrow.is-empty{background:transparent;border-style:dashed}" +
      ".gfood__row{display:flex;align-items:center;gap:8px;min-width:0}" +
      ".gfood__row b{flex:none}" +
      ".gfood__row .gfood__t{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}" +
      ".gfood__row small{flex:none;font-size:13px;opacity:.7;font-variant-numeric:tabular-nums}" +
      ".gfood__txt{display:block;margin-top:3px;font-size:13px;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".gfood__ok{flex:none;min-height:30px;padding:0 12px;border-radius:999px;border:1.5px solid currentColor;background:transparent;color:inherit;font:600 13px/1 Inter,system-ui,sans-serif}" +
      ".gfood__btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}" +
      ".gfood__btn{min-height:48px;border-radius:999px;border:1.5px solid #2A2118;background:transparent;color:#2A2118;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
      ".gfood__btn.is-dark{background:#2A2118;color:#F6F1E8}" +
      ".gfood__btn.is-wide{grid-column:1/-1}" +
      ".gfood__peer{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 2px;border-bottom:1px solid rgba(42,33,24,.12);font:400 14px/1.3 Inter,system-ui,sans-serif}" +
      ".gfood__peer b{font-weight:600}" +
      ".gfood-form label{display:block;margin:0 0 12px;font:600 13px/1.3 Inter,system-ui,sans-serif}" +
      ".gfood-form input,.gfood-form select,.gfood-form textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;min-height:46px;padding:10px 12px;border:1px solid rgba(42,33,24,.3);border-radius:12px;background:#fff;color:#2A2118;font:400 16px/1.4 Inter,system-ui,sans-serif}" +
      ".gfood-form textarea{min-height:96px;resize:none}" +
      ".gfood-form .gfood__two{display:grid;grid-template-columns:1fr 1fr;gap:10px}" +
      ".gfood-plus{margin-top:6px;text-align:left}" +
      ".gfood-plus__stand{margin:4px 0 12px;text-align:center;font:400 15px/1.4 Inter,system-ui,sans-serif}" +
      ".gfood-plus__grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}" +
      ".gfood-plus__inv{margin:0 0 14px;padding:12px 14px;border-radius:14px;background:#FFE680;color:#3B2F00;font:400 14px/1.4 Inter,system-ui,sans-serif}" +
      ".gfood-plus__inv .gfood__btns{margin-top:10px}" +
      ".gfood-plus__inv .gfood__btn{border-color:#3B2F00;color:#3B2F00}" +
      ".gfood-plus__inv .gfood__btn.is-dark{background:#3B2F00;color:#FFE680}" +
      ".gfood-plus__day{display:flex;justify-content:space-between;gap:10px;width:100%;padding:10px 2px;border:0;border-bottom:1px solid rgba(42,33,24,.12);background:none;color:inherit;font:400 14px/1.3 Inter,system-ui,sans-serif;text-align:left;cursor:pointer}";
    document.head.appendChild(st);
  }
  function sheet(html, onClick) {
    css();
    var el = document.createElement("div");
    el.className = "gfood";
    el.innerHTML = '<div class="gfood__card" role="dialog" aria-modal="true">' + html + "</div>";
    el.addEventListener("click", function (e) {
      if (e.target === el || (e.target.closest && e.target.closest("[data-gf-close]"))) { el.remove(); return; }
      if (onClick) onClick(e, el);
    });
    document.body.appendChild(el);
    return el;
  }
  function closeBtn(label) { return '<div class="gfood__btns"><button type="button" class="gfood__btn is-wide" data-gf-close>' + esc(label || "Schließen") + "</button></div>"; }

  /* Eingabe Mahlzeit / Bewegung (ein Formular, Einsprechen über das Mikrofon der Tastatur) */
  function entryForm(kind, cur, title) {
    return new Promise(function (resolve) {
      cur = cur || {};
      var isMove = kind === "move";
      var el = sheet(
        '<h2 class="gfood__title">' + esc(title) + "</h2>" +
        '<p class="gfood__sub">' + (isMove ? "Was hast Du gemacht und wie lange?" : "Tipp aufs Mikrofon Deiner Tastatur und sprich es ein. Mengen helfen beim Schätzen.") + "</p>" +
        '<div class="gfood-form"><div class="gfood__two">' +
        (isMove
          ? '<label>Art<select data-f="title">' + MOVES.map(function (m) { return "<option" + (m[0] === cur.title ? " selected" : "") + ">" + esc(m[0]) + "</option>"; }).join("") + "</select></label>" +
            '<label>Minuten<input data-f="min" type="text" inputmode="numeric" value="' + esc(cur.min || "30") + '" /></label>'
          : '<label>Mahlzeit<select data-f="title">' + MEALS.map(function (m) { return "<option" + (m === cur.title ? " selected" : "") + ">" + esc(m) + "</option>"; }).join("") + "</select></label>" +
            '<label>Uhrzeit<input data-f="at" type="time" value="' + esc(cur.at || nowHHMM()) + '" /></label>') +
        "</div>" +
        (isMove ? "" : '<label>Was gab es?<textarea data-f="text" placeholder="z. B. 2 Scheiben Vollkornbrot mit Käse, 1 Apfel">' + esc(cur.text || "") + "</textarea></label>") +
        '<label>kcal (leer = geschätzt)<input data-f="kcal" type="text" inputmode="numeric" value="' + esc(cur.kcalManual ? cur.kcal : "") + '" /></label>' +
        "</div>" +
        '<div class="gfood__btns"><button type="button" class="gfood__btn" data-gf-cancel>Abbrechen</button><button type="button" class="gfood__btn is-dark" data-gf-save>Speichern</button></div>' +
        (cur.id ? '<div class="gfood__btns"><button type="button" class="gfood__btn is-wide" data-gf-del>Löschen</button></div>' : ""),
        function (e, root) {
          var t = e.target.closest && e.target.closest("[data-gf-cancel],[data-gf-save],[data-gf-del]");
          if (!t) return;
          if (t.hasAttribute("data-gf-cancel")) { root.remove(); resolve(null); return; }
          if (t.hasAttribute("data-gf-del")) {
            GoDialog.confirm("Eintrag löschen?", { ok: "Löschen", cancel: "Abbrechen" }).then(function (y) { if (y) { root.remove(); resolve({ del: true }); } });
            return;
          }
          var v = function (k) { var i = root.querySelector('[data-f="' + k + '"]'); return i ? String(i.value || "").trim() : ""; };
          var manual = Number(v("kcal").replace(",", ".")) || 0;
          var out = { title: v("title") };
          if (isMove) {
            var min = Math.max(1, Number(v("min")) || 30);
            var rate = (MOVES.filter(function (m) { return m[0] === out.title; })[0] || [0, 5])[1];
            out.text = min + " min";
            out.min = min;
            out.at = nowHHMM();
            out.kcal = manual || Math.round(min * rate);
          } else {
            out.text = v("text");
            out.at = v("at") || nowHHMM();
            if (!out.text) { var ta = root.querySelector('[data-f="text"]'); if (ta) ta.focus(); return; }
            var est = host.estimate ? host.estimate(out.text, out.title) : { kcal: 400 };
            out.kcal = manual || est.kcal || 0;
            out.protein = est.protein || null; out.carbs = est.carbs || null; out.fat = est.fat || null;
          }
          out.kcalManual = !!manual;
          root.remove();
          resolve(out);
        });
      var first = el.querySelector(isMove ? '[data-f="min"]' : '[data-f="text"]');
      if (first && !cur.id) setTimeout(function () { try { first.focus(); } catch (eF) {} }, 120);
    });
  }

  /* ---------- Wochenplan (Layout „Tage bearbeiten“) ---------- */
  function openWeek() {
    var today = todayIso();
    Promise.all([
      rest("go_food_plan?account_id=eq." + encodeURIComponent(me()) + "&select=*&order=at.asc").catch(function () { return null; }),
      eventsBetween(today, addDays(today, 6))
    ]).then(function (r) {
      if (r[0] === null) { fail({ message: "go_food" }); return; }
      var plan = r[0] || [], evs = r[1] || [];
      var rows = WD_ORDER.map(function (wd) {
        var label = WD_SHORT[wd];
        var parts = [];
        evs.filter(function (e) { return new Date(e.starts_at).toLocaleDateString("en-US", { timeZone: "Europe/Berlin", weekday: "short" }) === ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][wd]; })
          .forEach(function (e) {
            parts.push({ t: hhmm(e.starts_at), h: '<div class="wr-dayrow is-ev"><div class="wr-dayrow__mid"><div class="gfood__row"><b>' + label + '</b><span class="gfood__t">' +
              esc(String(e.title || "Training").replace(/^[^A-Za-zÄÖÜäöü0-9]+\s*/, "")) + "</span><small>" + esc(hhmm(e.starts_at)) + "</small></div></div><span></span></div>" });
          });
        plan.filter(function (p) { return Number(p.weekday) === wd; }).forEach(function (p) {
          parts.push({ t: p.at, h: '<button type="button" class="wr-dayrow" data-gf-plan="' + esc(p.id) + '"><div class="wr-dayrow__mid"><div class="gfood__row"><b>' + label + '</b><span class="gfood__t">🍽 ' +
            esc(p.meal) + "</span><small>" + esc(p.at) + "</small></div>" + (p.text ? '<span class="gfood__txt">' + esc(p.text) + (p.kcal ? " · ~" + fmt(p.kcal) + " kcal" : "") + "</span>" : "") + "</div><span></span></button>" });
        });
        parts.sort(function (a, b) { return String(a.t).localeCompare(String(b.t)); });
        /* immer eine leere Zeile darunter: Mahlzeit hinzufügen; ohne Events bleibt der Tag sonst frei */
        parts.push({ t: "99", h: '<button type="button" class="wr-dayrow is-empty" data-gf-add="' + wd + '"><div class="wr-dayrow__mid"><span class="wr-dayrow__title"><b>' + label + '</b> <span class="wr-dayrow__free">' +
          (parts.length ? "+ Mahlzeit" : "frei · + Mahlzeit") + "</span></span></div><span></span></button>" });
        return parts.map(function (x) { return x.h; }).join("");
      }).join("");
      sheet('<h2 class="gfood__title">Deine Essenswoche</h2><p class="gfood__sub">Mahlzeiten wiederholen sich jede Woche. Im Tagesprotokoll hakst Du sie ab oder passt sie an.</p>' +
        '<div class="wr-days wr-days--all">' + rows + "</div>" + closeBtn("Fertig"), function (e, root) {
        var add = e.target.closest && e.target.closest("[data-gf-add]");
        var ed = e.target.closest && e.target.closest("[data-gf-plan]");
        if (add) {
          var wd = Number(add.getAttribute("data-gf-add"));
          entryForm("meal", {}, WD_SHORT[wd] + ": Mahlzeit planen").then(function (v) {
            if (!v || v.del) return;
            rest("go_food_plan", { method: "POST", prefer: "return=minimal", body: { account_id: me(), weekday: wd, at: v.at, meal: v.title, text: v.text, kcal: v.kcal || null } })
              .then(function () { root.remove(); openWeek(); }).catch(fail);
          });
        }
        if (ed) {
          var p = plan.filter(function (x) { return String(x.id) === ed.getAttribute("data-gf-plan"); })[0];
          if (!p) return;
          entryForm("meal", { id: p.id, title: p.meal, at: p.at, text: p.text, kcal: p.kcal }, WD_SHORT[p.weekday] + ": Mahlzeit ändern").then(function (v) {
            if (!v) return;
            var req = v.del
              ? rest("go_food_plan?id=eq." + encodeURIComponent(p.id), { method: "DELETE", prefer: "return=minimal" })
              : rest("go_food_plan?id=eq." + encodeURIComponent(p.id), { method: "PATCH", prefer: "return=minimal", body: { at: v.at, meal: v.title, text: v.text, kcal: v.kcal || null } });
            req.then(function () { root.remove(); openWeek(); }).catch(fail);
          });
        }
      });
    });
  }

  /* ---------- Tagesprotokoll ---------- */
  function balanceHtml(d) {
    var pct = d.burn ? Math.min(100, Math.round(d.eat / d.burn * 100)) : 0;
    var diff = d.eat - d.burn;
    return '<div class="gfood__bal"><div><b>' + fmt(d.eat) + "</b><span>gegessen</span></div><div><b>" + fmt(d.burn) + "</b><span>verbraucht</span></div>" +
      "<div><b>" + (diff > 0 ? "+" : "") + fmt(diff) + "</b><span>" + (diff > 0 ? "Überschuss" : "Defizit") + "</span></div></div>" +
      '<div class="gfood__bar"><i class="' + (d.eat > d.burn ? "is-over" : "") + '" style="width:' + pct + '%"></i></div>' +
      '<p class="gfood__note"><b>' + esc(goalLine(diff)) + "</b><br>Verbrauch = Grundverbrauch " + fmt(d.bmr) + " kcal" + (d.bmr ? "" : " (fehlt, unter Einstellungen eintragen)") + " + Bewegung " + fmt(d.act) + " kcal. Werte geschätzt.</p>";
  }
  function openDay(iso) {
    iso = iso || todayIso();
    var ch = host.challenge ? host.challenge() : null;
    Promise.all([settings ? Promise.resolve(settings) : loadSettings(), loadDay(iso)]).then(function (r) {
      var d = r[1];
      var done = {};
      d.logs.forEach(function (l) { if (l.plan_id) done[l.plan_id] = true; });
      var items = [];
      d.events.forEach(function (e) {
        var b = eventBurn(e);
        items.push({ t: hhmm(e.starts_at), h: '<div class="wr-dayrow is-ev"><div class="wr-dayrow__mid"><div class="gfood__row"><b>' + esc(hhmm(e.starts_at)) + '</b><span class="gfood__t">' +
          esc(String(e.title || "Training").replace(/^[^A-Za-zÄÖÜäöü0-9]+\s*/, "")) + "</span><small>" + (e.status === "erledigt" ? "−" + fmt(b) + " kcal" : "geplant") + "</small></div></div><span></span></div>" });
      });
      d.plan.forEach(function (p) {
        if (done[p.id]) return;
        items.push({ t: p.at, h: '<div class="wr-dayrow is-plan"><div class="wr-dayrow__mid"><div class="gfood__row"><b>' + esc(p.at) + '</b><span class="gfood__t">🍽 ' + esc(p.meal) + "</span>" +
          '<button type="button" class="gfood__ok" data-gf-eat="' + esc(p.id) + '">Gegessen</button></div>' + (p.text ? '<span class="gfood__txt">' + esc(p.text) + "</span>" : "") + "</div><span></span></div>" });
      });
      d.logs.forEach(function (l) {
        var mv = l.kind === "move";
        items.push({ t: l.at || "99", h: '<button type="button" class="wr-dayrow" data-gf-log="' + esc(l.id) + '"><div class="wr-dayrow__mid"><div class="gfood__row"><b>' + esc(l.at || "") + '</b><span class="gfood__t">' +
          (mv ? "🚶 " : "🍽 ") + esc(l.title || (mv ? "Bewegung" : "Mahlzeit")) + "</span><small>" + (mv ? "−" : "") + fmt(l.kcal) + " kcal</small></div>" +
          (l.text ? '<span class="gfood__txt">' + esc(l.text) + "</span>" : "") + "</div><span></span></button>" });
      });
      items.sort(function (a, b) { return String(a.t).localeCompare(String(b.t)); });
      var evening = iso === checkDay() && isEvening();
      var head = (ch && !ch.over ? "Tag " + Math.min(ch.day - (Date.parse(todayIso()) - Date.parse(iso)) / 864e5, ch.days) + " von " + ch.days + " · " : "") + dayLabel(iso);
      sheet('<h2 class="gfood__title">' + (evening && !d.closed ? "Abend-Check" : "Tagesprotokoll") + '</h2><p class="gfood__sub">' + esc(head) +
        (evening && !d.closed ? " · Trag ein, was noch fehlt, dann schließ den Tag ab." : "") + "</p>" +
        balanceHtml(d) +
        '<div class="wr-days wr-days--all">' + (items.length ? items.map(function (x) { return x.h; }).join("") : '<p class="gfood__note">Noch nichts eingetragen. Iss, sprich es ein, fertig.</p>') + "</div>" +
        '<div class="gfood__btns"><button type="button" class="gfood__btn is-dark" data-gf-new="meal">Mahlzeit eintragen</button><button type="button" class="gfood__btn" data-gf-new="move">Bewegung eintragen</button>' +
        (d.closed ? '<button type="button" class="gfood__btn is-wide" disabled>Tag abgeschlossen ✓</button>' : '<button type="button" class="gfood__btn is-wide" data-gf-close-day>Tag abschließen</button>') + "</div>" +
        '<p class="gfood__note">Alles hier ist privat. Erst mit „Tag abschließen“ geht eine Zusammenfassung an Dich und die Eingeladenen.</p>' +
        closeBtn(), function (e, root) {
        var t = e.target.closest ? e.target : null;
        if (!t) return;
        var reopen = function () { root.remove(); openDay(iso); notifyChange(); };
        var nb = t.closest("[data-gf-new]");
        if (nb) {
          var kind = nb.getAttribute("data-gf-new");
          entryForm(kind, iso === todayIso() ? {} : { at: "12:00" }, kind === "move" ? "Bewegung eintragen" : "Mahlzeit eintragen").then(function (v) {
            if (!v || v.del) return;
            rest("go_food_log", { method: "POST", prefer: "return=minimal", body: Object.assign({ account_id: me(), day: iso, kind: kind }, pick(v)) }).then(reopen).catch(fail);
          });
          return;
        }
        var eat = t.closest("[data-gf-eat]");
        if (eat) {
          var p = d.plan.filter(function (x) { return String(x.id) === eat.getAttribute("data-gf-eat"); })[0];
          if (!p) return;
          var est = host.estimate ? host.estimate(p.text || p.meal, p.meal) : {};
          GoDialog.confirm(p.meal + " wie geplant eintragen?", { body: (p.text || "") + " · ~" + fmt(p.kcal || est.kcal) + " kcal", ok: "Eintragen", cancel: "Abbrechen" }).then(function (y) {
            if (!y) return;
            rest("go_food_log", { method: "POST", prefer: "return=minimal", body: { account_id: me(), day: iso, kind: "meal", at: p.at, title: p.meal, text: p.text || "", kcal: p.kcal || est.kcal || 0, protein: est.protein || null, carbs: est.carbs || null, fat: est.fat || null, plan_id: p.id } })
              .then(reopen).catch(fail);
          });
          return;
        }
        var lg = t.closest("[data-gf-log]");
        if (lg) {
          var l = d.logs.filter(function (x) { return String(x.id) === lg.getAttribute("data-gf-log"); })[0];
          if (!l) return;
          entryForm(l.kind, { id: l.id, title: l.title, at: l.at, text: l.text, kcal: l.kcal, kcalManual: true, min: parseInt(l.text, 10) || 30 }, l.kind === "move" ? "Bewegung ändern" : "Mahlzeit ändern").then(function (v) {
            if (!v) return;
            var req = v.del
              ? rest("go_food_log?id=eq." + encodeURIComponent(l.id), { method: "DELETE", prefer: "return=minimal" })
              : rest("go_food_log?id=eq." + encodeURIComponent(l.id), { method: "PATCH", prefer: "return=minimal", body: pick(v) });
            req.then(reopen).catch(fail);
          });
          return;
        }
        if (t.closest("[data-gf-close-day]")) {
          var sum = summaryText(d);
          GoDialog.confirm("Tag abschließen und Zusammenfassung posten?", { body: sum + "\n\nGeht an Dich und alle, die mitmachen.", ok: "Abschließen", cancel: "Abbrechen" }).then(function (y) {
            if (!y) return;
            rest("go_food_days?on_conflict=account_id,day", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", body: { account_id: me(), day: iso } })
              .then(function () { return postSummary(sum); })
              .then(function () { toast("Tag abgeschlossen, Zusammenfassung gepostet"); reopen(); }).catch(fail);
          });
        }
      });
    }).catch(fail);
  }
  /* Zusammenfassung nach dem Abend-Check: gegessen, trainiert, Bilanz, Ziel */
  function summaryText(d) {
    var meals = d.logs.filter(function (l) { return l.kind !== "move"; });
    var moves = d.events.filter(function (e) { return e.status === "erledigt"; }).map(function (e) {
      return String(e.title || "Training").replace(/^[^A-Za-zÄÖÜäöü0-9]+\s*/, "") + " (−" + fmt(eventBurn(e)) + ")";
    }).concat(d.logs.filter(function (l) { return l.kind === "move"; }).map(function (l) { return (l.title || "Bewegung") + " " + (l.text || "") + " (−" + fmt(l.kcal) + ")"; }));
    var diff = d.eat - d.burn;
    return "🥗 Abend-Check " + dayLabel(d.iso).replace("Heute", new Date(d.iso + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" })) + "\n" +
      "Gegessen " + fmt(d.eat) + " kcal" + (meals.length ? ": " + meals.map(function (l) { return (l.title || "Mahlzeit") + " " + String(l.text || "").slice(0, 60) + " (" + fmt(l.kcal) + ")"; }).join(", ") : "") + "\n" +
      "Trainiert: " + (moves.length ? moves.join(", ") : "nichts eingetragen") + "\n" +
      "Verbraucht " + fmt(d.burn) + " kcal · " + (diff > 0 ? "Überschuss " + fmt(diff) : "Defizit " + fmt(-diff)) + " kcal · " + goalLine(diff);
  }
  function postSummary(text) {
    return loadPeers().then(function (peers) {
      return rest("go_aktuell_posts", { method: "POST", prefer: "return=minimal",
        body: { author_id: me(), audience: "team", recipients: peers.map(function (p) { return p.id; }), body: String(text).slice(0, 2000) } });
    });
  }
  function pick(v) {
    var o = { at: v.at || null, title: v.title || "", text: v.text || "", kcal: Math.round(v.kcal || 0) };
    if (v.protein != null) o.protein = v.protein;
    if (v.carbs != null) o.carbs = v.carbs;
    if (v.fat != null) o.fat = v.fat;
    return o;
  }
  function notifyChange() { try { document.dispatchEvent(new CustomEvent("go:food-change")); } catch (e) {} }

  /* ---------- Mitmachende ---------- */
  function loadBuddies() {
    var id = encodeURIComponent(me());
    return rest("go_food_buddies?or=(owner_id.eq." + id + ",member_id.eq." + id + ")&select=id,owner_id,member_id,role,status,owner:go_accounts!go_food_buddies_owner_id_fkey(id,name),member:go_accounts!go_food_buddies_member_id_fkey(id,name)&order=created_at.desc")
      .catch(function () { return []; });
  }
  function loadPeers() {
    return loadBuddies().then(function (l) {
      var seen = {}, out = [];
      (l || []).forEach(function (b) {
        if (b.status !== "accepted") return;
        var other = String(b.owner_id) === me() ? b.member : b.owner;
        if (other && !seen[other.id]) { seen[other.id] = 1; out.push({ id: String(other.id), name: String(other.name || "?").split(" ")[0] }); }
      });
      return out;
    });
  }
  function inviteFriends() {
    var fr = (host.friends ? host.friends() : []) || [];
    var share = function () {
      var txt = "Machst Du mit? 4 Wochen Ernährung mit gogogo: abends Bewegung eintragen, Mahlzeiten einsprechen, gemeinsam dranbleiben.";
      var url = location.origin + "/workout/";
      if (navigator.share) { navigator.share({ title: "gogogo Ernährung", text: txt, url: url }).catch(function () {}); return; }
      global.open("https://wa.me/?text=" + encodeURIComponent(txt + " " + url), "_blank");
    };
    if (!fr.length) { share(); return; }
    GoDialog.pick("Freunde einladen", fr.map(function (p) { return { label: String(p.name || p.nickname || "Freund"), value: String(p.id) }; }), { ok: "Einladen" }).then(function (ids) {
      if (ids === null || ids === undefined) return;
      if (!ids.length) return;
      Promise.all(ids.map(function (id) { return rest("rpc/go_food_invite", { method: "POST", body: { p_to: id, p_role: "friend" } }); }))
        .then(function () { toast(ids.length === 1 ? "Einladung gesendet" : ids.length + " Einladungen gesendet"); notifyChange(); }).catch(fail);
    });
  }
  function addCoach() {
    rest("go_accounts?is_trainer=is.true&select=id,name&order=name.asc&limit=100").then(function (rows) {
      var mine = host.coachId ? String(host.coachId() || "") : "";
      var list = (rows || []).filter(function (c) { return String(c.id) !== me(); });
      list.sort(function (a, b) { return (String(b.id) === mine) - (String(a.id) === mine); });
      if (!list.length) { GoDialog.alert("Noch keine Coaches in der Liste."); return; }
      GoDialog.choose("Coach hinzufügen", list.map(function (c) { return { label: String(c.name || "Coach") + (String(c.id) === mine ? " · Dein Coach" : ""), value: String(c.id) }; }), { sub: "Dein Coach sieht Dein Tagesprotokoll und begleitet die 4 Wochen." }).then(function (id) {
        if (!id) return;
        var c = list.filter(function (x) { return String(x.id) === id; })[0];
        GoDialog.confirm(String((c && c.name) || "Coach").split(" ")[0] + " als Coach anfragen?", { ok: "Anfragen", cancel: "Abbrechen" }).then(function (y) {
          if (!y) return;
          rest("rpc/go_food_invite", { method: "POST", body: { p_to: id, p_role: "coach" } }).then(function () { toast("Anfrage gesendet"); notifyChange(); }).catch(fail);
        });
      });
    }).catch(fail);
  }

  /* ---------- Onboarding ---------- */
  function onboard() {
    var bedtimes = ["21:00", "21:30", "22:00", "22:30", "23:00", "23:30", "00:00"];
    return GoDialog.confirm("4 Wochen Ernährung", {
      body: "Warum: Du siehst jeden Tag, was Du isst und was Du verbrauchst. Nach 4 Wochen kennst Du Deine Muster.\n\n" +
        "So geht's:\n1. Mahlzeiten einsprechen, wenn Du isst (oder im Wochenplan vorplanen und abhaken).\n2. Trainings aus Deinen Events zählen automatisch.\n" +
        "3. Zur Bettgehzeit kommt der Abend-Check: Rest eintragen, Bewegung ergänzen, Tag abschließen.\n\n" +
        "Alles bleibt privat. Erst nach dem Abend-Check geht eine Zusammenfassung an Dich und die Eingeladenen.\n\n" +
        "Dafür brauchst Du: Deinen Grundverbrauch, Dein Ziel-Defizit und eine Bettgehzeit.",
      ok: "Weiter", cancel: "Abbrechen"
    }).then(function (y) {
      if (!y) return null;
      var cur = bmrNow();
      return GoDialog.prompt("Grundverbrauch in kcal pro Tag", cur ? String(cur) : "1800", { type: "number", ok: "Weiter" }).then(function (v) {
        if (v == null) return null;
        var n = Math.max(800, Math.min(5000, Number(String(v).replace(",", ".")) || 0));
        var g = 500;
        return GoDialog.choose("Welches Defizit pro Tag ist Dein Ziel?", GOALS.map(function (x) { return { label: x[1], value: String(x[0]) }; }), { sub: "Defizit = weniger essen als verbrauchen. 500 kcal am Tag sind etwa ein halbes Kilo pro Woche." }).then(function (gv) {
          if (gv == null) return null;
          g = Number(gv) || 0;
          return GoDialog.choose("Wann gehst Du meist schlafen?", bedtimes.map(function (t) { return { label: t + " Uhr", value: t }; }), { sub: "Dann kommt der Abend-Check." });
        }).then(function (bed) {
          if (!bed) return null;
          return Promise.resolve(host.start ? host.start() : null).then(function (ok) {
            if (ok === false) return null;
            if (host.setBmr) host.setBmr(n);
            return saveSettings({ bmr: n, bedtime: bed, goal_deficit: g }).catch(function () {}).then(function () {
              return GoDialog.choose("Los geht's. Mahlzeiten jetzt vorplanen?", [{ label: "Wochenplan öffnen", value: "week" }, { label: "Freunde einladen", value: "inv" }, { label: "Später", value: "" }]);
            }).then(function (next) {
              if (next === "week") openWeek();
              else if (next === "inv") inviteFriends();
              notifyChange();
              return true;
            });
          });
        });
      });
    });
  }

  /* ---------- Plus-Seite ---------- */
  function mountPlus(el, owned) {
    if (!el || !host) return;
    css();
    var box = el.querySelector("[data-gfood-plus]");
    if (!box) { box = document.createElement("div"); box.className = "gfood-plus"; box.setAttribute("data-gfood-plus", "1"); el.appendChild(box); }
    var ch = host.challenge ? host.challenge() : null;
    Promise.all([loadBuddies(), owned ? loadSettings() : Promise.resolve(null)]).then(function (r) {
      var buddies = r[0] || [];
      var incoming = buddies.filter(function (b) { return b.status === "pending" && String(b.member_id) === me(); });
      var html = incoming.map(function (b) {
        var who = String((b.owner && b.owner.name) || "Jemand").split(" ")[0];
        return '<div class="gfood-plus__inv"><b>' + esc(who) + "</b> " + (b.role === "coach" ? "möchte, dass Du die 4 Wochen als Coach begleitest." : "lädt Dich zu 4 Wochen Ernährung ein.") +
          '<div class="gfood__btns"><button type="button" class="gfood__btn" data-gf-answer="0" data-id="' + esc(b.id) + '">Ablehnen</button><button type="button" class="gfood__btn is-dark" data-gf-answer="1" data-id="' + esc(b.id) + '" data-role="' + esc(b.role) + '">' +
          (b.role === "coach" ? "Annehmen" : "Mitmachen") + "</button></div></div>";
      }).join("");
      if (owned && ch) {
        var end = ch.end ? new Date(ch.end + "T12:00:00Z").toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" }) : "";
        html += '<p class="gfood-plus__stand"><b>Tag ' + Math.min(ch.day, ch.days) + " von " + ch.days + "</b>" + (end ? " · bis " + esc(end) : "") + "<br>" + esc(goal() ? "Ziel: Defizit " + fmt(goal()) + " kcal" : "Ziel: Gewicht halten") + " · Abend-Check um " + esc((settings && settings.bedtime) || "22:30") + " Uhr</p>" +
          '<div class="gfood-plus__grid"><button type="button" class="gfood__btn is-dark is-wide" data-gf-today>Heute</button>' +
          '<button type="button" class="gfood__btn" data-gf-week>Wochenplan</button><button type="button" class="gfood__btn" data-gf-goal>Ziel</button>' +
          '<button type="button" class="gfood__btn is-wide" data-gf-bed>Bettgehzeit</button>' +
          '<button type="button" class="gfood__btn" data-gf-inv>Freunde einladen</button><button type="button" class="gfood__btn" data-gf-coach>Coach hinzufügen</button></div>';
        var others = buddies.filter(function (b) { return b.status !== "declined" && !(b.status === "pending" && String(b.member_id) === me()); });
        if (others.length) {
          html += '<p class="gfood__h">Mit Dir dabei</p>' + others.map(function (b) {
            var o = String(b.owner_id) === me() ? b.member : b.owner;
            return '<div class="gfood__peer"><b>' + esc(String((o && o.name) || "?").split(" ")[0]) + "</b><span>" + (b.role === "coach" ? "Coach · " : "") + (b.status === "accepted" ? "dabei" : "eingeladen") + "</span></div>";
          }).join("");
        }
        html += '<p class="gfood__h">Deine Tage</p><div data-gf-days></div>';
      }
      box.innerHTML = html;
      if (owned && ch && ch.start) paintDays(box.querySelector("[data-gf-days]"), ch);
    });
    if (box.dataset.bound === "1") return;
    box.dataset.bound = "1";
    box.addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("[data-gf-today]")) { openDay(todayIso()); return; }
      if (t.closest("[data-gf-week]")) { openWeek(); return; }
      if (t.closest("[data-gf-inv]")) { inviteFriends(); return; }
      if (t.closest("[data-gf-coach]")) { addCoach(); return; }
      var dd = t.closest("[data-gf-day]");
      if (dd) { openDay(dd.getAttribute("data-gf-day")); return; }
      if (t.closest("[data-gf-bed]")) {
        var times = ["21:00", "21:30", "22:00", "22:30", "23:00", "23:30", "00:00"];
        GoDialog.choose("Bettgehzeit", times.map(function (x) { return { label: x + " Uhr", value: x }; }), { sub: "Dann kommt der Abend-Check." }).then(function (bt) {
          if (!bt) return;
          saveSettings({ bedtime: bt }).then(function () { toast("Abend-Check um " + bt); mountPlus(el, owned); notifyChange(); }).catch(fail);
        });
        return;
      }
      if (t.closest("[data-gf-goal]")) {
        GoDialog.choose("Ziel-Defizit pro Tag", GOALS.map(function (x) { return { label: x[1] + (x[0] === goal() ? " ✓" : ""), value: String(x[0]) }; }), { sub: "Defizit = weniger essen als verbrauchen." }).then(function (gv) {
          if (gv == null) return;
          saveSettings({ goal_deficit: Number(gv) || 0 }).then(function () { mountPlus(el, owned); notifyChange(); }).catch(fail);
        });
        return;
      }
      var an = t.closest("[data-gf-answer]");
      if (an) {
        var yes = an.getAttribute("data-gf-answer") === "1";
        var role = an.getAttribute("data-role");
        GoDialog.confirm(yes ? (role === "coach" ? "Als Coach begleiten?" : "Bei 4 Wochen Ernährung mitmachen?") : "Einladung ablehnen?", { ok: yes ? "Ja" : "Ablehnen", cancel: "Abbrechen" }).then(function (ok) {
          if (!ok) return;
          rest("rpc/go_food_answer", { method: "POST", body: { p_id: an.getAttribute("data-id"), p_accept: yes } }).then(function () {
            notifyChange();
            if (yes && role !== "coach" && !(host.challenge && host.challenge() && !host.challenge().over)) onboard();
            else mountPlus(el, owned);
          }).catch(fail);
        });
      }
    });
  }
  function paintDays(box, ch) {
    if (!box) return;
    var to = todayIso() < ch.end ? todayIso() : ch.end;
    rest("go_food_log?account_id=eq." + encodeURIComponent(me()) + "&day=gte." + ch.start + "&day=lte." + to + "&select=day,kind,kcal").then(function (logs) {
      return rest("go_food_days?account_id=eq." + encodeURIComponent(me()) + "&day=gte." + ch.start + "&select=day").then(function (closed) { return [logs || [], closed || []]; });
    }).then(function (r) {
      var sum = {}, cl = {};
      r[0].forEach(function (l) { if (l.kind !== "move") sum[l.day] = (sum[l.day] || 0) + Number(l.kcal || 0); });
      r[1].forEach(function (c) { cl[c.day] = 1; });
      var out = [];
      for (var d = to; d >= ch.start; d = addDays(d, -1)) {
        out.push('<button type="button" class="gfood-plus__day" data-gf-day="' + d + '"><span>' + esc(dayLabel(d)) + "</span><span>" + (sum[d] ? fmt(sum[d]) + " kcal" : "–") + (cl[d] ? " · ✓" : "") + "</span></button>");
        if (out.length > 28) break;
      }
      box.innerHTML = out.join("");
    }).catch(function () { box.innerHTML = '<p class="gfood__note">Dafür muss go-food-challenge.sql in Supabase laufen.</p>'; });
  }

  /* ---------- Karte in Aktuell ---------- */
  function cardInfo(iso) {
    iso = iso || todayIso();
    var c = dayCache[iso];
    var evening = iso === checkDay() && isEvening();
    if (!c) { loadDay(iso).then(function () { notifyChange(); }).catch(function () {}); }
    if (evening && !(c && c.closed)) return { title: "Abend-Check", text: "Trag ein, was heute noch fehlt, und schließ den Tag ab." };
    if (c) return { title: "Ernährung", text: fmt(c.eat) + " kcal gegessen · " + fmt(c.burn) + " kcal verbraucht" + (c.closed ? " · ✓" : "") };
    return { title: "Ernährung", text: "Tippe zum Eintragen." };
  }

  global.GoFood = {
    init: function (h) { host = h; loadSettings().then(notifyChange); },
    cardDue: cardDue,
    onboard: onboard,
    openWeek: openWeek,
    openDay: openDay,
    mountPlus: mountPlus,
    cardInfo: cardInfo,
    inviteFriends: inviteFriends,
    addCoach: addCoach
  };
})(window);
