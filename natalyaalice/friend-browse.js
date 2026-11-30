/* friend-browse.js — Community → Meine Freunde, quadratische Ansicht
 *
 *   GoFriendBrowse.init({ rest, me, toast, color, openProfile, myPlaces, findPlace, sameSpot, norm,
 *                         isFriend, requestState, requestFriend })
 *   GoFriendBrowse.mount(el, people)
 *
 * Waagerecht wischen durch die Freunde (scroll-snap wie die Coach-Auswahl): quadratisches Foto, darunter Name und Details.
 * Auf dem ersten Foto die Winke-Hand. Oben rechts „Suchen“ → „Meine Orte“ → Ort wählen → die Reihe zeigt Nutzer an diesem Ort,
 * die auffindbar sind (places_findable) und noch nicht befreundet, mit „Freund anfragen“ (mit Bestätigung).
 */
(function (global) {
  "use strict";

  var host = null;
  /* zuletzt angesehene Person je Ansicht: Team wird regelmäßig neu gebaut, die Reihe darf nicht auf den ersten springen */
  var lastId = { friends: "", search: "" };
  var CSS =
    ".gfb-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;min-height:36px}" +
    ".gfb-top__label{font:600 14px/1.3 Inter,system-ui,sans-serif;opacity:.7;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".gfb-btn{flex:none;min-height:34px;padding:0 16px;border:1.6px solid currentColor;border-radius:999px;background:transparent;color:inherit;font:600 14px/1 Inter,system-ui,sans-serif;cursor:pointer}" +
    ".gfb-btn.is-dark{background:currentColor}" +
    ".gfb-btn.is-dark span{color:var(--gfb-bg,#F3EEE4)}" +
    ".gfb-track{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;overscroll-behavior-x:contain;touch-action:pan-x pan-y;margin:0 -2px}" +
    ".gfb-track::-webkit-scrollbar{display:none}" +
    ".gfb-page{flex:0 0 100%;scroll-snap-align:center;scroll-snap-stop:always;box-sizing:border-box;padding:0 2px;min-width:0}" +
    ".gfb-art{position:relative;width:100%;aspect-ratio:1/1;overflow:hidden;background:rgba(127,127,127,.15);cursor:pointer}" +
    ".gfb-art img{display:block;width:100%;height:100%;object-fit:cover}" +
    ".gfb-art__ph{position:absolute;inset:0;display:grid;place-items:center;font:600 96px/1 'Playfair Display',Georgia,serif;opacity:.3}" +
    ".gfb-stage{position:relative}" +
    ".gfb-hand{position:absolute;z-index:2;left:86.7%;top:0;width:46px;height:46px;margin-left:-23px;padding:0;border:0;background:none;cursor:pointer;filter:drop-shadow(0 1px 3px rgba(0,0,0,.35));transition:opacity .25s ease}" +
    ".gfb-hand svg{width:100%;height:100%;display:block}" +
    ".gfb-hand.is-gone{opacity:0;pointer-events:none}" +
    ".gfb-hand.is-wave svg{animation:gfbwave 1.5s ease-in-out;transform-origin:60% 85%}" +
    "@keyframes gfbwave{0%,100%{transform:rotate(0)}10%,50%,90%{transform:rotate(-14deg)}30%,70%{transform:rotate(14deg)}}" +
    ".gfb-name{display:flex;align-items:baseline;gap:10px;margin:16px 0 0;flex-wrap:wrap}" +
    ".gfb-name h3{margin:0;font:600 24px/1.2 'Playfair Display',Georgia,serif}" +
    ".gfb-nick{font:500 14px/1 Inter,system-ui,sans-serif;opacity:.6}" +
    ".gfb-det{margin:10px 0 4px}" +
    ".gfb-h{margin:12px 0 4px;font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;opacity:.6}" +
    ".gfb-p{margin:0;font-size:16px;line-height:1.45;white-space:pre-wrap}" +
    ".gfb-ask{display:block;width:100%;margin:16px 0 0;min-height:46px}" +
    ".gfb-empty{margin:24px 0;font:500 15px/1.45 Inter,system-ui,sans-serif;opacity:.75;text-align:center}" +
    ".gfb-links{display:flex;gap:18px;margin:14px 0 0;font:600 15px/1.3 Inter,system-ui,sans-serif}" +
    ".gfb-links a{color:inherit;text-decoration:underline;text-underline-offset:3px}" +
    ".gfb-rate{margin:2px 0 0}";

  var HAND_SVG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.4 11.6V5.3a1.35 1.35 0 0 1 2.7 0v5.2h.5V3.6a1.35 1.35 0 0 1 2.7 0v6.9h.5V4.5a1.35 1.35 0 0 1 2.7 0v7.1h.5V7.3a1.35 1.35 0 0 1 2.7 0v7.6c0 4.4-3 7.6-7.2 7.6-2.6 0-4.6-1.2-6-3.3l-3.1-4.7a1.4 1.4 0 0 1 2.2-1.7l1.9 2.2z"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function ensureCss() {
    if (document.getElementById("gfb-css")) return;
    var st = document.createElement("style");
    st.id = "gfb-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function isDark(hex) {
    var m = String(hex || "").match(/^#?([0-9a-f]{6})$/i);
    if (!m) return false;
    var n = parseInt(m[1], 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 < 0.4;
  }
  function aboutOf(c) {
    var a = c && c.about_me;
    if (typeof a === "string") { try { a = JSON.parse(a); } catch (e) { return String(c.about_me || "").trim(); } }
    return String((a && a.text) || "").trim();
  }
  function placeNames(raw) {
    if (typeof raw === "string") { try { raw = JSON.parse(raw); } catch (e) { raw = []; } }
    return (Array.isArray(raw) ? raw : []).map(function (x) { return x && typeof x === "object" ? x.name : x; })
      .map(function (x) { return String(x || "").trim(); }).filter(Boolean);
  }
  function first(n) { return String(n || "").trim().split(" ")[0] || ""; }
  var FIELDS = "id,name,nickname,photo_url,about_me,training_goal,workout_places,is_trainer,coach_self_at,coach_verified_at";
  function aboutObj(c) {
    var a = c && c.about_me;
    if (typeof a === "string") { try { a = JSON.parse(a); } catch (e) { a = null; } }
    return a && typeof a === "object" ? a : {};
  }
  function isCoach(p) { return !!(p && (p.is_trainer || p.coach_self_at || p.coach_verified_at)); }

  function pageHtml(p, i, mode) {
    var name = String(p.name || p.nickname || "?");
    var about = aboutOf(p);
    var places = placeNames(p.workout_places);
    var goal = String(p.training_goal || "").trim();
    var ab = aboutObj(p);
    var links = [["instagram", "Instagram"], ["linkedin", "LinkedIn"]].map(function (k) {
      var url = ab[k[0]] && host.socialUrl ? host.socialUrl(k[0], ab[k[0]]) : "";
      return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + k[1] + "</a>" : "";
    }).filter(Boolean).join("");
    var btn = "";
    if (mode === "search") {
      var st = host.requestState ? host.requestState(p) : "";
      btn = '<button type="button" class="gfb-btn gfb-ask' + (st ? "" : " is-dark") + '" data-gfb-ask="' + esc(p.id) + '"' + (st ? " disabled" : "") + "><span>" +
        (st === "sent" ? "Anfrage gesendet" : st === "friend" ? "Schon befreundet" : "Freund anfragen") + "</span></button>";
    }
    return '<div class="gfb-page" data-gfb-id="' + esc(p.id) + '">' +
      '<div class="gfb-art" data-gfb-open="' + esc(p.id) + '">' +
      (p.photo_url ? '<img src="' + esc(p.photo_url) + '" alt="" loading="lazy" />' : '<span class="gfb-art__ph">' + esc(name.slice(0, 1)) + "</span>") +
      "</div>" +
      '<div class="gfb-name"><h3>' + esc(mode === "search" ? first(name) : name) + "</h3>" + (p.nickname ? '<span class="gfb-nick">@' + esc(p.nickname) + "</span>" : "") + "</div>" +
      (isCoach(p) ? '<p class="gfb-h">Coach</p><button type="button" class="profile-rating gfb-rate" data-gfb-rate="' + esc(p.id) + '"></button>' : "") +
      btn +
      '<div class="gfb-det">' +
      (goal ? '<p class="gfb-h">Ziel</p><p class="gfb-p">' + esc(goal) + "</p>" : "") +
      (about ? '<p class="gfb-h">Über mich</p><p class="gfb-p">' + esc(about) + "</p>" : "") +
      (places.length ? '<p class="gfb-h">Orte</p><p class="gfb-p">' + esc(places.join(" · ")) + "</p>" : "") +
      (links ? '<div class="gfb-links">' + links + "</div>" : "") +
      "</div></div>";
  }

  function mount(el, people) {
    if (!host || !el) return;
    ensureCss();
    var bg = host.color ? host.color("#F3EEE4") : "#F3EEE4";
    var st = { mode: "friends", place: "", list: [] };
    el.textContent = "";
    var top = document.createElement("div");
    top.className = "gfb-top";
    var label = document.createElement("span");
    label.className = "gfb-top__label";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gfb-btn";
    top.appendChild(label);
    top.appendChild(btn);
    var track = document.createElement("div");
    track.className = "gfb-track";
    track.style.setProperty("--gfb-bg", bg);
    /* Hand liegt über der Reihe (oben rechts auf dem Foto, das gerade zu sehen ist): wackelt bei jedem Öffnen der Ansicht */
    var stage = document.createElement("div");
    stage.className = "gfb-stage";
    var hand = document.createElement("button");
    hand.type = "button";
    hand.className = "gfb-hand is-gone";
    hand.setAttribute("data-gfb-hand", "1");
    hand.setAttribute("aria-label", "Wischen");
    hand.innerHTML = HAND_SVG;
    stage.appendChild(track);
    stage.appendChild(hand);
    el.appendChild(top);
    el.appendChild(stage);
    var waveBase = 0;

    function paint(list, mode, emptyText) {
      st.mode = mode;
      st.list = list;
      label.textContent = mode === "search" ? "Auffindbar: " + st.place : list.length ? list.length + (list.length === 1 ? " Freund" : " Freunde") : "";
      btn.textContent = mode === "search" ? "Meine Freunde" : "Suchen";
      if (!list.length) {
        track.innerHTML = '<p class="gfb-empty">' + esc(emptyText) + "</p>";
        return;
      }
      track.innerHTML = list.map(function (p, i) { return pageHtml(p, i, mode); }).join("");
      hand.style.color = isDark(bg) ? "#FFFFFF" : bg;
      restore();
      /* Coaches: Sterne mit Schnitt, Tipp → alle Bewertungen */
      [].forEach.call(track.querySelectorAll("[data-gfb-rate]"), function (b) {
        var pc = list.filter(function (x) { return String(x.id) === b.getAttribute("data-gfb-rate"); })[0];
        if (pc && host.coachRating) host.coachRating(b, pc);
      });
      /* nicht bei jedem Nachladen wackeln: nur beim ersten Malen je Ansicht (Freunde/Suche); Öffnen der Seite übernimmt der Observer */
      if (st.wavedMode !== mode) { st.wavedMode = mode; wave(); }
    }

    function restore() {
      var want = lastId[st.mode] || "";
      var idx = 0;
      st.list.forEach(function (p, i) { if (String(p.id) === want) idx = i; });
      var go = function () { track.scrollLeft = idx * (track.clientWidth || 0); };
      go();
      requestAnimationFrame(go);
    }
    function wave() {
      if (st.list.length < 2 || !track.clientWidth) { hand.classList.add("is-gone"); return; }
      hand.style.top = Math.round(track.clientWidth * 0.09) + "px";
      waveBase = track.scrollLeft;
      hand.classList.remove("is-gone", "is-wave");
      void hand.offsetWidth;
      hand.classList.add("is-wave");
      setTimeout(function () { hand.classList.remove("is-wave"); }, 1600);
    }

    /* Freunde: Details nachladen (teamPeople hat nicht alle Felder) */
    function showFriends() {
      var base = (people || []).slice();
      paint(base, "friends", "Noch keine Freunde. Über „Suchen“ findest Du Leute an Deinen Orten.");
      var ids = base.map(function (p) { return String(p.id); }).filter(function (x) { return /^[0-9a-f-]{36}$/i.test(x); });
      if (!ids.length) return;
      host.rest("go_accounts?id=in.(" + ids.join(",") + ")&select=" + FIELDS).then(function (rows) {
        if (st.mode !== "friends") return;
        var by = {};
        (rows || []).forEach(function (r) { by[String(r.id)] = r; });
        paint(base.map(function (p) { return Object.assign({}, p, by[String(p.id)] || {}); }), "friends", "");
      }).catch(function () {});
    }

    function search() {
      GoDialog.choose("Suchen", [{ label: "Meine Orte", value: "orte" }]).then(function (v) {
        if (v !== "orte") return;
        var mine = host.myPlaces ? host.myPlaces() : [];
        if (!mine.length) {
          GoDialog.alert("Du hast noch keine Orte.", { body: "Trag sie unter Profil → Orte ein. Dann findest Du hier Leute, die dort trainieren." });
          return;
        }
        GoDialog.choose("Meine Orte", mine.map(function (n) { return { label: n, value: n }; })).then(function (name) {
          if (name) searchPlace(name);
        });
      });
    }
    function searchPlace(name) {
      st.place = name;
      label.textContent = "Suche …";
      Promise.resolve(host.findPlace ? host.findPlace(name) : { name: name }).then(function (place) {
        return Promise.all([
          host.sameSpot(place || { name: name }),
          host.rest("go_accounts?places_findable=is.true&findable_consent_at=not.is.null&deleted_at=is.null&select=" + FIELDS + "&limit=1000")
        ]);
      }).then(function (r) {
        var keys = r[0] || {};
        var me = String(host.me() || "");
        var list = (r[1] || []).filter(function (a) {
          if (!a || String(a.id) === me) return false;
          if (host.isFriend && host.isFriend(a.id)) return false;
          return placeNames(a.workout_places).some(function (n) { return keys[host.norm(n)]; });
        });
        paint(list, "search", "An " + name + " ist gerade niemand auffindbar, der noch nicht Dein Freund ist.");
      }).catch(function () {
        paint([], "search", "Suche ging gerade nicht. Bitte nochmal versuchen.");
      });
    }

    btn.addEventListener("click", function () {
      if (st.mode === "search") showFriends();
      else search();
    });
    /* Position merken nur bei echtem Wischen: Beim Neuaufbau von Community wird die Reihe umgehängt,
       der Browser setzt scrollLeft auf 0 und meldet das als scroll. Ohne diese Sperre merkte sich die Ansicht
       dann den ersten Freund und sprang nach ein paar Sekunden zurück. */
    var userUntil = 0;
    var touchOn = function () { userUntil = Infinity; };
    var touchOff = function () { userUntil = Date.now() + 1200; };
    track.addEventListener("touchstart", touchOn, { passive: true });
    track.addEventListener("pointerdown", touchOn, { passive: true });
    track.addEventListener("touchend", touchOff, { passive: true });
    track.addEventListener("touchcancel", touchOff, { passive: true });
    track.addEventListener("pointerup", touchOff, { passive: true });
    track.addEventListener("wheel", touchOff, { passive: true });
    track.addEventListener("scroll", function () {
      if (Math.abs(track.scrollLeft - waveBase) > 8) hand.classList.add("is-gone");
      if (Date.now() > userUntil) return;
      var i = Math.round(track.scrollLeft / (track.clientWidth || 1));
      if (st.list[i] && track.clientWidth) lastId[st.mode] = String(st.list[i].id);
    }, { passive: true });
    hand.addEventListener("click", function () {
      GoDialog.alert(st.mode === "search" ? "Wischen für weitere Leute an diesem Ort." : "Wischen für Deine weiteren Freunde.");
    });
    /* Ansicht wird sichtbar (Community geöffnet, Reiter gewechselt): Hand wackelt 1,5 s */
    if (global.IntersectionObserver) {
      var seen = false;
      new IntersectionObserver(function (es) {
        var vis = es.some(function (x) { return x.isIntersecting; });
        if (vis && !seen) wave();
        seen = vis;
      }, { threshold: 0.5 }).observe(stage);
    }
    track.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-gfb-hand],[data-gfb-ask],[data-gfb-open]");
      if (!t) return;
      if (t.hasAttribute("data-gfb-hand")) {
        GoDialog.alert(st.mode === "search" ? "Wischen für weitere Leute an diesem Ort." : "Wischen für Deine weiteren Freunde.");
        return;
      }
      var id = t.getAttribute("data-gfb-ask") || t.getAttribute("data-gfb-open");
      var p = st.list.filter(function (x) { return String(x.id) === String(id); })[0];
      if (!p) return;
      if (t.hasAttribute("data-gfb-ask")) {
        t.disabled = true;
        /* Bestätigung und Senden im Host (confirmAddFriend + sendFriendRequest) */
        Promise.resolve(host.requestFriend(p)).then(function (sent) {
          if (sent) { t.innerHTML = "<span>Anfrage gesendet</span>"; t.classList.remove("is-dark"); }
          else t.disabled = false;
        }).catch(function () { t.disabled = false; });
        return;
      }
      /* Foto: bei Freunden das Profil; in der Suche nur, wenn das Profil öffentlich lesbar ist (Host entscheidet) */
      if (host.openProfile) host.openProfile(p, st.mode);
    });

    /* nach Wiedereinhängen (Team neu gebaut): zur gemerkten Person */
    el._gfbRestore = restore;
    showFriends();
    return { wave: wave, refresh: showFriends };
  }

  global.GoFriendBrowse = {
    init: function (h) { host = h; ensureCss(); },
    mount: mount
  };
})(window);
