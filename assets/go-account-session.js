(function (global) {
  var ACCOUNT_KEY = "gogogo_go_account";
  var COOKIE_NAME = "gogogo_go_account";
  var MAX_AGE = 60 * 60 * 24 * 400;

  function slimAccount(account) {
    if (!account || !account.name) return null;
    var slim = {
      id: account.id || null,
      name: account.name,
      phone: account.phone || null,
      invite_code: account.invite_code || null,
      serial_number: account.serial_number || null,
      created_at: account.created_at || null
    };
    if (account.is_trainer) slim.is_trainer = true;
    if (account.trainer_id) slim.trainer_id = account.trainer_id;
    if (account.training_date) slim.training_date = account.training_date;
    return slim;
  }

  function writeCookie(account) {
    var slim = slimAccount(account);
    if (!slim) return;
    var raw = encodeURIComponent(JSON.stringify(slim));
    if (raw.length > 3500) {
      delete slim.photo_url;
      raw = encodeURIComponent(JSON.stringify(slim));
    }
    var secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie =
      COOKIE_NAME + "=" + raw + "; Path=/; Max-Age=" + MAX_AGE + "; SameSite=Lax" + secure;
  }

  function readCookie() {
    var parts = String(document.cookie || "").split(";");
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (p.indexOf(COOKIE_NAME + "=") !== 0) continue;
      try {
        return JSON.parse(decodeURIComponent(p.slice(COOKIE_NAME.length + 1)));
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  function loadAccount() {
    var local = null;
    try {
      local = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");
    } catch (e) {
      local = null;
    }
    if (local && local.name) {
      writeCookie(local);
      return local;
    }
    var fromCookie = readCookie();
    if (fromCookie && fromCookie.name) {
      try {
        localStorage.setItem(ACCOUNT_KEY, JSON.stringify(fromCookie));
      } catch (e2) {}
      return fromCookie;
    }
    return null;
  }

  function saveAccount(account) {
    if (!account || !account.name) return;
    try {
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
    } catch (e) {}
    writeCookie(account);
  }

  function clearAccount() {
    try {
      localStorage.removeItem(ACCOUNT_KEY);
    } catch (e) {}
    var secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = COOKIE_NAME + "=; Path=/; Max-Age=0; SameSite=Lax" + secure;
  }

  function requestPersist() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        navigator.storage.persist().catch(function () {});
      }
    } catch (e) {}
  }

  /* Sitzungsschlüssel (Datenschutz Stufe 2a, go-sicherheit-stufe2a.sql): geheimer Schlüssel je Gerät,
     geht als Header x-go-session mit. Admin-Konten bekommen ihn nur mit Admin-PIN. */
  var TOKEN_KEY = "gogogo_go_session";
  var GO_URL = "https://agpysewcsakdpmpftndp.supabase.co";
  var GO_KEY = "sb_publishable_xd3b3JYejCTc4zXaDmT6Qw_jYaLWCTQ";

  function readToken(accountId) {
    try {
      var t = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
      if (t && t.token && (!accountId || String(t.account) === String(accountId))) return t.token;
    } catch (e) {}
    return null;
  }

  function issueToken(account, pin) {
    return fetch(GO_URL + "/rest/v1/rpc/go_session_issue", {
      method: "POST",
      headers: { apikey: GO_KEY, Authorization: "Bearer " + GO_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_account: account.id, p_code: account.invite_code || null, p_pin: pin || null })
    }).then(function (res) {
      return res.text().then(function (t) {
        if (!res.ok) {
          var m = /pin_required|pin_wrong|pin_locked|pin_not_set|login_failed/.exec(t || "");
          throw new Error(m ? m[0] : "session_failed");
        }
        var token = t ? JSON.parse(t) : null;
        if (token) {
          try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ account: account.id, token: token })); } catch (e) {}
        }
        return token;
      });
    });
  }

  /* Einmal je Gerät. Gibt true zurück, wenn neu ausgestellt (Aufrufer lädt dann ggf. neu). */
  function ensureToken(account) {
    if (!account || !account.id || String(account.id).indexOf("local-") === 0) return Promise.resolve(false);
    if (readToken(account.id)) return Promise.resolve(false);
    return issueToken(account, null).then(function () { return true; }, function (err) {
      var code = err && err.message;
      if (code !== "pin_required" && code !== "pin_wrong") return false;
      var pin = window.prompt("Admin-PIN für gogogo");
      if (!pin) return false;
      return issueToken(account, pin).then(function () { return true; }, function (e2) {
        var c2 = e2 && e2.message;
        window.alert(c2 === "pin_locked" ? "Zu viele Versuche. In 15 Minuten nochmal." : "PIN falsch.");
        return false;
      });
    });
  }

  function clearToken() {
    var token = readToken();
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    if (token) {
      fetch(GO_URL + "/rest/v1/rpc/go_session_end", {
        method: "POST",
        headers: { apikey: GO_KEY, Authorization: "Bearer " + GO_KEY, "Content-Type": "application/json", "x-go-session": token },
        body: "{}"
      }).catch(function () {});
    }
  }

  global.GoAccountSession = {
    KEY: ACCOUNT_KEY,
    load: loadAccount,
    save: saveAccount,
    clear: function () { clearToken(); clearAccount(); },
    persist: requestPersist,
    token: readToken,
    ensureToken: ensureToken
  };

  // Früher registrierten Cache-Service-Worker auf bestehenden Geräten wieder abmelden.
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (reg) {
          var sw = reg.active || reg.waiting || reg.installing;
          if (sw && /\/natalyaalice\/sw-kill\.js/.test(sw.scriptURL)) reg.unregister();
        });
      }).catch(function () {});
    }
    localStorage.removeItem("gogogo_workout_build");
  } catch (eSw) {}
})(window);
