// Connects the budget screens to your own Firebase project, and to Android when running inside the app.
(() => {
  "use strict";
  const cfg = window.APP_CONFIG || {}, phone = window.AndroidApp || null, $ = id => document.getElementById(id);
  let openDb, saved = false, user = null, ready = false, wanted = null, fileDone = null;
  const dbReady = new Promise(r => { openDb = r; });
  const say = t => { $("gate-msg").textContent = t || ""; };
  const gate = on => { document.body.classList.toggle("gated", on); };

  /* ---- files ---- */
  const MIME = { pdf: "application/pdf", csv: "text/csv", json: "application/json" };
  const base64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };
  const downloads = { save({ filename, data }) {
    const type = MIME[filename.split(".").pop()] || "application/octet-stream", bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
    if (phone) return new Promise((ok, no) => { fileDone = s => { fileDone = null; s === "saved" ? ok({ status: s }) : no({ code: s === "cancelled" ? "declined" : "unavailable" }); }; phone.saveFile(filename, type, base64(bytes)); });
    const url = URL.createObjectURL(new Blob([bytes], { type })), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return Promise.resolve({ status: "saved" });
  } };
  window.claude = { use: async name => name === "db" ? dbReady : name === "downloads" ? downloads : null };

  /* ---- what Android calls ---- */
  window.__app = {
    signedIn(token) { firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(token)).catch(failed); },
    signInFailed(code) { busy(false); say(code === "cancelled" ? "" : code === "no-account" ? "No Google account was found on this phone. Add one in the phone's settings, then try again." : "Google sign-in did not work (" + code + "). Check step 4 of the set-up guide: the fingerprint and package name must match."); },
    fileSaved(state) { fileDone && fileDone(state); },
    open(what) { wanted = what; go(); },
    resumed() { wake(); },
    back() {
      const box = document.querySelector("dialog[open]"); if (box) { box.close(); return true; }
      if (document.body.classList.contains("sheet")) { $("shut").click(); return true; }
      if (!document.body.classList.contains("gated") && document.body.dataset.tab !== "overview") { location.hash = "overview"; return true; }
      return false;
    }
  };
  function go() { if (!wanted || !ready) return; const w = wanted; wanted = null; if (w === "add") $("qa-spend").click(); else if (w === "month") $("qa-month").click(); }

  /* ---- coming back to the app ---- */
  // A phone cuts the connection while the app is in the background, and Firestore can take a minute or more to notice. Reconnect at once instead.
  const stale = new Set(); let link = null, hiddenAt = 0, woke = 0, late = 0;
  function wake() {
    if (!link || !navigator.onLine || Date.now() - woke < 4000 || (hiddenAt && Date.now() - hiddenAt < 4000)) return;
    woke = Date.now(); hiddenAt = 0;
    link.disableNetwork().catch(() => {}).then(() => link.enableNetwork()).catch(() => {});
    clearTimeout(late); late = setTimeout(checkFresh, 12000);
  }
  // Asks the server for everything again. True once every part has answered.
  async function refreshNow() {
    if (!link || !navigator.onLine) return false;
    woke = Date.now(); clearTimeout(late);
    try { await link.disableNetwork(); await new Promise(r => setTimeout(r, 150)); await link.enableNetwork(); } catch (e) { return false; }
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 200)); if (!link) return false; if (!stale.size) return true; }
    checkFresh(); return false;
  }

  /* ---- pull down to refresh, in the Android app ---- */
  function pulling() {
    const pill = document.createElement("div"); pill.id = "pull"; pill.setAttribute("role", "status"); document.body.append(pill);
    document.documentElement.style.overscrollBehaviorY = "contain";
    const NEED = 70; let x0 = 0, y0 = 0, on = false, far = 0, working = false;
    const place = (y, text) => { pill.style.transform = "translate(-50%," + (y - 60) + "px)"; if (text != null && pill.textContent !== text) pill.textContent = text; };
    const away = () => { pill.classList.remove("drag"); place(0); };
    const inner = t => { for (let e = t; e && e !== document.body; e = e.parentElement) { if (e.scrollTop > 0 || /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) return true; } return false; };
    addEventListener("touchstart", e => { far = 0; on = !working && e.touches.length === 1 && scrollY <= 0 && link && !document.body.classList.contains("sheet") && !document.body.classList.contains("gated") && !document.querySelector("dialog[open]") && !inner(e.target); if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    addEventListener("touchmove", e => {
      if (!on) return; const dx = Math.abs(e.touches[0].clientX - x0), dy = e.touches[0].clientY - y0;
      if (!far && (dy < 0 || dx > Math.abs(dy))) { on = false; return; }
      if (dy < 8 && !far) return;
      if (e.cancelable) e.preventDefault(); far = Math.max(1, dy * 0.5); pill.classList.add("drag"); place(Math.min(far, 95), far >= NEED ? "Let go to refresh" : "Pull down to refresh");
    }, { passive: false });
    const end = async cancelled => {
      if (!on) return; on = false; if (!far) return; if (cancelled || far < NEED) { away(); return; }
      working = true; pill.classList.remove("drag"); place(80, "Refreshing…");
      const good = await refreshNow();
      place(80, good ? "Up to date" : navigator.onLine ? "Could not refresh. Try again" : "You are offline"); setTimeout(() => { working = false; away(); }, good ? 1200 : 2600);
    };
    addEventListener("touchend", () => end(false)); addEventListener("touchcancel", () => end(true));
  }

  // Say so when the figures on screen may be old, instead of looking up to date.
  function checkFresh() { if (stale.size && navigator.onLine && link) { behind = true; $("offline").hidden = false; $("offline").textContent = "Not up to date yet. Trying to reach your storage…"; } }
  let behind = false;
  function fresh(name, cached) { cached ? stale.add(name) : stale.delete(name); if (!stale.size) { clearTimeout(late); if (behind) { behind = false; $("offline").hidden = navigator.onLine; } } }
  document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenAt = Date.now(); else wake(); });

  /* ---- sign-in ---- */
  const busy = on => { $("gate-go").disabled = on; $("gate-go").textContent = on ? "Signing in…" : "Sign in with Google"; };
  function failed(e) {
    busy(false); const c = e && e.code || "";
    say(c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" ? "" : c === "auth/popup-blocked" ? "Chrome blocked the sign-in window. Allow pop-ups for this page, then try again."
      : c === "auth/unauthorized-domain" ? "This web address is not allowed yet. Add " + location.hostname + " in Firebase, under Authentication, Settings, Authorised domains."
      : c === "auth/network-request-failed" ? "No connection. Check your internet and try again." : c === "auth/operation-not-allowed" ? "Google sign-in is not turned on in Firebase yet. See step 2 of the set-up guide." : "Sign-in did not work" + (c ? " (" + c + ")" : "") + ".");
  }

  function boot() {
    if (Object.values(cfg).length < 5 || Object.values(cfg).some(v => !v || v === "PASTE_HERE")) { $("gate-go").hidden = true; say("This app is not connected to your Firebase project yet. Follow SETUP.md, step 3, to fill in config.js."); return; }
    firebase.initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId });
    const auth = firebase.auth(), store = firebase.firestore();
    // Inside an Android app a held-open stream can be buffered, so changes made elsewhere never arrive. Short, repeated requests always do.
    if (phone) store.settings({ experimentalForceLongPolling: true, experimentalAutoDetectLongPolling: false, merge: true });
    const kept = store.enablePersistence({ synchronizeTabs: !phone }).then(() => { saved = true; }, () => {});
    $("gate-go").onclick = () => { say(""); busy(true); phone ? phone.signIn(cfg.webClientId) : auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(failed); };
    $("signout").onclick = () => leave();
    leave = async why => {
      link = null; clearTimeout(late);
      $("signout").disabled = true;
      if (navigator.onLine) await Promise.race([store.waitForPendingWrites(), new Promise(r => setTimeout(r, 5000))]).catch(() => {});
      for (const k of Object.keys(localStorage)) if (k.startsWith("synced-") || k.startsWith("home-")) localStorage.removeItem(k);
      await auth.signOut(); if (why) localStorage.setItem("why", why); if (phone) phone.signedOut();
      await store.terminate().then(() => store.clearPersistence()).catch(() => {}); location.reload();
    };
    // The widget reads the shared budget, so it is told whose budget that is, once known.
    const session = () => { if (user && base && phone) phone.session(user.refreshToken, base, cfg.apiKey, cfg.projectId); };
    auth.onIdTokenChanged(u => { if (u && user) { user = u; session(); } });
    auth.onAuthStateChanged(async u => {
      if (!u) { busy(false); gate(true); const why = localStorage.getItem("why"); if (why) { localStorage.removeItem("why"); say(why); } return; }
      if (user) return; user = u; await kept;
      base = await whose(store, u); if (!base) return;
      $("who").textContent = u.email || "your Google account"; gate(false); busy(false); session(); link = store; woke = Date.now(); late = setTimeout(checkFresh, 12000);
      openDb(connect(store, base)); sharing(store, u);
    });
  }

  /* ---- one budget, more than one person ----
     shared/home holds { uid: whose budget it is, owner: their email, emails: who else may use it }. The Firebase rules enforce it; this only finds the way. */
  let base = null, leave = null, homeDoc = null, asked = false;
  const askHome = store => store.collection("shared").doc("home").get({ source: "server" }).then(d => ({ home: d.exists ? d.data() : null }), e => ({ code: e.code || "unavailable" }));
  const OUT = email => "This account (" + email + ") has not been given access. Ask the owner to add this exact email, under Plan, Share with someone.";
  async function look(store, u) { // the budget this person belongs to: { uid } | { out } | { later }
    const a = await askHome(store);
    if (a.home) { homeDoc = a.home; asked = true; return { uid: a.home.uid }; }
    if (a.code && a.code !== "permission-denied") return { later: true };
    if (!a.code) { asked = true; return { uid: u.uid }; }
    // Refused: either the owner's rules are the older ones, or this person is not invited. Their own folder tells which.
    return store.collection("users").doc(u.uid).collection("settings").get({ source: "server" }).then(() => ({ uid: u.uid, old: true }), e => e.code === "permission-denied" ? { out: true } : { later: true });
  }
  async function whose(store, u) {
    const key = "home-" + u.uid, known = localStorage.getItem(key) || (localStorage.getItem("synced-" + u.uid + "-entries") ? u.uid : null);
    if (known) {
      // Open at once from what this device knows, and check in the background.
      const check = () => look(store, u).then(x => {
        if (x.later) { setTimeout(check, 20000); return; }
        if (x.out) leave("Your access to this budget has ended. Ask the owner if you still need it.");
        else if (x.uid && x.uid !== known) { localStorage.setItem(key, x.uid); location.reload(); }
        else if (x.uid) { localStorage.setItem(key, x.uid); sharing(store, u, x.old); }
      });
      check();
      return known;
    }
    gate(true); busy(true); $("gate-go").textContent = "Opening your budget…";
    for (;;) {
      const x = await Promise.race([look(store, u), new Promise(r => setTimeout(() => r({ later: true }), 15000))]);
      if (x.uid) { localStorage.setItem(key, x.uid); oldRules = !!x.old; return x.uid; }
      if (x.out) { await leave(OUT(u.email)); return null; }
      say("Waiting for a connection. The first sign-in on a device needs the internet."); await new Promise(r => setTimeout(r, 4000)); say("");
    }
  }
  let oldRules = false;
  function sharing(store, u, old) {
    if (old !== undefined) oldRules = !!old;
    const mine = base === u.uid, err = t => { $("sharerr").textContent = t || ""; }, list = () => (homeDoc && homeDoc.emails) || [];
    $("sharecard").hidden = false; $("shareform").hidden = !mine;
    if (!mine) { $("shareinfo").textContent = "You are sharing " + ((homeDoc && homeDoc.owner) || "someone else") + "’s budget. Anything you change, they see too. Only they can invite or remove people."; $("sharelist").textContent = ""; return; }
    const draw = () => { $("sharelist").textContent = ""; for (const m of list()) { const row = document.createElement("div"), name = document.createElement("span"), x = document.createElement("button"); row.className = "share"; name.textContent = m; x.textContent = "Remove"; x.type = "button"; x.setAttribute("aria-label", "Remove " + m); x.onclick = () => save(list().filter(e => e !== m), x); row.append(name, x); $("sharelist").append(row); } };
    const save = async (emails, button) => {
      err(""); if (!navigator.onLine) { err("You need to be online to change who has access."); return false; }
      button.disabled = true; const next = { uid: u.uid, owner: u.email || "", emails };
      const r = await Promise.race([store.collection("shared").doc("home").set(next).then(() => "ok", e => e.code || "failed"), new Promise(k => setTimeout(() => k("slow"), 12000))]);
      button.disabled = false;
      if (r !== "ok") { err(r === "permission-denied" ? "Your Firebase rules need updating before you can share. Follow “Sharing with someone” in SETUP.md." : r === "slow" ? "No answer yet. Check your connection, then reopen the app to see whether it worked." : "That did not save. Try again."); return false; }
      homeDoc = next; draw(); return true;
    };
    $("shareform").onsubmit = async e => {
      e.preventDefault(); if ($("sharego").disabled) return; const m = $("sharemail").value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return err("Enter a full email address, such as name@gmail.com.");
      if (m === (u.email || "").toLowerCase()) return err("That is your own account."); if (list().includes(m)) return err("That person already has access."); if (list().length >= 5) return err("You can share with up to five people.");
      if (await save([...list(), m], $("sharego"))) $("sharemail").value = "";
    };
    if (oldRules) err("To share, update your Firebase rules first. Follow “Sharing with someone” in SETUP.md."); else err("");
    // Never save a list before the current one is known, or it would replace it.
    $("sharego").disabled = !asked; draw();
  }

  /* ---- storage: users/<your id>/<collection>/<document> ---- */
  function connect(store, uid) {
    const root = store.collection("users").doc(uid), widget = d => { if (phone && d) phone.widget(JSON.stringify(d)); };
    // Offline, a save is safe on this device at once and is sent when the connection returns, so do not wait for the server for long.
    const commit = work => new Promise((ok, no) => {
      let over = false; const t = saved ? setTimeout(() => { over = true; ok(); }, 1500) : 0;
      work.then(() => { clearTimeout(t); ok(); }, e => { clearTimeout(t); const denied = e.code === "permission-denied"; if (over) refused(denied); no({ code: denied ? "invalid_argument" : e.code || "unavailable" }); });
    });
    const refused = denied => { $("offline").hidden = false; $("offline").textContent = denied ? "Your Firebase rules refused the last change. Check that firestore.rules has your email." : "The last change could not be sent."; };
    return {
      collection: name => ({ onSnapshot(next, error) {
        const flag = "synced-" + uid + "-" + name;
        return root.collection(name).onSnapshot({ includeMetadataChanges: true }, s => {
          if (!s.metadata.fromCache) localStorage.setItem(flag, "1");
          fresh(name, s.metadata.fromCache);
          // Once this device has had the full data, its own copy is good enough to work from while offline.
          const docs = s.docs.map(d => ({ id: d.id, data: () => d.data() }));
          if (name === "summary") widget(docs[0] && docs[0].data());
          next({ docs, metadata: { fromCache: s.metadata.fromCache && !localStorage.getItem(flag) } });
          if (!ready) setTimeout(() => { if (!ready && $("status").textContent === "Saved") { ready = true; go(); } }, 60);
        }, e => { if (e.code === "permission-denied") refused(true); error && error(e); });
      } }),
      doc(path) { const [name, id] = path.split("/"), ref = root.collection(name).doc(id); return { set(v) { if (name === "summary") widget(v); return commit(ref.set(v)); }, delete: () => commit(ref.delete()) }; }
    };
  }

  const net = () => { $("offline").hidden = navigator.onLine; $("offline").textContent = "Offline. Your changes are kept on this device and sync when you reconnect."; };
  addEventListener("online", net); addEventListener("offline", net);
  document.addEventListener("DOMContentLoaded", () => {
    net(); $("app-help").hidden = !!phone; boot(); if (phone) pulling();
    if (!phone && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  });
})();
