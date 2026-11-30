/*
 * GoBubbles — Themen-Communities (HYROX, Sprinten, …). Schema: go-bubbles.sql
 * Jeder Nutzer ist höchstens in einer Bubble (go_bubble_members.account_id = Primärschlüssel).
 *
 *   GoBubbles.init(host)          host: { rest, me(), isCoach(), toast(msg), openFeed(bubble), onChange() }
 *   GoBubbles.load()              Bubbles + Mitglieder laden → Promise
 *   GoBubbles.mine()              { id, name, color } meiner Bubble oder null (auch aus dem Cache, sofort)
 *   GoBubbles.renderInto(el)      Karten-Liste in Team → Bubbles malen (sofort aus Cache, dann frisch)
 *   GoBubbles.SOAP_SVG            Seifenblasen-Icon (Markierung von Events)
 *   GoBubbles.messages()          freie Texte meiner Bubble (neueste 200) → Promise<rows>
 *   GoBubbles.post(text)          Text in den Chat → Promise
 *   GoBubbles.paintStrip(el, events, personOf)  Aktuell oben: „Alle“ + Orte der Bubble, Tipp = Story (4 s je Event)
 *   GoBubbles.openWiki()          Wiki der Bubble, jedes Mitglied schreibt
 *   GoBubbles.mountComposer()     Eingabe unten im Bubble-Chat
 */
