/**
 * AD Music PWA — Admin, Upload & Settings Modals Engine (admin-settings.js)
 * Handles:
 * 1. User authentication & single-device session check
 * 2. Library & radio sync from Google Apps Script backend + compact local metadata cache
 * 3. Song upload, Admin moderation (songs, access codes, users) & broadcast messaging
 * 4. Settings bell red-dot, Broadcast modal, App Info modal & Sign Out
 */

(function initAdAdminSettingsModule() {
  function getSafeState() {
    return typeof state !== "undefined" && state ? state : {};
  }

  function getBackendUrl() {
    return typeof GAS_WEBAPP_URL !== "undefined" ? GAS_WEBAPP_URL : "";
  }

  function getAppVer() {
    return typeof APP_VERSION !== "undefined" ? APP_VERSION : "v7.1.2";
  }

  function notifyUser(msg) {
    if (typeof showToast === "function") showToast(msg);
  }

  /* ==================== VERSION BADGE & SIGN OUT ==================== */
  function ensureVersionDisplay() {
    const ver = getAppVer();
    let verEl = document.getElementById("appVersionBadge");
    if (!verEl) {
      const signOutBtn = document.getElementById("signOutBtn");
      if (signOutBtn && signOutBtn.parentElement) {
        const row = document.createElement("div");
        row.style.cssText = "margin-top:12px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; align-items:center; font-size:12px; color:#94a3b8;";
        row.innerHTML = `<span>App Version</span><strong id="appVersionBadge" style="color:var(--accent, #14b8a6); letter-spacing:0.5px;">${ver}</strong>`;
        signOutBtn.parentElement.insertAdjacentElement("afterend", row);
        return;
      }
    }
    if (verEl) verEl.textContent = ver;
  }

  async function signOut() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    if (s.user && gasUrl) {
      try {
        await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "manageUser",
            subAction: "SELF_SIGNOUT",
            email: s.user.email,
            deviceId: s.deviceId
          })
        });
      } catch (_) {}
    }
    localStorage.removeItem("admusic_user");
    location.reload();
  }

  /* ==================== SETTINGS: BELL ICON + RED DOT & MODALS ==================== */
  function injectSettingsInfoAndMsgCard() {
    const settingsTabBtn = document.querySelector('.nav-tab[data-tab="settingsTab"]');
    if (settingsTabBtn && !document.getElementById("settingsTabRedDot")) {
      settingsTabBtn.style.position = "relative";
      const tabDot = document.createElement("span");
      tabDot.id = "settingsTabRedDot";
      tabDot.style.cssText = `
        display:none; position:absolute; top:4px; right:6px; width:8px; height:8px;
        border-radius:50%; background:#ef4444; box-shadow:0 0 6px #ef4444;
      `;
      settingsTabBtn.appendChild(tabDot);
    }

    const settingsTab = document.getElementById("settingsTab");
    if (!settingsTab || document.getElementById("settingsInfoAndMsgCard")) return;

    const card = document.createElement("div");
    card.id = "settingsInfoAndMsgCard";
    card.className = "card";
    card.innerHTML = `
      <h3>Notifications & App Info</h3>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.08);">
        <div>
          <strong style="font-size:13px;">Announcements & Messages</strong>
          <div class="muted" style="font-size:11px;">Admin updates aur zaroori notifications dekhein</div>
        </div>
        <button id="settingsMsgBtn" type="button" class="btn-chip" style="position:relative; padding:8px 14px; font-weight:700;">
          🔔 Messages
          <span id="broadcastRedDot" style="
            display:none; position:absolute; top:-4px; right:-4px; width:10px; height:10px;
            border-radius:50%; background:#ef4444; box-shadow:0 0 8px #ef4444; border:1.5px solid #0b1315;
          "></span>
        </button>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding-top:8px;">
        <div>
          <strong style="font-size:13px;">AD Music • Maruthi Technologies</strong>
          <div class="muted" style="font-size:11px;">About, Founder, Copyright & Privacy Policy</div>
        </div>
        <button id="settingsInfoBtn" type="button" class="btn-chip" style="padding:8px 14px; font-weight:700;">
          ℹ️ Info
        </button>
      </div>
    `;

    const adminSec = document.getElementById("adminSection");
    if (adminSec) settingsTab.insertBefore(card, adminSec);
    else settingsTab.appendChild(card);

    document.getElementById("settingsMsgBtn").onclick = showBroadcastModal;
    document.getElementById("settingsInfoBtn").onclick = showAppInfoModal;
    updateBroadcastRedDot();
  }

  function updateBroadcastRedDot() {
    const s = getSafeState();
    const dot = document.getElementById("broadcastRedDot");
    const tabDot = document.getElementById("settingsTabRedDot");
    const b = s.broadcast;
    const hasUnread = Boolean(b && b.id && b.message && localStorage.getItem("admusic_read_broadcast_id") !== b.id);
    if (dot) dot.style.display = hasUnread ? "block" : "none";
    if (tabDot) tabDot.style.display = hasUnread ? "block" : "none";
  }

  function showBroadcastModal() {
    const s = getSafeState();
    const existing = document.getElementById("broadcastModal");
    if (existing) existing.remove();

    const b = s.broadcast;
    if (b && b.id) {
      localStorage.setItem("admusic_read_broadcast_id", b.id);
      updateBroadcastRedDot();
    }

    const timeLabel = b && b.updatedAt
      ? new Date(b.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
      : "";

    const modal = document.createElement("div");
    modal.id = "broadcastModal";
    modal.style.cssText = `
      position:fixed; inset:0; background:rgba(4,9,20,0.88); backdrop-filter:blur(10px);
      z-index:10000; display:flex; align-items:center; justify-content:center; padding:16px;
    `;

    modal.innerHTML = `
      <div style="background:#0c1526; border:1px solid rgba(20,184,166,0.35); border-radius:18px; max-width:410px; width:100%; padding:20px; color:#f8fafc;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h3 style="margin:0; font-size:17px; color:#14b8a6;">📢 Announcements & Messages</h3>
          <button id="closeBcastTop" type="button" style="background:rgba(255,255,255,0.08); border:none; color:#cbd5e1; width:28px; height:28px; border-radius:50%; cursor:pointer;">✕</button>
        </div>

        ${b && b.message ? `
          <div style="background:rgba(20,184,166,0.08); border:1px solid rgba(20,184,166,0.25); border-radius:12px; padding:14px; margin-bottom:16px;">
            <div style="font-size:11px; color:#14b8a6; font-weight:600; margin-bottom:6px;">From AD Music Admin ${timeLabel ? "• " + timeLabel : ""}</div>
            <div style="font-size:13.5px; color:#f1f5f9; line-height:1.6; white-space:pre-wrap;">${b.message}</div>
          </div>
        ` : `
          <div style="text-align:center; padding:24px 12px; color:#94a3b8; font-size:13px;">
            Abhi koi naya message nahi hai.
          </div>
        `}

        <button id="closeBcastBtn" type="button" style="
          width:100%; padding:10px; border-radius:12px; border:none;
          background:linear-gradient(135deg,#14b8a6,#0ea5e9); color:#04101e; font-weight:700; cursor:pointer;
        ">Got It</button>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById("closeBcastTop").onclick = () => modal.remove();
    document.getElementById("closeBcastBtn").onclick = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) modal.remove(); };
  }

  function showAppInfoModal() {
    const existing = document.getElementById("appInfoModal");
    if (existing) existing.remove();

    const ver = getAppVer();
    const modal = document.createElement("div");
    modal.id = "appInfoModal";
    modal.style.cssText = `
      position:fixed; inset:0; background:rgba(4,9,20,0.9); backdrop-filter:blur(10px);
      z-index:10000; display:flex; align-items:center; justify-content:center; padding:16px;
    `;

    modal.innerHTML = `
      <div style="
        background:#0c1526; border:1px solid rgba(20,184,166,0.35); border-radius:18px;
        max-width:440px; width:100%; max-height:86vh; overflow-y:auto; padding:22px; color:#f8fafc;
      ">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="./logo.png" onerror="this.style.display='none'" style="width:38px; height:38px; border-radius:10px;">
            <div>
              <h3 style="margin:0; font-size:18px; color:#14b8a6;">AD Music</h3>
              <div style="font-size:11px; color:#94a3b8;">Version ${ver} • Next-Gen Cloud & Offline Audio Player</div>
            </div>
          </div>
          <button id="closeAppInfoTop" type="button" style="
            background:rgba(255,255,255,0.08); border:none; color:#cbd5e1;
            width:30px; height:30px; border-radius:50%; cursor:pointer; font-size:15px;
          ">✕</button>
        </div>

        <div style="background:rgba(255,255,255,0.04); border-radius:12px; padding:12px; margin-bottom:14px; font-size:13px; line-height:1.75;">
          <div><span style="color:#94a3b8;">Company:</span> <strong style="color:#f8fafc;">Maruthi Technologies</strong></div>
          <div><span style="color:#94a3b8;">Founder & Developer:</span> <strong style="color:#14b8a6;">Amar Singh Tomar</strong></div>
          <div><span style="color:#94a3b8;">Region:</span> India</div>
          <div><span style="color:#94a3b8;">Copyright:</span> © 2026 AD Music • Maruthi Technologies. All Rights Reserved.</div>
        </div>

        <div style="margin-bottom:14px;">
          <h4 style="margin:0 0 6px; font-size:13px; color:#a855f7; text-transform:uppercase; letter-spacing:0.5px;">App Technology & Features</h4>
          <ul style="margin:0; padding-left:18px; font-size:12px; color:#cbd5e1; line-height:1.65;">
            <li>High-speed encrypted cloud streaming with smart on-device offline caching</li>
            <li>Zero-buffer sliding-window preloader for instant track transitions</li>
            <li>10-Band Equalizer & 360° audio visualizer</li>
            <li>Multi-language smart curation & 36 live Indian FM radio stations</li>
          </ul>
        </div>

        <div style="background:rgba(168,85,247,0.08); border:1px solid rgba(168,85,247,0.25); border-radius:12px; padding:12px; margin-bottom:16px;">
          <h4 style="margin:0 0 6px; font-size:13px; color:#e9d5ff;">Privacy Policy & Terms of Use</h4>
          <p style="margin:0 0 8px; font-size:11.5px; color:#cbd5e1; line-height:1.6;">
            <strong>1. Account Security:</strong> AD Music sirf aapka Name, Email address aur ek anonymous Device ID account authentication aur single-device protection ke liye upyog karta hai.
          </p>
          <p style="margin:0 0 8px; font-size:11.5px; color:#cbd5e1; line-height:1.6;">
            <strong>2. On-Device Offline Storage:</strong> Preloaded aur offline tracks sirf aapke device ke local browser storage mein safe rehte hain aur kisi third-party ko share nahi kiye jaate.
          </p>
          <p style="margin:0; font-size:11.5px; color:#cbd5e1; line-height:1.6;">
            <strong>3. Usage Rights:</strong> Yeh application Maruthi Technologies dwara authorized personal streaming ke liye banaya gaya hai. Access code sharing ya unauthorized redistribution mana hai.
          </p>
        </div>

        <button id="closeAppInfoBtn" type="button" style="
          width:100%; padding:11px; border-radius:12px; border:none;
          background:linear-gradient(135deg,#14b8a6,#0ea5e9); color:#04101e;
          font-weight:700; font-size:13px; cursor:pointer;
        ">Close</button>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById("closeAppInfoTop").onclick = () => modal.remove();
    document.getElementById("closeAppInfoBtn").onclick = () => modal.remove();
    modal.onclick = e => { if (e.target === modal) modal.remove(); };
  }

  /* ==================== AUTH, LIBRARY SYNC & SONG UPLOAD ==================== */
  async function handleAuth() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    const email = (document.getElementById("authEmail")?.value || "").trim();
    const name = (document.getElementById("authName")?.value || "").trim();
    const accessCode = (document.getElementById("authCode")?.value || "").trim();
    const errEl = document.getElementById("authError");
    if (errEl) errEl.textContent = "";

    try {
      const res = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "auth",
          email,
          name,
          accessCode,
          deviceId: s.deviceId
        })
      });
      const data = await res.json();
      if (!data.ok) {
        if (errEl) errEl.textContent = data.error || "Sign in failed";
        return;
      }
      s.user = data.user;
      localStorage.setItem("admusic_user", JSON.stringify(data.user));
      document.getElementById("authScreen")?.classList.add("hidden");
      if (typeof renderProfile === "function") renderProfile();
      loadSongs();
    } catch (_) {
      if (errEl) errEl.textContent = "Network error. Check Apps Script URL.";
    }
  }

  function saveSongsCacheSafely(songs) {
    Object.keys(localStorage).forEach(k => {
      if (k.startsWith("admusic_cached_songs_")) localStorage.removeItem(k);
    });
    const compact = (songs || []).map(song => ({
      id: song.id,
      title: song.title,
      artist: song.artist,
      album: typeof cleanAlbumName === "function" ? cleanAlbumName(song.album) : song.album,
      category: song.category,
      language: song.language,
      sourceType: song.sourceType,
      fileId: song.fileId,
      audioUrl: song.sourceType === "CLOUD" ? song.audioUrl : "",
      coverUrl: song.coverUrl
    }));
    try {
      localStorage.setItem("admusic_songs_meta", JSON.stringify(compact));
    } catch (_) {}
  }

  async function loadSongs() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    if (typeof setServerStatus === "function") setServerStatus("WAITING");

    const cached = localStorage.getItem("admusic_songs_meta");
    if (cached) {
      try {
        s.allSongs = JSON.parse(cached);
        if (typeof applyLanguageAndCategoryFilter === "function") {
          applyLanguageAndCategoryFilter(false);
        }
      } catch (_) {}
    }

    if (!s.user || !gasUrl || typeof jsonpRequest !== "function") return;

    try {
      const url = `${gasUrl}?action=getLibrary&email=${encodeURIComponent(s.user.email)}&deviceId=${encodeURIComponent(s.deviceId)}`;
      const data = await jsonpRequest(url);
      if (!data.ok) {
        if (data.error === "DEVICE_MISMATCH") {
          alert("Yeh account kisi aur device par login ho gaya hai.");
          signOut();
        } else if (data.error && data.error.includes("Unauthorized")) {
          signOut();
        }
        return;
      }

      if (data.broadcast) {
        s.broadcast = data.broadcast;
        localStorage.setItem("admusic_last_broadcast", JSON.stringify(data.broadcast));
        updateBroadcastRedDot();
      }

      s.allSongs = (data.songs || []).map(song => {
        const meta = `${song.album || ""} ${song.category || ""} ${song.title || ""}`;
        return {
          ...song,
          language: typeof detectLanguage === "function" ? detectLanguage(meta) : (song.language || "Hindi"),
          category: typeof detectCategory === "function" ? detectCategory(meta) : (song.category || "Bollywood / Hits")
        };
      });

      if (Array.isArray(data.radios) && data.radios.length > 0) {
        const fallbackRadios = typeof DEFAULT_RADIOS !== "undefined" ? DEFAULT_RADIOS : [];
        const sheetRadios = data.radios.filter(r => r.active !== false);
        const sheetUrls = new Set(sheetRadios.map(r => (r.streamUrl || r.url || "").trim()));
        const extraDefaults = fallbackRadios.filter(d => !sheetUrls.has((d.streamUrl || "").trim()));
        s.radios = [...sheetRadios, ...extraDefaults];
      }

      saveSongsCacheSafely(s.allSongs);
      if (typeof setServerStatus === "function") setServerStatus("READY");

      const isFirstTime = !localStorage.getItem("admusic_pref_done");
      if (typeof applyLanguageAndCategoryFilter === "function") {
        applyLanguageAndCategoryFilter(isFirstTime);
      }
      if (!isFirstTime && typeof restoreLastPlayedTrack === "function") {
        restoreLastPlayedTrack();
      }
      if (s.user.role === "ADMIN") loadAdminData();
    } catch (_) {
      if (s.allSongs && s.allSongs.length) {
        if (typeof setServerStatus === "function") setServerStatus("READY");
        const isFirstTime = !localStorage.getItem("admusic_pref_done");
        if (typeof applyLanguageAndCategoryFilter === "function") {
          applyLanguageAndCategoryFilter(isFirstTime);
        }
      }
    }
  }

  async function uploadNewSong() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    const title = (document.getElementById("upTitle")?.value || "").trim();
    const artist = (document.getElementById("upArtist")?.value || "").trim();
    const album = (document.getElementById("upAlbum")?.value || "").trim();
    const file = document.getElementById("upFile")?.files?.[0];
    const statusEl = document.getElementById("uploadStatus");

    if (!title || !file) {
      if (statusEl) statusEl.textContent = "Please enter Title and select an audio file.";
      return;
    }
    if (statusEl) statusEl.textContent = "Encoding & uploading...";

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || "").split(",")[1];
      try {
        const res = await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "uploadSong",
            email: s.user?.email,
            title,
            artist,
            album,
            sourceType: "DRIVE",
            fileName: file.name,
            mimeType: file.type || "audio/webm",
            base64
          })
        });
        const data = await res.json();
        if (statusEl) statusEl.textContent = data.message || data.error;
        if (data.ok) loadSongs();
      } catch (_) {
        if (statusEl) statusEl.textContent = "Upload failed.";
      }
    };
    reader.readAsDataURL(file);
  }

  /* ==================== ADMIN BROADCAST & MODERATION ==================== */
  function injectAdminBroadcastBox() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    const adminSec = document.getElementById("adminSection");
    if (!adminSec || document.getElementById("adminBroadcastBox")) return;

    const box = document.createElement("div");
    box.id = "adminBroadcastBox";
    box.style.cssText = `
      margin:10px 0; padding:12px; border-radius:12px;
      background:rgba(20,184,166,0.08); border:1px solid rgba(20,184,166,0.28);
    `;
    box.innerHTML = `
      <div style="font-size:12px; font-weight:700; color:#14b8a6; margin-bottom:6px;">📢 Broadcast Message to All Users</div>
      <textarea id="adminBroadcastInput" rows="2" placeholder="Sabhi users ke liye message likhein (khaali chhod kar Send dabane se purana message hat jayega)..."
        style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:8px; border:1px solid rgba(255,255,255,0.15);
        background:#060d1a; color:#f8fafc; font-size:12px; margin-bottom:8px; resize:vertical;">${s.broadcast?.message || ""}</textarea>
      <button id="sendBroadcastBtn" type="button" class="btn-primary full-w">Send Broadcast</button>
    `;

    const head = adminSec.querySelector(".admin-head");
    if (head && head.nextSibling) adminSec.insertBefore(box, head.nextSibling);
    else adminSec.prepend(box);

    document.getElementById("sendBroadcastBtn").onclick = async () => {
      const btn = document.getElementById("sendBroadcastBtn");
      const msg = (document.getElementById("adminBroadcastInput")?.value || "").trim();
      btn.disabled = true;
      btn.textContent = "Sending...";
      try {
        const res = await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "sendBroadcast",
            email: s.user?.email,
            message: msg
          })
        });
        const data = await res.json();
        notifyUser(data.message || "Broadcast updated!");
        await loadSongs();
      } catch (_) {
        notifyUser("Broadcast send failed");
      } finally {
        btn.disabled = false;
        btn.textContent = "Send Broadcast";
      }
    };
  }

  async function loadAdminData() {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    if (!s.user || !gasUrl || typeof jsonpRequest !== "function") return;

    injectAdminBroadcastBox();
    try {
      const url = `${gasUrl}?action=getAdminData&email=${encodeURIComponent(s.user.email)}&deviceId=${encodeURIComponent(s.deviceId)}`;
      const data = await jsonpRequest(url);
      if (!data.ok) return;

      const countEl = document.getElementById("pendingCount");
      if (countEl) countEl.textContent = (data.pendingSongs || []).length;

      const pList = document.getElementById("adminPendingList");
      if (pList) {
        pList.innerHTML = (data.pendingSongs || []).map(song => `
          <div class="admin-row">
            <span>${song.title} (${song.uploadedBy})</span>
            <div>
              <button type="button" class="mini-btn" onclick="reviewSong('${song.id}','APPROVE')">✓</button>
              <button type="button" class="mini-btn" onclick="reviewSong('${song.id}','REJECT')">✕</button>
            </div>
          </div>
        `).join("") || `<div class="muted">No pending songs</div>`;
      }

      const cList = document.getElementById("adminCodesList");
      if (cList) {
        cList.innerHTML = (data.codes || []).map(c => `
          <div class="admin-row">
            <span><strong>${c.code}</strong> (${c.role}) • ${c.usedCount}/${c.maxUses} • ${c.status}</span>
            ${c.status === "ACTIVE" ? `<button type="button" class="mini-btn" onclick="revokeCode('${c.code}')">Revoke</button>` : ""}
          </div>
        `).join("");
      }

      const uList = document.getElementById("adminUsersList");
      if (uList) {
        uList.innerHTML = (data.users || []).map(u => `
          <div class="admin-row">
            <div>
              <strong>${u.name}</strong> (${u.role})<br/>
              <span class="muted">${u.email} • ${u.status}</span>
            </div>
            <div class="item-actions">
              <button type="button" class="mini-btn" onclick="resetUserDevice('${u.email}')">Reset Dev</button>
              <button type="button" class="mini-btn" onclick="toggleBlockUser('${u.email}','${u.status === "BLOCKED" ? "ACTIVE" : "BLOCKED"}')">
                ${u.status === "BLOCKED" ? "Unblock" : "Block"}
              </button>
            </div>
          </div>
        `).join("");
      }
    } catch (_) {}
  }

  window.reviewSong = async (songId, decision) => {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "reviewSong", email: s.user?.email, songId, decision })
    });
    loadAdminData();
    loadSongs();
  };

  window.revokeCode = async (code) => {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "manageCode", email: s.user?.email, subAction: "REVOKE", code })
    });
    loadAdminData();
  };

  window.resetUserDevice = async (targetEmail) => {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "manageUser", subAction: "RESET_DEVICE", email: s.user?.email, targetEmail })
    });
    notifyUser(`Device reset for ${targetEmail}`);
    loadAdminData();
  };

  window.toggleBlockUser = async (targetEmail, status) => {
    const s = getSafeState();
    const gasUrl = getBackendUrl();
    await fetch(gasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "manageUser", email: s.user?.email, targetEmail, status })
    });
    notifyUser(`User ${targetEmail} set to ${status}`);
    loadAdminData();
  };

  /* ==================== BINDINGS FOR AUTH, UPLOAD & ADMIN ACTIONS ==================== */
  function bindAdminSettingsEvents() {
    const authBtn = document.getElementById("authSubmitBtn");
    if (authBtn && authBtn.dataset.adminBound !== "1") {
      authBtn.dataset.adminBound = "1";
      authBtn.onclick = handleAuth;
    }

    const resyncBtn = document.getElementById("resyncQuickBtn");
    if (resyncBtn && resyncBtn.dataset.adminBound !== "1") {
      resyncBtn.dataset.adminBound = "1";
      resyncBtn.onclick = loadSongs;
    }

    const uploadBtn = document.getElementById("uploadSongBtn");
    if (uploadBtn && uploadBtn.dataset.adminBound !== "1") {
      uploadBtn.dataset.adminBound = "1";
      uploadBtn.onclick = uploadNewSong;
    }

    const signOutBtn = document.getElementById("signOutBtn");
    if (signOutBtn && signOutBtn.dataset.adminBound !== "1") {
      signOutBtn.dataset.adminBound = "1";
      signOutBtn.onclick = signOut;
    }

    const syncDriveBtn = document.getElementById("syncDriveBtn");
    if (syncDriveBtn && syncDriveBtn.dataset.adminBound !== "1") {
      syncDriveBtn.dataset.adminBound = "1";
      syncDriveBtn.onclick = async () => {
        const s = getSafeState();
        const gasUrl = getBackendUrl();
        const msg = document.getElementById("syncStatusMsg");
        if (msg) msg.textContent = "Syncing .webm & .webp from Drive...";
        const res = await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({ action: "syncDriveFolder", email: s.user?.email })
        });
        const data = await res.json();
        if (msg) msg.textContent = data.message || data.error;
        if (data.ok) loadSongs();
      };
    }

    const genCodeBtn = document.getElementById("genCodeBtn");
    if (genCodeBtn && genCodeBtn.dataset.adminBound !== "1") {
      genCodeBtn.dataset.adminBound = "1";
      genCodeBtn.onclick = async () => {
        const s = getSafeState();
        const gasUrl = getBackendUrl();
        const btn = document.getElementById("genCodeBtn");
        const input = document.getElementById("newCodeInput");
        const role = document.getElementById("newCodeRole")?.value || "USER";
        const finalCode = ((input?.value || "").trim() || ("AD-" + Math.random().toString(36).substring(2, 8).toUpperCase())).toUpperCase();

        btn.disabled = true;
        btn.textContent = "Saving...";
        notifyUser(`Generated: ${finalCode} (1 User Limit)`);

        const cList = document.getElementById("adminCodesList");
        if (cList) {
          cList.insertAdjacentHTML("afterbegin", `
            <div class="admin-row">
              <span><strong>${finalCode}</strong> (${role}) • 0/1 • ACTIVE</span>
              <button type="button" class="mini-btn" onclick="revokeCode('${finalCode}')">Revoke</button>
            </div>
          `);
        }
        if (input) input.value = "";

        try {
          await fetch(gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "manageCode",
              email: s.user?.email,
              subAction: "CREATE",
              code: finalCode,
              role,
              maxUses: 1
            })
          });
        } finally {
          btn.disabled = false;
          btn.textContent = "Generate";
        }
      };
    }
  }

  window.ensureVersionDisplay = ensureVersionDisplay;
  window.injectSettingsInfoAndMsgCard = injectSettingsInfoAndMsgCard;
  window.updateBroadcastRedDot = updateBroadcastRedDot;
  window.showBroadcastModal = showBroadcastModal;
  window.showAppInfoModal = showAppInfoModal;
  window.injectAdminBroadcastBox = injectAdminBroadcastBox;
  window.handleAuth = handleAuth;
  window.loadSongs = loadSongs;
  window.uploadNewSong = uploadNewSong;
  window.loadAdminData = loadAdminData;
  window.signOut = signOut;

  function bootAdminSettings() {
    injectSettingsInfoAndMsgCard();
    ensureVersionDisplay();
    bindAdminSettingsEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootAdminSettings);
  } else {
    bootAdminSettings();
  }
})();
