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
    addEventListener("touchstart", e => { far = 0; on = !working && e.touches.length === 1 && scrollY <= 0 && link && !document.body.classList.contains("sheet") && !document.body.classList.contains("gated") && !inner(e.target); if (on) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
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
    $("signout").onclick = async () => {
      link = null; clearTimeout(late);
      $("signout").disabled = true;
      if (navigator.onLine) await Promise.race([store.waitForPendingWrites(), new Promise(r => setTimeout(r, 5000))]).catch(() => {});
      for (const k of Object.keys(localStorage)) if (k.startsWith("synced-")) localStorage.removeItem(k);
      await auth.signOut(); if (phone) phone.signedOut();
      await store.terminate().then(() => store.clearPersistence()).catch(() => {}); location.reload();
    };
    auth.onIdTokenChanged(u => { if (u && phone) phone.session(u.refreshToken, u.uid, cfg.apiKey, cfg.projectId); });
    auth.onAuthStateChanged(async u => {
      if (!u) { busy(false); gate(true); return; }
      if (user) return; user = u; await kept; $("who").textContent = u.email || "your Google account"; gate(false); link = store; woke = Date.now(); late = setTimeout(checkFresh, 12000); openDb(connect(store, u.uid));
    });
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