(function (global) {
  "use strict";

  /* Geparkt: Bubble-Oberfläche aus, Code und Daten bleiben. Wieder an: window.GO_BUBBLES_OFF = false vor bubbles.js */
  var OFF = global.GO_BUBBLES_OFF !== false;
  var host = null;
  var bubbles = [];
  var members = [];
  var loaded = false;
  var loading = null;
  var missing = false;
  var CACHE = "gogogo_bubble_mine";
  var PALETTE = ["#FFD84D", "#FF7A59", "#5EC8F2", "#9BD49B", "#C9A7F5", "#F6A6C8", "#7FD6C2", "#FFB35C"];
  var SEARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#1D1630" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>';
  var PLUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#1D1630" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var SOAP_SVG =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">' +
    '<circle cx="10" cy="13" r="7"/><circle cx="18" cy="6" r="3"/><path d="M6.6 10.2a4 4 0 0 1 3-2.4"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function me() { try { return host && host.me ? String(host.me() || "") : ""; } catch (e) { return ""; } }
  function toast(m) { if (host && host.toast) host.toast(m); }
  function dlg() { return global.GoDialog || null; }

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (e) { return null; }
  }
  function writeCache(b) {
    try {
      if (b) localStorage.setItem(CACHE, JSON.stringify({ id: b.id, name: b.name, color: b.color || "", photo_url: b.photo_url || "" }));
      else localStorage.removeItem(CACHE);
    } catch (e) {}
  }

  function myRow() {
    var id = me();
    return members.filter(function (m) { return String(m.account_id) === id; })[0] || null;
  }
  function mine() {
    if (OFF) return null;
    if (!loaded) return readCache();
    var r = myRow();
    if (!r) return null;
    return bubbles.filter(function (b) { return String(b.id) === String(r.bubble_id); })[0] || null;
  }

  var imgKeep = {};
  function load() {
    if (!host || !host.rest) return Promise.resolve();
    if (loading) return loading;
    loading = Promise.all([
      host.rest("go_bubbles?select=id,name,description,photo_url,color,places,created_by,sort&order=sort.asc,created_at.asc"),
      host.rest("go_bubble_members?select=account_id,bubble_id,role")
    ]).then(function (r) {
      bubbles = r[0] || [];
      members = r[1] || [];
      /* Fotos einmal dekodiert im Speicher halten: beim Neuzeichnen kein Aufblitzen */
      bubbles.forEach(function (b) {
        if (!b || !b.photo_url || imgKeep[b.photo_url]) return;
        var im = new Image();
        im.src = b.photo_url;
        imgKeep[b.photo_url] = im;
      });
      loaded = true;
      missing = false;
      writeCache(mine());
    }).catch(function (err) {
      missing = /go_bubbles|go_bubble_members|relation|schema cache/i.test(String((err && err.message) || ""));
      loaded = false;
    }).then(function () { loading = null; });
    return loading;
  }

  function countsFor(id) {
    var m = 0, c = 0;
    members.forEach(function (row) {
      if (String(row.bubble_id) !== String(id)) return;
      if (row.role === "coach") c++; else m++;
    });
    return { members: m, coaches: c };
  }

  function placesOf(b) {
    var p = b && b.places;
    if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) { p = [p]; } }
    return (Array.isArray(p) ? p : []).filter(Boolean).map(function (x) {
      return typeof x === "object" ? x : { name: String(x) };
    }).filter(function (x) { return x.name; });
  }
  function placesText(b) {
    return placesOf(b).map(function (x) { return x.name; }).join(", ");
  }
  function normName(s) {
    return global.GoPlacePicker && GoPlacePicker.norm ? GoPlacePicker.norm(s) : String(s || "").toLowerCase().trim();
  }

  /* ---------- Chat: Texte, Fotos/Videos, Antworten (go-bubble-chat.sql) ---------- */
  function messages() {
    var b = mine();
    if (!b || !host) return Promise.resolve([]);
    var q = "go_bubble_messages?bubble_id=eq." + encodeURIComponent(b.id) + "&order=created_at.desc&limit=200&select=";
    return host.rest(q + "id,author_id,body,created_at,media_url,media_kind,reply_to")
      .catch(function () { return host.rest(q + "id,author_id,body,created_at"); })
      .catch(function () { return []; });
  }
  function post(text, extra) {
    var b = mine();
    extra = extra || {};
    var body = String(text || "").trim();
    if (!b || (!body && !extra.media_url)) return Promise.resolve(false);
    var row = { bubble_id: b.id, author_id: me(), body: body.slice(0, 2000) };
    if (extra.media_url) { row.media_url = extra.media_url; row.media_kind = extra.media_kind || "img"; }
    if (extra.reply_to) row.reply_to = extra.reply_to;
    return host.rest("go_bubble_messages", { method: "POST", prefer: "return=minimal", body: row })
      .then(function () { return true; });
  }

  /* Foto verkleinern: längste Seite 1280 px, JPEG */
  function shrinkImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var src = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1280 / Math.max(img.width, img.height));
        var cv = document.createElement("canvas");
        cv.width = Math.round(img.width * k);
        cv.height = Math.round(img.height * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(src);
        cv.toBlob(function (bl) { if (bl) resolve(bl); else reject(new Error("Foto nicht lesbar")); }, "image/jpeg", 0.8);
      };
      img.onerror = function () { URL.revokeObjectURL(src); reject(new Error("Foto nicht lesbar")); };
      img.src = src;
    });
  }
  /* Video verkleinern (höchstens 720 px), wo der Browser es kann (captureStream + MediaRecorder, z. B. Android/Chrome).
     Safari auf dem iPhone kann das nicht: dann Original bis 50 MB. */
  var VIDEO_MAX = 50 * 1024 * 1024;
  function shrinkVideo(file) {
    return new Promise(function (resolve, reject) {
      var v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      var src = URL.createObjectURL(file);
      v.src = src;
      v.onerror = function () { URL.revokeObjectURL(src); reject(new Error("Video nicht lesbar")); };
      v.onloadedmetadata = function () {
        if (v.duration > 180) { URL.revokeObjectURL(src); reject(new Error("Video höchstens 3 Minuten")); return; }
        var k = Math.min(1, 720 / Math.max(v.videoWidth || 720, v.videoHeight || 720));
        var canRecode = typeof v.captureStream === "function" && global.MediaRecorder;
        if (!canRecode || (k >= 1 && file.size < 8 * 1024 * 1024)) {
          URL.revokeObjectURL(src);
          if (file.size > VIDEO_MAX) reject(new Error("Video zu groß (max. 50 MB). Kürzer aufnehmen."));
          else resolve(file);
          return;
        }
        var cv = document.createElement("canvas");
        cv.width = Math.round(v.videoWidth * k / 2) * 2;
        cv.height = Math.round(v.videoHeight * k / 2) * 2;
        var ctx = cv.getContext("2d");
        var out = cv.captureStream(30);
        try { v.captureStream().getAudioTracks().forEach(function (t) { out.addTrack(t); }); } catch (eA) {}
        var type = MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
        var rec = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 1500000 });
        var parts = [];
        rec.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
        rec.onstop = function () {
          URL.revokeObjectURL(src);
          var blob = new Blob(parts, { type: type });
          resolve(blob.size && blob.size < file.size ? blob : (file.size > VIDEO_MAX ? null : file));
        };
        var raf = 0;
        function draw() { ctx.drawImage(v, 0, 0, cv.width, cv.height); if (!v.ended) raf = requestAnimationFrame(draw); }
        v.onended = function () { cancelAnimationFrame(raf); try { rec.stop(); } catch (eS) {} };
        v.muted = false;
        v.volume = 0;
        rec.start(1000);
        v.play().then(draw).catch(function () { try { rec.stop(); } catch (eS2) {} });
      };
    }).then(function (b) {
      if (!b) throw new Error("Video zu groß (max. 50 MB). Kürzer aufnehmen.");
      return b;
    });
  }
  function uploadChat(blob, ext) {
    var st = host && host.storage;
    if (!st) return Promise.reject(new Error("Upload nicht verfügbar"));
    var path = (me() || "x") + "/" + Date.now() + "." + ext;
    return fetch(st.url + "/storage/v1/object/go-chat/" + path, {
      method: "POST",
      headers: { apikey: st.key, Authorization: "Bearer " + st.key, "Content-Type": blob.type || (ext === "jpg" ? "image/jpeg" : "video/mp4"), "x-upsert": "true" },
      body: blob
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(/Bucket not found/i.test(t) ? "Speicher fehlt: go-bubble-chat.sql ausführen" : /size|too large|exceeded/i.test(t) ? "Datei zu groß" : "Upload fehlgeschlagen"); });
      return st.url + "/storage/v1/object/public/go-chat/" + path;
    });
  }

  var draft = { media: null, reply: null };
  function setReply(msg) {
    draft.reply = msg || null;
    paintDraft();
    var f = document.getElementById("gbub-compose");
    var inp = f && f.querySelector(".gbub-compose__inp");
    if (inp && msg) inp.focus();
  }
  function paintDraft() {
    var f = document.getElementById("gbub-compose");
    if (!f) return;
    var q = f.querySelector(".gbub-compose__reply");
    if (draft.reply) {
      q.hidden = false;
      q.querySelector("span").textContent = (draft.reply.who ? draft.reply.who + ": " : "") + (draft.reply.body || (draft.reply.media_url ? (draft.reply.media_kind === "video" ? "Video" : "Foto") : ""));
    } else q.hidden = true;
    var pv = f.querySelector(".gbub-compose__prev");
    pv.textContent = "";
    if (draft.media) {
      pv.hidden = false;
      var el = document.createElement(draft.media.kind === "video" ? "video" : "img");
      el.src = draft.media.preview;
      if (draft.media.kind === "video") { el.muted = true; el.playsInline = true; }
      pv.appendChild(el);
      var x = document.createElement("button");
      x.type = "button";
      x.setAttribute("aria-label", "Entfernen");
      x.textContent = "×";
      x.addEventListener("click", function () { draft.media = null; paintDraft(); });
      pv.appendChild(x);
    } else pv.hidden = true;
  }
  function mountComposer() {
    ensureCss();
    if (document.getElementById("gbub-compose")) return;
    var f = document.createElement("form");
    f.id = "gbub-compose";
    f.className = "gbub-compose";
    f.innerHTML =
      '<div class="gbub-compose__reply" hidden><span></span><button type="button" data-gbub-noreply aria-label="Antwort abbrechen">×</button></div>' +
      '<div class="gbub-compose__mention" hidden></div>' +
      '<div class="gbub-compose__row">' +
      '<span class="gbub-compose__prev" hidden></span>' +
      '<span class="gbub-compose__field"><span class="gbub-compose__mirror" aria-hidden="true"></span>' +
      '<textarea class="gbub-compose__inp" rows="1" maxlength="2000" placeholder="Nachricht an die Bubble" enterkeyhint="send" autocomplete="off"></textarea></span>' +
      '<label class="gbub-compose__att" aria-label="Foto oder Video anhängen"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/></svg>' +
      '<input type="file" accept="image/*,video/*" hidden /></label>' +
      '<button type="submit" aria-label="Senden"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l16-8-6 16-2.5-6.5L4 12z"/></svg></button>' +
      "</div>";
    var inp = f.querySelector(".gbub-compose__inp");
    /* Zweizeilig, sobald der Text nicht mehr in eine Zeile passt; darüber scrollt das Feld */
    function fit() {
      inp.style.height = "auto";
      var cs = getComputedStyle(inp);
      var line = parseFloat(cs.lineHeight) || 22;
      var max = line * 2 + 1;
      inp.style.height = Math.min(inp.scrollHeight, max) + "px";
      inp.style.overflowY = inp.scrollHeight > max ? "auto" : "hidden";
      if (f.__paintMirror) f.__paintMirror();
    }
    /* Senden-Taste der Tastatur: iOS und Android liefern einen Zeilenumbruch (Android-IMEs oft ohne keydown „Enter“) */
    inp.addEventListener("input", function (e) {
      var t = e && e.inputType;
      if (t === "insertLineBreak" || t === "insertParagraph" || (!t && /\n/.test(inp.value))) {
        inp.value = inp.value.replace(/\r?\n/g, "");
        fit();
        if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { cancelable: true }));
        return;
      }
      if (/\n/.test(inp.value)) inp.value = inp.value.replace(/\r?\n/g, " ");
      fit();
    });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { cancelable: true }));
      }
    });
    f.__fit = fit;
    /* @Name fett: Spiegel hinter dem (transparenten) Text, gleiche Schrift und Umbrüche */
    var mirror = f.querySelector(".gbub-compose__mirror");
    function escM(x) { return String(x).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
    function paintMirror() {
      mirror.innerHTML = escM(inp.value).replace(/(^|\s)(@[^\s@.,!?;:]+)/g, "$1<b>$2</b>") + "\u200b";
      /* Spiegel genau über dem Textfeld (Lage je nach Zeilenzahl) */
      mirror.style.top = inp.offsetTop + "px";
      mirror.style.left = inp.offsetLeft + "px";
      mirror.style.width = inp.clientWidth + "px";
      mirror.style.height = inp.clientHeight + "px";
      mirror.scrollTop = inp.scrollTop;
    }
    inp.addEventListener("scroll", function () { mirror.scrollTop = inp.scrollTop; });
    f.__paintMirror = paintMirror;
    /* @ tippen: Vorschläge aus der aktuellen Ansicht (Vorname, Nickname) */
    var mBox = f.querySelector(".gbub-compose__mention");
    var mList = null, mAt = -1;
    function firstName(p) { return String(p.name || "").trim().split(" ")[0]; }
    function normM(v) { return String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
    function hideMention() { mBox.hidden = true; mBox.innerHTML = ""; mAt = -1; }
    function checkMention() {
      if (!host || !host.mentionCandidates) return hideMention();
      var pos = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
      var before = inp.value.slice(0, pos);
      var m = before.match(/(^|\s)@([^\s@]*)$/);
      if (!m) return hideMention();
      mAt = pos - m[2].length - 1;
      var q = normM(m[2]);
      var job = mList ? Promise.resolve(mList) : Promise.resolve(host.mentionCandidates()).then(function (l) { mList = l || []; return mList; });
      job.then(function (list) {
        var hits = list.filter(function (p) { return !q || normM(firstName(p)).indexOf(q) === 0 || normM(p.nickname).indexOf(q) === 0; }).slice(0, 30);
        if (!hits.length || mAt < 0) return hideMention();
        mBox.innerHTML = hits.map(function (p) {
          return '<button type="button" data-gbub-mention="' + escM(p.id) + '">' + (p.photo_url ? '<img src="' + escM(p.photo_url) + '" alt="" />' : "<i>" + escM(firstName(p).slice(0, 1)) + "</i>") +
            "<b>" + escM(firstName(p) || p.nickname || "?") + "</b>" + (p.nickname ? "<small>@" + escM(String(p.nickname).replace(/^@/, "")) + "</small>" : "") + "</button>";
        }).join("");
        mBox.hidden = false;
      });
    }
    mBox.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    mBox.addEventListener("click", function (e) {
      var b = e.target.closest("[data-gbub-mention]");
      if (!b || !mList || mAt < 0) return;
      var p = mList.filter(function (x) { return String(x.id) === b.getAttribute("data-gbub-mention"); })[0];
      if (!p) return;
      var fn = firstName(p);
      /* doppelter Vorname in der Ansicht: Nickname nehmen, damit die Nachricht eindeutig ankommt */
      var dup = mList.filter(function (x) { return normM(firstName(x)) === normM(fn); }).length > 1;
      var word = (dup && p.nickname ? String(p.nickname).replace(/^@/, "") : fn || String(p.nickname || "")).replace(/\s+/g, "");
      var pos = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
      inp.value = inp.value.slice(0, mAt) + "@" + word + " " + inp.value.slice(pos);
      var c = mAt + word.length + 2;
      inp.setSelectionRange(c, c);
      hideMention();
      fit();
      paintMirror();
      inp.focus();
    });
    inp.addEventListener("input", function () { paintMirror(); checkMention(); });
    inp.addEventListener("click", checkMention);
    inp.addEventListener("focus", function () { mList = null; });
    inp.addEventListener("blur", function () { setTimeout(hideMention, 150); });
    /* beim Schreiben die Pill unten ausblenden */
    inp.addEventListener("focus", function () { document.body.classList.add("gbub-typing"); });
    inp.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== inp) document.body.classList.remove("gbub-typing"); }, 150); });
    f.querySelector("[data-gbub-noreply]").addEventListener("click", function () { setReply(null); });
    f.querySelector("input[type=file]").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      var kind = /^video\//.test(file.type) ? "video" : "img";
      draft.media = { kind: kind, file: file, preview: URL.createObjectURL(file) };
      paintDraft();
      inp.focus();
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var t = String(inp.value || "").trim();
      if (!t && !draft.media) return;
      var btn = f.querySelector("button[type=submit]");
      btn.disabled = true;
      f.classList.add("is-busy");
      var media = draft.media;
      var up = media
        ? (media.kind === "video"
            ? shrinkVideo(media.file).then(function (bl) { return uploadChat(bl, /webm/.test(bl.type) ? "webm" : /quicktime/.test(bl.type) ? "mov" : "mp4"); })
            : shrinkImage(media.file).then(function (bl) { return uploadChat(bl, "jpg"); }))
        : Promise.resolve("");
      /* Sprechblase in Aktuell: Host kann ein anderes Ziel setzen (Kreis statt Bubble) */
      var tgt = host && host.composeTarget ? host.composeTarget() : null;
      up.then(function (url) {
        var ex = { media_url: url || "", media_kind: media ? media.kind : "", reply_to: draft.reply ? draft.reply.id : "" };
        return tgt && tgt.send ? tgt.send(t, ex) : post(t, ex);
      }).then(function (ok) {
        /* false: abgebrochen (z. B. @Name nicht gefunden) → Text bleibt stehen */
        if (ok === false) return;
        inp.value = "";
        fit();
        paintMirror();
        hideMention();
        draft.media = null;
        draft.reply = null;
        paintDraft();
        if (host.onMessage) host.onMessage();
      }).catch(function (err) {
        var m = String((err && err.message) || "");
        if (tgt && tgt.send) { toast(/go_aktuell_posts|relation|schema cache/i.test(m) ? "Nachrichten fehlen noch: go-aktuell-posts.sql ausführen" : "Senden ging gerade nicht"); return; }
        toast(missing ? "Bubbles fehlen noch: go-bubbles.sql ausführen" : m && !/HTTP|fetch/i.test(m) ? m : "Senden ging gerade nicht");
      }).then(function () { btn.disabled = false; f.classList.remove("is-busy"); });
    });
    document.body.appendChild(f);
  }

  /* Melden: landet im Admin unter Nachrichten (go_reports) */
  function report(msg) {
    return host.rest("go_reports", {
      method: "POST", prefer: "return=minimal",
      body: { kind: "bubble_message", target_id: msg.id, author_id: msg.author_id, reporter_id: me(), body: msg.body || "", media_url: msg.media_url || null }
    });
  }

  /* ---------- Wiki ---------- */
  function openWiki() {
    var b = mine();
    if (!b) return;
    ensureCss();
    var wrap = document.createElement("div");
    wrap.className = "gbub-sheet";
    wrap.innerHTML = '<form class="gbub-sheet__card gbub-wiki"><h2>Wiki · ' + esc(b.name) + "</h2>" +
      '<textarea rows="12" placeholder="Was alle in der Bubble wissen sollten: Treffpunkte, Zeiten, Tipps, Ausrüstung …"></textarea>' +
      '<p class="gbub-wiki__meta"></p>' +
      '<div class="gbub-sheet__btns"><button type="button" data-gbub-cancel>Schließen</button><button type="submit" class="is-dark">Speichern</button></div></form>';
    document.body.appendChild(wrap);
    var ta = wrap.querySelector("textarea");
    var meta = wrap.querySelector(".gbub-wiki__meta");
    ta.disabled = true;
    host.rest("go_bubble_wiki?bubble_id=eq." + encodeURIComponent(b.id) + "&select=body,updated_at,updated_by")
      .then(function (rows) {
        var r = rows && rows[0];
        ta.value = r ? r.body || "" : "";
        if (r && r.updated_at) meta.textContent = "Zuletzt geändert " + new Date(r.updated_at).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
      }).catch(function () {}).then(function () { ta.disabled = false; });
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || (e.target.closest && e.target.closest("[data-gbub-cancel]"))) wrap.remove();
    });
    wrap.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      host.rest("go_bubble_wiki?on_conflict=bubble_id", {
        method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
        body: { bubble_id: b.id, body: ta.value, updated_by: me(), updated_at: new Date().toISOString() }
      }).then(function () {
        wrap.remove();
        if (dlg()) dlg().alert("Wiki gespeichert"); else toast("Wiki gespeichert");
      }).catch(function () { toast("Speichern ging gerade nicht"); });
    });
  }

  /* ---------- Aktuell oben: Orte + Story ---------- */
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
  function paintStrip(el, events, personOf, opts) {
    opts = opts || {};
    var b = mine();
    if (!el || !b) return;
    ensureCss();
    /* Story nur aus Events mit Bubble-Markierung UND Ort; deren Orte tragen sich selbst in die Leiste ein */
    /* nur Events ab heute: Vergangenes (gestern und davor) gehört nicht mehr in die Orte-Stories */
    var todayKey = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
    var list = (events || []).filter(function (ev) {
      if (!ev || !String(ev.location || "").trim()) return false;
      var d = new Date(ev.starts_at);
      return isNaN(d.getTime()) || d.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) >= todayKey;
    })
      .sort(function (x, y) { return String(x.starts_at).localeCompare(String(y.starts_at)); });
    var places = placesOf(b).slice();
    list.forEach(function (ev) {
      var nm = String(ev.location).trim();
      if (!places.some(function (p) { return normName(p.name) === normName(nm); })) places.push({ name: nm });
    });
    var q = String(opts.query || "");
    /* Suche (Lupe) · Alle · Plus (Events hinzufügen) · Orte */
    el.innerHTML = '<button type="button" class="gbub-strip__item" data-gbub-search style="--gbub:' + esc(b.color || "#E9E1D2") + '">' +
      '<span class="gbub-strip__ring' + (q ? " has" : "") + '">' + SEARCH_SVG + "</span><span>" + esc(q || "Suchen") + "</span></button>" +
      '<button type="button" class="gbub-strip__item" data-gbub-story="*" style="--gbub:' + esc(b.color || "#E9E1D2") + '">' +
      '<span class="gbub-strip__ring' + (list.length ? " has" : "") + '">' + SOAP_SVG + "</span><span>Alle</span></button>" +
      '<button type="button" class="gbub-strip__item" data-gbub-plus>' +
      '<span class="gbub-strip__ring is-empty">' + PLUS_SVG + "</span><span>Event</span></button>" +
      places.map(function (p, i) {
        var n = list.filter(function (ev) { return normName(ev.location) === normName(p.name); }).length;
        return '<button type="button" class="gbub-strip__item" data-gbub-story="' + i + '" style="--gbub:' + esc(b.color || "#E9E1D2") + '">' +
          '<span class="gbub-strip__ring' + (n ? " has" : "") + '">' + PIN_SVG + "</span><span>" + esc(p.name) + "</span></button>";
      }).join("");
    el._gbubData = { list: list, places: places, personOf: personOf, color: b.color, opts: opts };
    if (!el._gbubBound) {
      el._gbubBound = true;
      el.addEventListener("click", function (e) {
        var d0 = el._gbubData || {};
        var o = d0.opts || {};
        if (e.target.closest && e.target.closest("[data-gbub-search]")) {
          var ask = global.GoDialog && GoDialog.prompt
            ? GoDialog.prompt("In der Bubble suchen", o.query || "", { ok: "Suchen", cancel: "Abbrechen" })
            : Promise.resolve(global.prompt("In der Bubble suchen", o.query || ""));
          ask.then(function (v) { if (v != null && o.onSearch) o.onSearch(v); });
          return;
        }
        if (e.target.closest && e.target.closest("[data-gbub-plus]")) { if (o.onAdd) o.onAdd(); return; }
        var it = e.target.closest && e.target.closest("[data-gbub-story]");
        if (!it) return;
        var d = el._gbubData || {};
        /* Alle bei aktiver Suche: Suche aufheben */
        if (it.getAttribute("data-gbub-story") === "*" && o.query && o.onSearch) { o.onSearch(""); return; }
        var k = it.getAttribute("data-gbub-story");
        var evs = d.list || [];
        var title = "Alle Events";
        if (k !== "*") {
          var p = d.places[Number(k)];
          if (!p) return;
          title = p.name;
          evs = evs.filter(function (ev) { return normName(ev.location) === normName(p.name); });
          if (!evs.length) {
            if (p.lat != null && p.lng != null) {
              global.open("https://www.openstreetmap.org/?mlat=" + p.lat + "&mlon=" + p.lng + "#map=17/" + p.lat + "/" + p.lng, "_blank", "noopener");
            } else toast("Noch keine Events an " + p.name);
            return;
          }
        }
        if (!evs.length) { toast("Noch keine Bubble-Events mit Ort"); return; }
        openStory(evs, title, d.personOf, d.color);
      });
    }
  }

  /* Story: Events nacheinander (GoStory: 5 s je Event, Zeitstrahl unten, Halten = anhalten).
     onItem(ev): Tipp auf den Titel öffnet das Event. Ohne go-story.js: alte Ansicht mit 4 s. */
  function evWhen(ev) {
    var d = new Date(ev.starts_at);
    return d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" }) +
      (/T12:00:00/.test(String(ev.starts_at)) ? "" : " · " + d.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }));
  }
  function evCover(ev) {
    if (ev.photo_url) return ev.photo_url;
    try { return global.GoCovers && GoCovers.url ? GoCovers.url(ev.course_id, ev.category || "kraft", ev.enrollment_id, ev.circle_id) || "" : ""; } catch (e) { return ""; }
  }
  function openStory(evs, title, personOf, color, onItem) {
    if (global.GoStory && GoStory.open) {
      return GoStory.open((evs || []).map(function (ev) {
        var p = personOf ? personOf(ev.user_id) : null;
        return {
          id: ev.id,
          ev: ev,
          bg: evCover(ev),
          who: (p && p.name) || "",
          title: String(ev.title || "Training").replace(/^[^A-Za-zÄÖÜäöü0-9]+\s*/, ""),
          sub: evWhen(ev) + (ev.location ? " · " + ev.location : ""),
          done: ev.status === "erledigt"
        };
      }), { title: title, color: color, onItem: onItem ? function (it) { onItem(it.ev); } : null });
    }
    ensureCss();
    var i = 0, timer = null;
    var wrap = document.createElement("div");
    wrap.className = "gbub-story";
    document.body.appendChild(wrap);
    function close() { clearTimeout(timer); wrap.remove(); }
    function show() {
      clearTimeout(timer);
      if (i >= evs.length) { close(); return; }
      if (i < 0) i = 0;
      var ev = evs[i];
      var p = personOf ? personOf(ev.user_id) : { name: "" };
      var d = new Date(ev.starts_at);
      var when = d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "numeric" }) +
        (/T12:00:00/.test(String(ev.starts_at)) ? "" : " · " + d.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }));
      wrap.style.setProperty("--gbub", color || "#2A2118");
      wrap.innerHTML =
        '<div class="gbub-story__sb" aria-hidden="true"></div>' +
        (ev.photo_url ? '<img class="gbub-story__bg" src="' + esc(ev.photo_url) + '" alt="" />' : "") +
        '<div class="gbub-story__bars">' + evs.map(function (_, k) {
          return '<span class="' + (k < i ? "is-done" : k === i ? "is-now" : "") + '"><i></i></span>';
        }).join("") + "</div>" +
        '<div class="gbub-story__top"><span>' + esc(title) + '</span><button type="button" data-gbub-close aria-label="Schließen">×</button></div>' +
        '<div class="gbub-story__txt"><p class="gbub-story__who">' + esc(p && p.name || "") + "</p>" +
        "<h3>" + esc(String(ev.title || "Training").replace(/^[^A-Za-zÄÖÜäöü0-9]+\s*/, "")) + "</h3>" +
        "<p>" + esc(when) + (ev.location ? " · " + esc(ev.location) : "") + "</p>" +
        (ev.status === "erledigt" ? '<p class="gbub-story__done">Erledigt ✓</p>' : "") + "</div>";
      timer = setTimeout(function () { i++; show(); }, 4000);
    }
    wrap.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest("[data-gbub-close]")) { close(); return; }
      i += e.clientX < window.innerWidth / 3 ? -1 : 1;
      show();
    });
    show();
  }

  /* ---------- Beitreten / Verlassen ---------- */
  function join(b) {
    var cur = mine();
    var role = host.isCoach && host.isCoach() ? "coach" : "member";
    var ask = cur && String(cur.id) !== String(b.id) && dlg()
      ? dlg().confirm(b.name + " beitreten?\nDu verlässt dafür " + cur.name + ". Man ist immer nur in einer Bubble.", { ok: "Beitreten" })
      : dlg() ? dlg().confirm(b.name + " beitreten?", { ok: "Beitreten" }) : Promise.resolve(true);
    return ask.then(function (yes) {
      if (!yes) return false;
      return host.rest("go_bubble_members?on_conflict=account_id", {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: { account_id: me(), bubble_id: b.id, role: role, joined_at: new Date().toISOString() }
      }).then(function () {
        members = members.filter(function (m) { return String(m.account_id) !== me(); });
        members.push({ account_id: me(), bubble_id: b.id, role: role });
        writeCache(b);
        if (host.onChange) host.onChange();
        return true;
      });
    }).catch(function () {
      toast(missing ? "Bubbles fehlen noch: go-bubbles.sql ausführen" : "Beitreten ging gerade nicht");
      return false;
    });
  }

  function leave(b) {
    var ask = dlg() ? dlg().confirm(b.name + " verlassen?", { ok: "Verlassen" }) : Promise.resolve(true);
    return ask.then(function (yes) {
      if (!yes) return false;
      return host.rest("go_bubble_members?account_id=eq." + encodeURIComponent(me()), {
        method: "DELETE", prefer: "return=minimal"
      }).then(function () {
        members = members.filter(function (m) { return String(m.account_id) !== me(); });
        writeCache(null);
        if (host.onChange) host.onChange();
        return true;
      });
    }).catch(function () { toast("Verlassen ging gerade nicht"); return false; });
  }

  /* ---------- Bubble anlegen: Name, Foto, Beschreibung, Orte ---------- */
  /* edit: bestehende Bubble (nur Ersteller, RLS go_bubbles_update) → Formular vorbelegt, Speichern statt Anlegen */
  function openCreate(onDone, edit) {
    if (OFF) return;
    ensureCss();
    var file = null;
    var wrap = document.createElement("div");
    wrap.className = "gbub-sheet";
    wrap.setAttribute("role", "dialog");
    wrap.innerHTML =
      '<form class="gbub-sheet__card">' +
      '<h2>' + (edit ? "Bubble bearbeiten" : "Neue Bubble") + '</h2>' +
      '<label class="gbub-photo"><span>Foto</span><input type="file" accept="image/*" hidden /></label>' +
      '<input name="name" maxlength="40" placeholder="Name" required />' +
      '<textarea name="desc" rows="3" maxlength="400" placeholder="Beschreibung"></textarea>' +
      '<div class="gbub-colors" role="radiogroup" aria-label="Farbe">' + PALETTE.map(function (c, k) {
        return '<button type="button" class="gbub-color' + (k === bubbles.length % PALETTE.length ? " is-on" : "") + '" data-gbub-color="' + c + '" style="background:' + c + '" aria-label="Farbe ' + c + '"></button>';
      }).join("") + "</div>" +
      '<div class="gbub-places"><div class="gbub-places__chips"></div>' +
      '<button type="button" class="gbub-places__add" data-gbub-addplace>+ Ort hinzufügen</button>' +
      '<div class="gbub-places__picker" hidden><div class="gbub-places__pp"></div>' +
      '<button type="button" class="gbub-places__ok" data-gbub-placeok>Ort übernehmen</button></div></div>' +
      '<div class="gbub-sheet__btns"><button type="button" data-gbub-cancel>Abbrechen</button>' +
      '<button type="submit" class="is-dark">' + (edit ? "Speichern" : "Anlegen") + '</button></div></form>';
    document.body.appendChild(wrap);
    var form = wrap.querySelector("form");
    var photo = wrap.querySelector(".gbub-photo");
    photo.querySelector("input").addEventListener("change", function (e) {
      file = e.target.files && e.target.files[0];
      if (!file) return;
      photo.style.backgroundImage = "url(" + URL.createObjectURL(file) + ")";
      photo.classList.add("has-img");
    });
    function close() { wrap.remove(); }
    /* Orte aus der gemeinsamen Ortsliste (go_workout_places) mit Punkt auf der Karte */
    var chosen = [];
    var picker = null;
    var pkBox = wrap.querySelector(".gbub-places__picker");
    function paintChips() {
      wrap.querySelector(".gbub-places__chips").innerHTML = chosen.map(function (p, k) {
        return '<span class="gbub-chip">' + esc(p.name) + '<button type="button" data-gbub-rmplace="' + k + '" aria-label="Entfernen">×</button></span>';
      }).join("");
    }
    var color = PALETTE[bubbles.length % PALETTE.length];
    if (edit) {
      form.name.value = edit.name || "";
      form.desc.value = edit.description || "";
      if (edit.photo_url) { photo.style.backgroundImage = "url(\"" + String(edit.photo_url).replace(/"/g, "%22") + "\")"; photo.classList.add("has-img"); }
      if (edit.color) {
        color = edit.color;
        wrap.querySelectorAll("[data-gbub-color]").forEach(function (x) { x.classList.toggle("is-on", x.getAttribute("data-gbub-color") === color); });
      }
      (edit.places || []).forEach(function (pl) { if (pl && pl.name) chosen.push(pl); });
      paintChips();
    }
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || (e.target.closest && e.target.closest("[data-gbub-cancel]"))) { close(); return; }
      var col = e.target.closest && e.target.closest("[data-gbub-color]");
      if (col) {
        color = col.getAttribute("data-gbub-color");
        wrap.querySelectorAll("[data-gbub-color]").forEach(function (x) { x.classList.toggle("is-on", x === col); });
        return;
      }
      if (e.target.closest && e.target.closest("[data-gbub-addplace]")) {
        pkBox.hidden = false;
        if (!picker && global.GoPlacePicker) picker = GoPlacePicker.mount(wrap.querySelector(".gbub-places__pp"), { rest: host.rest, accountId: me(), noFav: true });
        return;
      }
      if (e.target.closest && e.target.closest("[data-gbub-placeok]")) {
        var v = picker && picker.value();
        if (!v || !v.name) { toast("Bitte einen Ort aus der Liste oder auf der Karte wählen"); return; }
        if (v.lat == null || v.lng == null) { toast("Für diesen Ort fehlt der Punkt auf der Karte. Bitte auf der Karte tippen."); return; }
        if (!chosen.some(function (c) { return normName(c.name) === normName(v.name); })) {
          chosen.push({ id: v.id || null, name: v.name, lat: v.lat, lng: v.lng });
          if (picker.remember) picker.remember();
        }
        paintChips();
        pkBox.hidden = true;
        picker = null;
        wrap.querySelector(".gbub-places__pp").innerHTML = "";
        return;
      }
      var rm = e.target.closest && e.target.closest("[data-gbub-rmplace]");
      if (rm) { chosen.splice(Number(rm.getAttribute("data-gbub-rmplace")), 1); paintChips(); }
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = String(form.name.value || "").trim();
      var desc = String(form.desc.value || "").trim();
      var places = chosen.slice();
      if (!name) return;
      if (!file && !(edit && edit.photo_url)) { toast("Bitte ein Foto wählen"); return; }
      if (!desc) { toast("Bitte eine Beschreibung"); return; }
      if (!places.length) { toast("Bitte mindestens einen Ort"); return; }
      var btn = form.querySelector("[type=submit]");
      btn.disabled = true;
      if (edit) {
        var upE = file ? (global.GoExMedia && GoExMedia.uploadImage ? GoExMedia.uploadImage(file, "bubbles") : Promise.reject(new Error("Upload nicht verfügbar"))) : Promise.resolve(edit.photo_url);
        upE.then(function (url) {
          return host.rest("go_bubbles?id=eq." + encodeURIComponent(edit.id), {
            method: "PATCH", prefer: "return=minimal",
            body: { name: name, description: desc, photo_url: url, places: places, color: color }
          });
        }).then(function () {
          close();
          return load().then(function () { if (host.onChange) host.onChange(); if (onDone) onDone(); });
        }).catch(function (err) {
          btn.disabled = false;
          toast(String((err && err.message) || "") || "Speichern ging gerade nicht");
        });
        return;
      }
      var up = global.GoExMedia && GoExMedia.uploadImage ? GoExMedia.uploadImage(file, "bubbles") : Promise.reject(new Error("Upload nicht verfügbar"));
      up.then(function (url) {
        return host.rest("go_bubbles", {
          method: "POST",
          prefer: "return=representation",
          body: {
            name: name, description: desc, photo_url: url, places: places,
            color: color, created_by: me(), sort: 100
          }
        });
      }).then(function (rows) {
        var b = rows && rows[0];
        close();
        return load().then(function () {
          if (onDone) onDone();
          if (b && dlg()) {
            return dlg().confirm(name + " ist angelegt. Gleich beitreten?", { ok: "Beitreten", cancel: "Später" }).then(function (yes) {
              if (!yes) return;
              return host.rest("go_bubble_members?on_conflict=account_id", {
                method: "POST", prefer: "resolution=merge-duplicates,return=minimal",
                body: { account_id: me(), bubble_id: b.id, role: host.isCoach && host.isCoach() ? "coach" : "member" }
              }).then(function () { return load(); }).then(function () {
                if (host.onChange) host.onChange();
                if (onDone) onDone();
              });
            });
          }
        });
      }).catch(function (err) {
        btn.disabled = false;
        var m = String((err && err.message) || "");
        toast(/duplicate|23505/.test(m) ? "Diese Bubble gibt es schon" : /go_bubbles|relation/.test(m) ? "Bubbles fehlen noch: go-bubbles.sql ausführen" : m || "Anlegen ging gerade nicht");
      });
    });
    setTimeout(function () { try { form.name.focus(); } catch (e) {} }, 60);
  }

  /* ---------- Team → Bubbles ---------- */
  /* Kreis-Ansicht: Kreis (Foto oder Farbe mit Seifenblase) links, Name rechts; eigene Bubble mit Pillen */
  function cardHtml(b, isMine) {
    return '<div class="gbub-row' + (isMine ? " is-mine" : "") + '" data-gbub="' + esc(b.id) + '" role="button" tabindex="0">' +
      /* Regel: auf jedem Bubble-Foto liegt mittig das Seifenblasen-Icon (wie bei Gruppe, Circle, Coach in Kreise) */
      '<span class="gbub-row__img" style="--gbub:' + esc(b.color || "#E9E1D2") + '">' + (b.photo_url ? '<img src="' + esc(b.photo_url) + '" alt="" decoding="sync" /><span class="gbub-row__ico">' + SOAP_SVG + "</span>" : SOAP_SVG) + "</span>" +
      '<span class="gbub-row__txt">' +
      (isMine ? '<span class="gbub-row__pills"><span class="gbub-card__me">Meine Bubble</span><button type="button" class="gbub-card__me is-leave" data-gbub-leave="' + esc(b.id) + '">Verlassen</button></span>' : "") +
      '<span class="gbub-row__name">' + esc(b.name) + "</span></span>" +
      /* selbst erstellt: Stift rechts wie bei Gruppe (Bearbeiten) */
      (b.created_by && String(b.created_by) === me() ? '<button type="button" class="team-pencil gbub-row__pen" data-gbub-edit="' + esc(b.id) + '" aria-label="Bubble bearbeiten"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 20l3.2-.7L19.2 7.3 16.7 4.8 4.7 16.8 4 20z"/><path d="M14.6 6.9l2.5 2.5"/></svg></button>' : "") +
      "</div>";
  }

  function paint(el) {
    var cur = mine();
    var html =
      '<button type="button" class="friend-list__row friend-list__add" data-gbub-add>' +
      '<span class="friend-list__plus" aria-hidden="true">+</span>' +
      '<span class="friend-list__text"><span class="friend-list__name">Bubble hinzufügen</span></span></button>';
    if (missing) html += '<p class="coach-empty">Bubbles fehlen noch: go-bubbles.sql in Supabase ausführen.</p>';
    else if (!loaded && !bubbles.length) html += '<p class="coach-empty">Lädt …</p>';
    var list = bubbles.slice();
    if (cur) list.sort(function (a, b) { return (String(b.id) === String(cur.id)) - (String(a.id) === String(cur.id)); });
    html += list.map(function (b) { return cardHtml(b, cur && String(cur.id) === String(b.id)); }).join("");
    /* gleicher Inhalt (z. B. Verlassen abgebrochen, Nachladen): nicht neu zeichnen, sonst blitzen die Fotos */
    if (el._gbubHtml === html) return;
    el._gbubHtml = html;
    el.innerHTML = html;
  }

  function renderInto(el) {
    if (!el) return;
    if (OFF) { el.innerHTML = ""; el.hidden = true; return; }
    ensureCss();
    paint(el);
    if (!el._gbubBound) {
      el._gbubBound = true;
      el.addEventListener("click", function (e) {
        var t = e.target;
        if (t.closest("[data-gbub-add]")) { openCreate(function () { paint(el); }); return; }
        var ed = t.closest("[data-gbub-edit]");
        if (ed) {
          e.stopPropagation();
          var be = bubbles.filter(function (x) { return String(x.id) === ed.getAttribute("data-gbub-edit"); })[0];
          if (be) openCreate(function () { el._gbubHtml = ""; paint(el); }, be);
          return;
        }
        var lv = t.closest("[data-gbub-leave]");
        if (lv) {
          e.stopPropagation();
          var bl = bubbles.filter(function (x) { return String(x.id) === lv.getAttribute("data-gbub-leave"); })[0];
          if (bl) leave(bl).then(function () { paint(el); });
          return;
        }
        var card = t.closest("[data-gbub]");
        if (!card) return;
        var b = bubbles.filter(function (x) { return String(x.id) === card.getAttribute("data-gbub"); })[0];
        if (!b) return;
        var cur = mine();
        if (cur && String(cur.id) === String(b.id)) { if (host.openFeed) host.openFeed(b); return; }
        join(b).then(function (ok) {
          paint(el);
          if (ok && host.openFeed) host.openFeed(b);
        });
      });
    }
    load().then(function () { paint(el); });
  }

  /* Wallet-Ansicht (Team → Bubbles, Quadrat): paint(items, fill(card, b), open(b)) aus index.html */
  function wallet(paint) {
    if (OFF) { paint([], function () {}, function () {}); return; }
    function run() {
      var cur = mine();
      var items = bubbles.slice();
      if (cur) items.sort(function (a, b) { return (String(b.id) === String(cur.id)) - (String(a.id) === String(cur.id)); });
      paint(items, function fill(card, b) {
        var body = card.querySelector(".fw-card__body");
        if (!body) return;
        var c = countsFor(b.id);
        var isMine = cur && String(cur.id) === String(b.id);
        body.innerHTML =
          (isMine ? '<span class="gbub-card__me" style="position:static;display:inline-block;align-self:flex-start;width:auto;margin-bottom:8px">Meine Bubble</span>' : "") +
          '<h3 class="fw-card__name">' + esc(b.name) + "</h3>" +
          '<p class="fw-card__goal">' + esc(c.members + (c.members === 1 ? " Mitglied" : " Mitglieder") + (c.coaches ? " · " + c.coaches + (c.coaches === 1 ? " Coach" : " Coaches") : "")) + "</p>" +
          (b.description ? '<p class="fw-card__about">' + esc(b.description) + "</p>" : "") +
          (placesText(b) ? '<p class="fw-card__goal">' + esc(placesText(b)) + "</p>" : "");
        if (!b.photo_url && !card.querySelector(".gbub-wsoap")) {
          var s2 = document.createElement("span");
          s2.className = "gbub-wsoap";
          s2.innerHTML = SOAP_SVG;
          card.insertBefore(s2, card.firstChild);
        }
      }, function open(b) {
        var cur2 = mine();
        if (cur2 && String(cur2.id) === String(b.id)) { if (host.openFeed) host.openFeed(b); return; }
        join(b).then(function (ok) {
          run();
          if (ok && host.openFeed) host.openFeed(b);
        });
      });
    }
    ensureCss();
    if (loaded) run();
    load().then(run);
  }

  var cssDone = false;
  function ensureCss() {
    if (cssDone) return;
    cssDone = true;
    var st = document.createElement("style");
    st.textContent =
      ".gbub-card{position:relative;display:flex;gap:14px;align-items:center;width:100%;margin:0 0 12px;padding:14px;border-radius:20px;background:var(--gbub);color:#1D1630;text-align:left;cursor:pointer;box-sizing:border-box}" +
      ".gbub-card.is-mine{box-shadow:inset 0 0 0 3px #1D1630}" +
      ".fw-card--bubble .fw-card__body{color:#1D1630}" +
      ".fw-card--bubble[style*=background-image] .fw-card__body{color:#fff}" +
      ".gbub-wsoap{position:absolute;right:22px;bottom:22px;color:#1D1630;opacity:.85}" +
      ".gbub-wsoap svg{width:96px;height:96px}" +
      ".gbub-card__img{flex:none;width:72px;height:72px;border-radius:14px;overflow:hidden;background:rgba(255,255,255,.45);display:flex;align-items:center;justify-content:center}" +
      ".gbub-card__img img{width:100%;height:100%;object-fit:cover;display:block}" +
      ".gbub-card__img svg{width:36px;height:36px}" +
      ".gbub-card__txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}" +
      ".gbub-card .gbub-card__name{font:800 21px/1.1 'Archivo Black','Space Grotesk',Inter,sans-serif !important}" +
      ".gbub-card .gbub-card__meta{font:600 13px/1.3 Inter,sans-serif !important;opacity:.75}" +
      ".gbub-card .gbub-card__desc{font:500 14px/1.35 Inter,sans-serif !important;opacity:.85;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
      ".gbub-card__me{position:absolute;top:10px;right:12px;font:700 11px/1 Inter,sans-serif;background:#1D1630;color:#fff;border-radius:999px;padding:5px 9px}" +
      /* Schriftfarbe erben wie die Freundesliste: bleibt im Dark Mode lesbar */
      ".gbub-row{display:flex;align-items:center;gap:14px;cursor:pointer;color:inherit}" +
      ".gbub-row__img{flex:none;width:72px;height:72px;border-radius:50%;overflow:hidden;background:var(--gbub);display:flex;align-items:center;justify-content:center}" +
      ".gbub-row__img img{width:100%;height:100%;object-fit:cover;display:block}" +
      ".gbub-row__img svg{width:34px;height:34px}" +
      ".gbub-row__img{position:relative}" +
      ".gbub-row .gbub-row__pen{margin-left:auto;flex:none}" +
      ".gbub-row__ico{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;pointer-events:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.55))}" +
      ".gbub-row__txt{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:6px}" +
      ".gbub-row__pills{display:flex;gap:6px}" +
      ".gbub-row__pills .gbub-card__me{position:static;border:0;cursor:pointer;white-space:nowrap}" +
      ".gbub-card__me.is-leave{background:#D93A3A !important;color:#fff}" +
      ".gbub-row .gbub-row__name{font:600 18px/1.2 Inter,sans-serif !important}" +
      ".gbub-card__leave{position:absolute;bottom:10px;right:12px;border:0;background:transparent;color:inherit;font:600 12px Inter,sans-serif;text-decoration:underline;opacity:.7;cursor:pointer}" +
      ".gbub-sheet{position:fixed;inset:0;z-index:10050;background:rgba(20,16,30,.45);display:flex;align-items:flex-end;justify-content:center}" +
      ".gbub-sheet__card{width:100%;max-width:520px;background:#FBF3E2;color:#1D1630;border-radius:24px 24px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:10px;box-sizing:border-box}" +
      ".gbub-sheet__card h2{margin:0 0 4px;text-align:center;font:700 18px Inter,sans-serif}" +
      ".gbub-sheet__card input,.gbub-sheet__card textarea{width:100%;box-sizing:border-box;border:1px solid rgba(29,22,48,.25);border-radius:12px;padding:12px;font:500 16px Inter,sans-serif;background:#fff;color:#1D1630}" +
      ".gbub-colors{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}" +
      ".gbub-color{width:32px;height:32px;border-radius:50%;border:0;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(255,255,255,.7)}" +
      ".gbub-color.is-on{box-shadow:0 0 0 3px #1D1630,inset 0 0 0 2px rgba(255,255,255,.7)}" +
      ".gbub-photo{align-self:center;width:110px;height:110px;border-radius:20px;border:1.5px dashed rgba(29,22,48,.4);display:flex;align-items:center;justify-content:center;font:600 14px Inter,sans-serif;background-size:cover;background-position:center;cursor:pointer}" +
      ".gbub-photo.has-img span{display:none}" +
      ".gbub-sheet__btns{display:flex;gap:10px;margin-top:6px}" +
      ".gbub-sheet__btns button{flex:1;min-height:50px;border-radius:999px;border:1.5px solid #1D1630;background:transparent;color:#1D1630;font:700 16px Inter,sans-serif}" +
      ".gbub-sheet__btns .is-dark{background:#1D1630;color:#fff}" +
      ".gbub-sheet__card{max-height:92dvh;overflow:auto}" +
      ".gbub-places__chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}" +
      ".gbub-chip{display:inline-flex;align-items:center;gap:4px;padding:6px 6px 6px 12px;border-radius:999px;background:#1D1630;color:#fff;font:600 13px Inter,sans-serif}" +
      ".gbub-chip button{border:0;background:transparent;color:inherit;font-size:16px;width:22px;cursor:pointer}" +
      ".gbub-places__add,.gbub-places__ok{border:1.5px dashed rgba(29,22,48,.45);background:transparent;color:#1D1630;border-radius:12px;min-height:44px;width:100%;font:600 15px Inter,sans-serif;cursor:pointer}" +
      ".gbub-places__ok{border-style:solid;margin-top:8px}" +
      ".gbub-places__pp .gpp__map{height:180px}" +
      ".gbub-compose{position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 77px);z-index:60;display:none;gap:8px;align-items:center;padding:6px 6px 6px 16px;border-radius:999px;background:#fff;box-shadow:0 6px 24px rgba(29,22,48,.14)}" +
      "body[data-shell=heute][data-heute=bubble] .gbub-compose,body[data-shell=heute].go-say-open .gbub-compose{display:flex}" +
      "body.wr-sheet-open .gbub-compose,body.ffc-open .gbub-compose{display:none !important}" +
      ".gbub-compose{flex-direction:column;align-items:stretch;border-radius:24px}" +
      ".gbub-compose__row{display:flex;align-items:flex-end;gap:6px;min-width:0}" +
      ".gbub-compose__row .gbub-compose__inp{margin:8px 0 10px}" +
      ".gbub-compose__field{position:relative;flex:1;min-width:0;display:flex;align-self:center}" +
      ".gbub-compose__mirror{position:absolute;left:0;top:0;margin:0;padding:0;font:500 16px/22px Inter,sans-serif;color:#1D1630;white-space:pre-wrap;word-wrap:break-word;overflow:hidden;pointer-events:none}" +

      ".gbub-compose__mirror b{font-weight:800 !important}" +
      ".gbub-compose .gbub-compose__field .gbub-compose__inp{color:transparent;caret-color:#1D1630;position:relative}" +
      ".gbub-compose .gbub-compose__field .gbub-compose__inp::placeholder{color:rgba(29,22,48,.45)}" +
      ".gbub-compose__mention{display:flex;flex-direction:column;gap:2px;margin:2px 0 6px;max-height:220px;overflow-y:auto}" +
      ".gbub-compose__mention[hidden]{display:none}" +
      ".gbub-compose__mention button{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 8px;border:0;border-radius:12px;background:#F3EEE4;color:#1D1630;font:500 15px Inter,sans-serif;text-align:left;cursor:pointer}" +
      ".gbub-compose__mention img,.gbub-compose__mention i{flex:none;width:32px;height:32px;border-radius:50%;object-fit:cover;background:#E9E1D2;display:grid;place-items:center;font-style:normal;font-weight:700}" +
      ".gbub-compose__mention small{opacity:.6;font-size:13px}" +
      ".gbub-compose .gbub-compose__inp{flex:1;min-width:0;border:0;outline:0;background:transparent;font:500 16px/22px Inter,sans-serif;color:#1D1630;resize:none;height:22px;padding:0;margin:0;overflow-y:hidden;-webkit-appearance:none;appearance:none;border-radius:0;align-self:center;display:block}" +
      ".gbub-compose button[type=submit]{flex:none;width:42px;height:42px;border-radius:50%;border:0;background:#1D1630;color:#fff;display:flex;align-items:center;justify-content:center}" +
      ".gbub-compose.is-busy button[type=submit]{opacity:.5}" +
      ".gbub-compose__att{flex:none;width:38px;height:42px;display:grid;place-items:center;color:#1D1630;cursor:pointer}" +
      ".gbub-compose__prev{flex:none;position:relative;width:40px;height:40px;border-radius:10px;overflow:hidden;background:#E9E1D2}" +
      ".gbub-compose__prev[hidden],.gbub-compose__reply[hidden]{display:none}" +
      ".gbub-compose__prev img,.gbub-compose__prev video{width:100%;height:100%;object-fit:cover;display:block}" +
      ".gbub-compose__prev button{position:absolute;top:0;right:0;width:18px;height:18px;padding:0;border:0;border-radius:0 0 0 8px;background:rgba(29,22,48,.75);color:#fff;font:700 13px/18px Inter,sans-serif}" +
      ".gbub-compose__reply{display:flex;align-items:center;gap:8px;margin:2px 4px 6px 0;padding:6px 10px;border-left:3px solid #1D1630;border-radius:8px;background:#F3EEE4;font:500 13px/1.3 Inter,sans-serif;color:#1D1630}" +
      ".gbub-compose__reply span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".gbub-compose__reply button{flex:none;border:0;background:none;font:700 16px Inter,sans-serif;color:#1D1630}" +
      "body.gbub-typing .app-pill{display:none !important}" +
      "body.gbub-typing .gbub-compose{bottom:calc(env(safe-area-inset-bottom,0px) + 12px)}" +
      /* Kante des ersten Kreises auf das W von Wiki */
      ".gbub-strip{display:none;gap:14px;overflow-x:auto;padding:4px 20px 10px 9px;scrollbar-width:none}" +
      "body[data-heute=bubble] .gbub-strip{display:flex}" +
      ".gbub-strip__item{flex:none;display:flex;flex-direction:column;align-items:center;gap:6px;width:78px;border:0;background:transparent;color:#1D1630;font:600 12px/1.2 Inter,sans-serif;text-align:center;cursor:pointer}" +
      ".gbub-strip__item>span:last-child{max-width:78px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".gbub-strip__ring{width:66px;height:66px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--gbub);box-shadow:inset 0 0 0 3px rgba(255,255,255,.6)}" +
      ".gbub-strip__ring.has{box-shadow:0 0 0 3px #1D1630}" +
      ".gbub-strip__ring svg{width:28px;height:28px}" +
      ".gbub-strip__ring.is-empty{background:transparent;box-shadow:inset 0 0 0 2px #1D1630}" +
      ".gbub-wiki textarea{min-height:40dvh;resize:vertical;line-height:1.5}" +
      ".gbub-wiki__meta{margin:0;font:500 12px Inter,sans-serif;opacity:.6;text-align:right}" +
      ".gbub-story{position:fixed;inset:0;z-index:10080;background:var(--gbub);color:#fff;overflow:hidden;cursor:pointer}" +
      ".gbub-story__bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}" +
      ".gbub-story::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.45),rgba(0,0,0,0) 30%,rgba(0,0,0,0) 50%,rgba(0,0,0,.7))}" +
      ".gbub-story__sb{position:fixed;top:0;left:0;right:0;height:env(safe-area-inset-top,0px);background:var(--gbub,#2A2118);z-index:4;pointer-events:none}" +
      ".gbub-story__bars{position:absolute;z-index:2;top:calc(env(safe-area-inset-top,0px) + 10px);left:12px;right:12px;display:flex;gap:4px}" +
      ".gbub-story__bars span{flex:1;height:3px;border-radius:2px;background:rgba(255,255,255,.35);overflow:hidden}" +
      ".gbub-story__bars i{display:block;height:100%;width:0;background:#fff}" +
      ".gbub-story__bars .is-done i{width:100%}" +
      ".gbub-story__bars .is-now i{animation:gbubbar 4s linear forwards}" +
      "@keyframes gbubbar{to{width:100%}}" +
      ".gbub-story__top{position:absolute;z-index:2;top:calc(env(safe-area-inset-top,0px) + 22px);left:16px;right:8px;display:flex;justify-content:space-between;align-items:center;font:700 15px Inter,sans-serif}" +
      ".gbub-story__top button{border:0;background:transparent;color:#fff;font-size:32px;width:44px;height:44px;cursor:pointer}" +
      ".gbub-story__txt{position:absolute;z-index:2;left:22px;right:22px;bottom:calc(env(safe-area-inset-bottom,0px) + 48px)}" +
      ".gbub-story__txt h3{margin:4px 0 8px;font:800 34px/1.05 'Archivo Black','Space Grotesk',Inter,sans-serif}" +
      ".gbub-story__txt p{margin:0;font:600 16px/1.4 Inter,sans-serif}" +
      ".gbub-story__who{opacity:.85}" +
      ".gbub-story__done{margin-top:8px !important}";
    document.head.appendChild(st);
  }

  global.GoBubbles = {
    init: function (h) { host = h; return load(); },
    load: load,
    mine: mine,
    /* Mitglieder (Konto-IDs) einer Bubble */
    off: OFF,
    memberIds: function (bid) {
      if (OFF) return [];
      return members.filter(function (m) { return String(m.bubble_id) === String(bid); }).map(function (m) { return String(m.account_id); });
    },
    renderInto: renderInto,
    openCreate: openCreate,
    messages: messages,
    post: post,
    paintStrip: paintStrip,
    openStory: openStory,
    eventCover: evCover,
    normName: normName,
    openWiki: openWiki,
    mountComposer: mountComposer,
    setReply: setReply,
    /* Platzhalter der Eingabe (Sprechblase: „Nachricht an …“) */
    setPlaceholder: function (txt) {
      var f = document.getElementById("gbub-compose");
      var inp = f && f.querySelector(".gbub-compose__inp");
      if (inp) inp.placeholder = txt || "Nachricht an die Bubble";
    },
    report: report,
    wallet: wallet,
    SOAP_SVG: SOAP_SVG
  };
})(window);
