/**
 * AD Music PWA — Clean Core Player & Library Engine (app.js)
 * Modular companions: offline-db.js, radio-engine.js, eq-engine.js,
 * drive-voice.js, admin-settings.js, visualizer.js
 */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbwSr-j8h-BR8mgzU2c-9K0yuLokz7qcTAV8uxsW3ih8XLOADPCamdIg6OxIt7sNsZqQ/exec";
const APP_VERSION = "v11.1.3";

const LANGUAGES = ["All", "Hindi", "Marathi", "Punjabi", "English", "South", "Bengali"];
const CATEGORIES = [
  "All",
  "Bollywood / Hits",
  "90s Retro",
  "Romantic",
  "Party / DJ",
  "Hip-Hop / Pop",
  "8D / Chill / Bhakti"
];

const TAG_LANG_MAP = { HI: "Hindi", MR: "Marathi", PB: "Punjabi", EN: "English", SO: "South", BN: "Bengali" };
const TAG_CAT_MAP = {
  BW: "Bollywood / Hits", "90": "90s Retro", RM: "Romantic",
  DJ: "Party / DJ", HP: "Hip-Hop / Pop", "8D": "8D / Chill / Bhakti", BH: "8D / Chill / Bhakti"
};

const recentAutoDjHistory = [];

function getDeviceId() {
  let devId = localStorage.getItem("admusic_device_id");
  if (!devId) {
    devId = "DEV-" + Math.random().toString(36).slice(2, 10).toUpperCase() + "-" + Date.now().toString(36).toUpperCase();
    localStorage.setItem("admusic_device_id", devId);
  }
  return devId;
}

const state = {
  user: JSON.parse(localStorage.getItem("admusic_user") || "null"),
  deviceId: getDeviceId(),
  allSongs: [],
  songs: [],
  radios: typeof DEFAULT_RADIOS !== "undefined" ? [...DEFAULT_RADIOS] : [],
  broadcast: JSON.parse(localStorage.getItem("admusic_last_broadcast") || "null"),
  currentIndex: -1,
  lastSongIndex: 0,
  isRadioMode: false,
  radioIndex: -1,
  radioSkipCount: 0,
  hiddenRadios: new Set(JSON.parse(localStorage.getItem("admusic_hidden_radios") || "[]")),
  favoriteRadios: new Set(JSON.parse(localStorage.getItem("admusic_fav_radios") || "[]")),
  selectedLang: localStorage.getItem("admusic_lang") || "All",
  selectedCategory: localStorage.getItem("admusic_cat") || "All",
  serverReady: false,
  playToken: 0,
  isPlaying: false,
  shuffle: false,
  loop: false,
  favorites: new Set(JSON.parse(localStorage.getItem("admusic_favs") || "[]")),
  offlineIds: new Set(JSON.parse(localStorage.getItem("admusic_offline_ids") || "[]")),
  manualOfflineIds: new Set(JSON.parse(localStorage.getItem("admusic_manual_offline") || "[]")),
  subTab: "all",
  selectedAlbum: null,
  blobCache: new Map(),
  silenceCounter: 0,
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  acousticGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  activeAcousticMode: "pure",
  bassDb: 0,
  trebleDb: 0,
  crossfadeSec: 0,
  autoBassBoost: false,
  autoDjEnabled: localStorage.getItem("ad_music_autodj") === "1"
};

const audio = new Audio();
audio.crossOrigin = "anonymous";
audio.preload = "none";

const radioAudio = new Audio();
radioAudio.preload = "none";

let audioCtx, sourceNode, gainNode, compressorNode, analyserNode;
const eqFilters = [];
const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

function getCurrentVolumeRatio() {
  const vol = Number(document.getElementById("volSlider")?.value ?? 25);
  return Math.max(0, Math.min(1, vol / 100));
}

function applyGainValue(targetRatio, smooth = true) {
  const clamped = Math.max(0, Math.min(1, targetRatio));
  if (gainNode && audioCtx) {
    if (smooth) gainNode.gain.setTargetAtTime(clamped, audioCtx.currentTime, 0.02);
    else gainNode.gain.value = clamped;
  }
  if (radioAudio) radioAudio.volume = clamped;
}

/* ==================== INITIALIZATION ==================== */
document.addEventListener("DOMContentLoaded", async () => {
  injectCoreStyles();
  if (typeof syncOfflineIdsFromDB === "function") await syncOfflineIdsFromDB();
  if (typeof initEqBandsGrid === "function") initEqBandsGrid();
  syncPlayerModeControls(false);
  bindCoreEvents();
  initDefaultVolume25();

  if (typeof initCircularVisualizer === "function") initCircularVisualizer();
  if (typeof ensureVersionDisplay === "function") ensureVersionDisplay();
  if (typeof injectSettingsInfoAndMsgCard === "function") injectSettingsInfoAndMsgCard();

  const savedAccent = localStorage.getItem("admusic_accent");
  if (savedAccent) setAccentColor(savedAccent);

  if (!state.user) {
    document.getElementById("authScreen")?.classList.remove("hidden");
  } else {
    renderProfile();
    if (typeof loadSongs === "function") loadSongs();
  }
});

function initDefaultVolume25() {
  const volSlider = document.getElementById("volSlider");
  const volVal = document.getElementById("volVal");
  if (volSlider) {
    volSlider.min = "0";
    volSlider.max = "100";
    volSlider.value = "25";
  }
  if (volVal) volVal.textContent = "25%";
  applyGainValue(0.25, false);
}

function injectCoreStyles() {
  if (document.getElementById("adCoreStyles")) return;
  const style = document.createElement("style");
  style.id = "adCoreStyles";
  style.textContent = `
    #toast { top: 64px !important; bottom: auto !important; pointer-events: none !important; z-index: 9999 !important; }
    .album-item { transition: transform 0.18s ease, box-shadow 0.25s ease, border-color 0.25s ease, background 0.25s ease; }
    .album-item:active { transform: scale(0.98); }
    .album-item.album-glowing {
      background: linear-gradient(135deg, rgba(0, 245, 212, 0.16), rgba(168, 85, 247, 0.16)) !important;
      border: 1.5px solid #00f5d4 !important;
      box-shadow: 0 0 18px rgba(0, 245, 212, 0.35), inset 0 0 12px rgba(168, 85, 247, 0.2) !important;
    }
    .play-alb-btn.btn-clicked { transform: scale(1.22); background: #00f5d4 !important; color: #041019 !important; box-shadow: 0 0 14px #00f5d4; }
    .ad-status-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 7px; vertical-align: middle; }
    .ad-dot-live { background: #22c55e; box-shadow: 0 0 8px #22c55e, 0 0 14px #22c55e; animation: adPulseGreen 1.4s infinite ease-out; }
    .ad-dot-connecting { background: #facc15; box-shadow: 0 0 8px #facc15; animation: adBlinkYellow 0.75s infinite alternate ease-in-out; }
    .ad-dot-offline { background: #ef4444; box-shadow: 0 0 8px #ef4444, 0 0 14px #ef4444; animation: adPulseRed 1s infinite ease-in-out; }
    @keyframes adPulseGreen {
      0% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.75); transform: scale(1); }
      70% { box-shadow: 0 0 0 8px rgba(34, 197, 94, 0); transform: scale(1.12); }
      100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); transform: scale(1); }
    }
    @keyframes adBlinkYellow { 0% { opacity: 0.35; transform: scale(0.85); } 100% { opacity: 1; transform: scale(1.15); } }
    @keyframes adPulseRed { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(0.9); } }
    .ad-chip {
      padding: 5px 12px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
      white-space: nowrap; cursor: pointer; background: rgba(255, 255, 255, 0.06);
      color: #cbd5e1; border: 1px solid rgba(255, 255, 255, 0.12); transition: all 0.2s ease;
    }
    .ad-chip.active { background: linear-gradient(135deg, #00f5d4, #0284c7); color: #041019; border-color: #00f5d4; box-shadow: 0 0 12px rgba(0, 245, 212, 0.35); }
  `;
  document.head.appendChild(style);
}

/* ==================== PLAYER MODE & AUDIO GRAPH ==================== */
function syncPlayerModeControls(isRadio) {
  ["loopBtn", "shuffleBtn", "offlineBtn", "rew10Btn", "fwd10Btn"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = isRadio ? "none" : "";
  });

  const boostLine = document.getElementById("boostLine");
  if (boostLine) {
    boostLine.classList.remove("unlocked");
    boostLine.style.display = "none";
  }

  const favBtn = document.getElementById("favBtn");
  if (favBtn) {
    if (isRadio) {
      const list = typeof getVisibleRadios === "function" ? getVisibleRadios() : [];
      const rad = list[state.radioIndex];
      const radKey = rad ? (rad.id || rad.name) : "";
      favBtn.classList.toggle("active-state", Boolean(radKey && state.favoriteRadios.has(radKey)));
    } else {
      const song = state.songs[state.currentIndex];
      favBtn.classList.toggle("active-state", Boolean(song && state.favorites.has(song.id)));
    }
  }
}

function hardStopMusic() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

function hardStopRadio() {
  clearTimeout(window._radioLoadTimer);
  radioAudio.pause();
  radioAudio.removeAttribute("src");
  radioAudio.load();
}

function buildFallbackSongUrl(song) {
  if (!song) return "";
  if (song.audioUrl) return song.audioUrl;
  if (song.url) return song.url;
  const fid = song.fileId || song.driveId || "";
  if (fid && state.user?.email) {
    return `${GAS_WEBAPP_URL}?action=streamAudio&fileId=${encodeURIComponent(fid)}&email=${encodeURIComponent(state.user.email)}&deviceId=${encodeURIComponent(state.deviceId)}`;
  }
  if (fid) {
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fid)}&export=download&confirm=t`;
  }
  return "";
}

function resolveSongArtwork(song) {
  if (!song) return "./radio-thumbs/logo.png";
  const direct = song.coverUrl || song.artwork || song.thumb || song.thumbnail || song.cover || "";
  if (direct) return direct;
  const fid = song.fileId || song.driveId || "";
  if (fid) return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fid)}=s600`;
  return "./radio-thumbs/logo.png";
}

function savePlaybackState() {
  if (state.isRadioMode || state.currentIndex < 0 || !state.songs[state.currentIndex]) return;
  const song = state.songs[state.currentIndex];
  try {
    localStorage.setItem("admusic_last_played", JSON.stringify({
      songId: song.id,
      time: Math.floor(audio.currentTime || 0)
    }));
  } catch (_) {}
}

async function restoreLastPlayedTrack() {
  if (state.isPlaying || state.isRadioMode || !state.songs.length) return;
  const raw = localStorage.getItem("admusic_last_played");
  if (!raw) return;

  try {
    const saved = JSON.parse(raw);
    const idx = state.songs.findIndex(s => s.id === saved.songId);
    if (idx === -1) return;

    const song = state.songs[idx];
    state.currentIndex = idx;
    state.lastSongIndex = idx;
    state.isRadioMode = false;
    if (typeof syncModeSwitchUI === "function") syncModeSwitchUI(false);
    syncPlayerModeControls(false);

    const titleEl = document.getElementById("playerTitle") || document.getElementById("playerTrackTitle");
    const artistEl = document.getElementById("playerArtist") || document.getElementById("playerTrackSub");
    if (titleEl) titleEl.textContent = song.title;
    if (artistEl) artistEl.textContent = `${song.artist} • ${cleanAlbumName(song.album)}`;
    updateCoverDisplay(song);
    updateUtilityStates(song);
    renderLibrary();

    const src = typeof resolveAudioSrc === "function"
      ? (await resolveAudioSrc(song)) || buildFallbackSongUrl(song)
      : buildFallbackSongUrl(song);
    if (state.isPlaying || state.isRadioMode || !src) return;
    audio.src = src;
    audio.addEventListener("loadedmetadata", () => {
      if (saved.time > 0 && saved.time < audio.duration) {
        audio.currentTime = saved.time;
        const seekSlider = document.getElementById("seekSlider");
        if (seekSlider) seekSlider.value = (saved.time / audio.duration) * 100;
        const curEl = document.getElementById("currentTime") || document.getElementById("currentTimeLabel");
        const totEl = document.getElementById("totalTime") || document.getElementById("durationTimeLabel");
        if (curEl) curEl.textContent = formatTime(saved.time);
        if (totEl) totEl.textContent = formatTime(audio.duration);
      }
    }, { once: true });
  } catch (_) {}
}

function initAudioGraph() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  sourceNode = audioCtx.createMediaElementSource(audio);
  gainNode = audioCtx.createGain();
  gainNode.gain.value = getCurrentVolumeRatio();

  compressorNode = audioCtx.createDynamicsCompressor();
  compressorNode.threshold.value = -20;
  compressorNode.knee.value = 18;
  compressorNode.ratio.value = 3;
  compressorNode.attack.value = 0.005;
  compressorNode.release.value = 0.15;

  analyserNode = audioCtx.createAnalyser();
  analyserNode.fftSize = 256;

  let prev = sourceNode;
  EQ_FREQS.forEach((freq, idx) => {
    const f = audioCtx.createBiquadFilter();
    f.type = idx <= 1 ? "lowshelf" : idx >= EQ_FREQS.length - 2 ? "highshelf" : "peaking";
    if (f.type === "peaking") f.Q.value = 1.2;
    f.frequency.value = freq;
    f.gain.value = 0;
    prev.connect(f);
    prev = f;
    eqFilters.push(f);
  });

  prev.connect(compressorNode);
  compressorNode.connect(gainNode);
  gainNode.connect(analyserNode);
  analyserNode.connect(audioCtx.destination);

  if (typeof applyEffectiveEqToAudio === "function") applyEffectiveEqToAudio();
}

function jsonpRequest(url) {
  return new Promise((resolve, reject) => {
    const cbName = "ad_cb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const script = document.createElement("script");
    window[cbName] = data => { delete window[cbName]; script.remove(); resolve(data); };
    script.onerror = () => { delete window[cbName]; script.remove(); reject(new Error("JSONP request failed")); };
    script.src = `${url}&callback=${cbName}`;
    document.body.appendChild(script);
  });
}

async function handleAuth() {
  const emailEl = document.getElementById("authEmail");
  const nameEl = document.getElementById("authName");
  const codeEl = document.getElementById("authCode");
  const errEl = document.getElementById("authError");
  const btnEl = document.getElementById("authSubmitBtn");

  const email = (emailEl?.value || "").trim();
  const name = (nameEl?.value || "").trim();
  const accessCode = (codeEl?.value || "").trim();

  if (errEl) errEl.textContent = "";
  if (!email || !accessCode) {
    if (errEl) errEl.textContent = "Email aur Access Code zaroori hai.";
    return;
  }

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = "Signing in...";
  }

  try {
    const res = await fetch(GAS_WEBAPP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "auth",
        email,
        name,
        accessCode,
        deviceId: state.deviceId
      })
    });
    const data = await res.json();
    if (!data.ok) {
      if (errEl) errEl.textContent = data.error || "Sign in failed";
      return;
    }

    state.user = data.user;
    localStorage.setItem("admusic_user", JSON.stringify(data.user));
    document.getElementById("authScreen")?.classList.add("hidden");
    renderProfile();
    if (typeof loadSongs === "function") loadSongs();
  } catch (_) {
    if (errEl) errEl.textContent = "Network error. Check Apps Script URL.";
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = "Continue";
    }
  }
}

/* ==================== LIBRARY LOADER, FILTERS & RENDER ==================== */
function saveSongsCacheSafely(songs) {
  Object.keys(localStorage).forEach(k => {
    if (k.startsWith("admusic_cached_songs_")) localStorage.removeItem(k);
  });
  const compact = songs.map(s => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    album: cleanAlbumName(s.album),
    category: s.category,
    language: s.language,
    sourceType: s.sourceType,
    fileId: s.fileId,
    audioUrl: s.sourceType === "CLOUD" ? s.audioUrl : "",
    coverUrl: s.coverUrl
  }));
  try {
    localStorage.setItem("admusic_songs_meta", JSON.stringify(compact));
  } catch (_) {}
}

async function loadSongs() {
  if (typeof setServerStatus === "function") setServerStatus("WAITING");

  const cached = localStorage.getItem("admusic_songs_meta");
  if (cached) {
    try {
      state.allSongs = JSON.parse(cached);
      applyLanguageAndCategoryFilter(false);
    } catch (_) {}
  }

  try {
    const url = `${GAS_WEBAPP_URL}?action=getLibrary&email=${encodeURIComponent(state.user.email)}&deviceId=${encodeURIComponent(state.deviceId)}`;
    const data = await jsonpRequest(url);
    if (!data.ok) {
      if (data.error === "DEVICE_MISMATCH") {
        alert("Yeh account kisi aur device par login ho gaya hai.");
        if (typeof signOut === "function") signOut();
      } else if (data.error && data.error.includes("Unauthorized")) {
        if (typeof signOut === "function") signOut();
      }
      return;
    }

    if (data.broadcast) {
      state.broadcast = data.broadcast;
      localStorage.setItem("admusic_last_broadcast", JSON.stringify(data.broadcast));
      if (typeof updateBroadcastRedDot === "function") updateBroadcastRedDot();
    }

    state.allSongs = (data.songs || []).map(s => {
      const meta = `${s.album || ""} ${s.category || ""} ${s.title || ""}`;
      return {
        ...s,
        language: detectLanguage(meta),
        category: detectCategory(meta)
      };
    });

    if (Array.isArray(data.radios) && data.radios.length > 0) {
      const sheetRadios = data.radios.filter(r => r.active !== false);
      const sheetUrls = new Set(sheetRadios.map(r => (r.streamUrl || r.url || "").trim()));
      const extraDefaults = (typeof DEFAULT_RADIOS !== "undefined" ? DEFAULT_RADIOS : []).filter(
        d => !sheetUrls.has((d.streamUrl || "").trim())
      );
      state.radios = [...sheetRadios, ...extraDefaults];
    }

    saveSongsCacheSafely(state.allSongs);
    state.serverReady = true;
    if (typeof setServerStatus === "function") setServerStatus("READY");

    const isFirstTime = !localStorage.getItem("admusic_pref_done");
    applyLanguageAndCategoryFilter(isFirstTime);
    if (!isFirstTime) restoreLastPlayedTrack();
    if (state.user.role === "ADMIN" && typeof loadAdminData === "function") loadAdminData();
  } catch (_) {
    if (state.allSongs.length) {
      state.serverReady = true;
      if (typeof setServerStatus === "function") setServerStatus("READY");
      const isFirstTime = !localStorage.getItem("admusic_pref_done");
      applyLanguageAndCategoryFilter(isFirstTime);
    } else {
      renderLibrary();
    }
  }
}

function parseFolderTag(text) {
  const m = String(text || "").match(/\[([A-Za-z]{2})-([A-Za-z0-9]{2})\]/);
  return m ? { lang: TAG_LANG_MAP[m[1].toUpperCase()] || null, cat: TAG_CAT_MAP[m[2].toUpperCase()] || null } : null;
}

function detectLanguage(text) {
  const parsed = parseFolderTag(text);
  if (parsed?.lang) return parsed.lang;
  const t = (text || "").toLowerCase();
  if (t.includes("marathi") || t.includes("lavani") || t.includes("natya")) return "Marathi";
  if (t.includes("punjabi") || t.includes("bhangra") || t.includes("cina")) return "Punjabi";
  if (t.includes("tamil") || t.includes("telugu") || t.includes("malayalam") || t.includes("kannada") || t.includes("suryan") || t.includes("club fm") || t.includes("ente")) return "South";
  if (t.includes("bangla") || t.includes("bengali") || t.includes("rabindra")) return "Bengali";
  if (t.includes("english") || t.includes("kiss fm") || t.includes("gold fm") || t.includes("pop")) return "English";
  return "Hindi";
}

function detectCategory(text) {
  const parsed = parseFolderTag(text);
  if (parsed?.cat) return parsed.cat;
  const t = (text || "").toLowerCase();
  if (t.includes("90s") || t.includes("retro") || t.includes("old") || t.includes("classic") || t.includes("rafi") || t.includes("kishore") || t.includes("lata")) return "90s Retro";
  if (t.includes("romantic") || t.includes("love") || t.includes("ishq") || t.includes("sad")) return "Romantic";
  if (t.includes("party") || t.includes("dj") || t.includes("remix") || t.includes("dance") || t.includes("club")) return "Party / DJ";
  if (t.includes("hip-hop") || t.includes("hiphop") || t.includes("rap") || t.includes("i-pop")) return "Hip-Hop / Pop";
  if (t.includes("8d") || t.includes("chill") || t.includes("lofi") || t.includes("bhakti") || t.includes("devotional") || t.includes("aarti") || t.includes("mantra") || t.includes("bhajan")) return "8D / Chill / Bhakti";
  return "Bollywood / Hits";
}

function applyLanguageAndCategoryFilter(shouldPrompt = false) {
  const lang = state.selectedLang;
  const cat = state.selectedCategory;

  let filtered = state.allSongs.filter(s => {
    const meta = `${s.title} ${s.artist} ${s.album} ${s.category || ""}`;
    const sLang = s.language || detectLanguage(meta);
    const sCat = s.category || detectCategory(meta);
    const albName = cleanAlbumName(s.album);
    return (lang === "All" || sLang.toLowerCase() === lang.toLowerCase()) &&
           (cat === "All" || sCat.toLowerCase() === cat.toLowerCase() || albName.toLowerCase() === cat.toLowerCase());
  });

  if (!filtered.length && state.allSongs.length) filtered = [...state.allSongs];

  state.songs = [
    ...filtered.filter(s => state.offlineIds.has(s.id)),
    ...filtered.filter(s => !state.offlineIds.has(s.id))
  ];

  if (!state.isPlaying) {
    state.currentIndex = -1;
    state.lastSongIndex = 0;
  }

  renderQuickFilterChips();
  renderLibrary();
  if (typeof renderRadioList === "function") renderRadioList();
  if (state.serverReady && typeof autoCacheCategoryAlbums === "function") autoCacheCategoryAlbums(3);
  if (shouldPrompt) showPreferenceModal();
}

function showPreferenceModal() {
  document.getElementById("adPrefModal")?.remove();
  const albumCats = new Set(CATEGORIES);
  state.allSongs.forEach(s => {
    const alb = cleanAlbumName(s.album);
    if (alb && alb !== "Singles") albumCats.add(alb);
  });

  const modal = document.createElement("div");
  modal.id = "adPrefModal";
  modal.style.cssText = "position:fixed;inset:0;z-index:9500;background:rgba(2,6,23,0.86);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:center;padding:16px;";
  modal.innerHTML = `
    <div style="width:100%;max-width:380px;background:linear-gradient(160deg,#0f172a,#090d16);border:1px solid rgba(0,245,212,0.35);border-radius:22px;padding:20px;box-shadow:0 20px 50px rgba(0,0,0,0.75);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;font-size:16px;color:#f8fafc;">🎵 Choose Language & Mood</h3>
        <span style="font-size:11px;color:#4ade80;">● Ready</span>
      </div>
      <div style="font-size:11px;color:#38bdf8;font-weight:700;margin-bottom:6px;text-transform:uppercase;">1. Language</div>
      <div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:14px;">
        ${LANGUAGES.map(l => `<button type="button" class="ad-chip modal-lang-chip ${state.selectedLang === l ? "active" : ""}" data-val="${l}">${l}</button>`).join("")}
      </div>
      <div style="font-size:11px;color:#a855f7;font-weight:700;margin-bottom:6px;text-transform:uppercase;">2. Category / Folder</div>
      <div style="display:flex;flex-wrap:wrap;gap:7px;margin-bottom:18px;max-height:120px;overflow-y:auto;">
        ${[...albumCats].slice(0, 12).map(c => `<button type="button" class="ad-chip modal-cat-chip ${state.selectedCategory === c ? "active" : ""}" data-val="${c}">${c}</button>`).join("")}
      </div>
      <button type="button" id="applyPrefBtn" style="width:100%;padding:11px;border:none;border-radius:12px;font-weight:700;font-size:14px;cursor:pointer;background:linear-gradient(135deg,#00f5d4,#0284c7);color:#041019;">
        Load Selected (${state.selectedLang} • ${state.selectedCategory})
      </button>
    </div>
  `;
  document.body.appendChild(modal);

  modal.querySelectorAll(".modal-lang-chip").forEach(btn => {
    btn.onclick = () => {
      modal.querySelectorAll(".modal-lang-chip").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedLang = btn.dataset.val;
      document.getElementById("applyPrefBtn").textContent = `Load Selected (${state.selectedLang} • ${state.selectedCategory})`;
    };
  });

  modal.querySelectorAll(".modal-cat-chip").forEach(btn => {
    btn.onclick = () => {
      modal.querySelectorAll(".modal-cat-chip").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.selectedCategory = btn.dataset.val;
      document.getElementById("applyPrefBtn").textContent = `Load Selected (${state.selectedLang} • ${state.selectedCategory})`;
    };
  });

  document.getElementById("applyPrefBtn").onclick = () => {
    localStorage.setItem("admusic_lang", state.selectedLang);
    localStorage.setItem("admusic_cat", state.selectedCategory);
    localStorage.setItem("admusic_pref_done", "1");
    modal.remove();
    applyLanguageAndCategoryFilter(false);
    restoreLastPlayedTrack();
  };
}

function renderQuickFilterChips() {
  const tracksContainer = document.getElementById("tracksListContainer");
  if (!tracksContainer) return;

  let chipBar = document.getElementById("tracksLangChipBar");
  if (!chipBar) {
    chipBar = document.createElement("div");
    chipBar.id = "tracksLangChipBar";
    tracksContainer.parentElement.insertBefore(chipBar, tracksContainer);
  }

  chipBar.style.cssText = "display:flex;flex-wrap:nowrap;align-items:center;gap:8px;overflow-x:auto;overflow-y:hidden;min-height:40px;padding:6px 4px 10px;margin-bottom:4px;flex-shrink:0;scrollbar-width:none;";
  chipBar.innerHTML = LANGUAGES.map(l => `<button type="button" class="ad-chip ${state.selectedLang === l ? "active" : ""}" data-lang="${l}" style="flex-shrink:0;height:28px;line-height:16px;">${l}</button>`).join("") +
    `<button type="button" class="ad-chip" id="moreCatChipBtn" style="flex-shrink:0;height:28px;line-height:16px;border-color:#a855f7;color:#e9d5ff;">⚙ ${state.selectedCategory}</button>`;

  chipBar.querySelectorAll("[data-lang]").forEach(btn => {
    btn.onclick = () => {
      state.selectedLang = btn.dataset.lang;
      localStorage.setItem("admusic_lang", state.selectedLang);
      applyLanguageAndCategoryFilter(false);
    };
  });
  const moreBtn = document.getElementById("moreCatChipBtn");
  if (moreBtn) moreBtn.onclick = showPreferenceModal;
}

/* ==================== SONG PLAYBACK & LIBRARY ==================== */
async function playSongAtIndex(idx) {
  if (idx < 0 || idx >= state.songs.length) return;
  const token = ++state.playToken;

  try {
    initAudioGraph();
    if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
    if (typeof applyEffectiveEqToAudio === "function") applyEffectiveEqToAudio();
    applyGainValue(getCurrentVolumeRatio(), false);
  } catch (_) {}

  if (!state.isRadioMode && state.currentIndex >= 0 && state.currentIndex !== idx) {
    const prevSong = state.songs[state.currentIndex];
    if (prevSong?.id && typeof deleteFromOfflineDB === "function") deleteFromOfflineDB(prevSong.id, false);
  }

  hardStopRadio();
  state.currentIndex = idx;
  state.lastSongIndex = idx;
  state.isRadioMode = false;
  state.radioIndex = -1;
  if (typeof syncModeSwitchUI === "function") syncModeSwitchUI(false);
  syncPlayerModeControls(false);
  audio.crossOrigin = "anonymous";
  state.silenceCounter = 0;

  const song = state.songs[idx];
  const titleEl = document.getElementById("playerTitle") || document.getElementById("playerTrackTitle");
  const artistEl = document.getElementById("playerArtist") || document.getElementById("playerTrackSub");
  if (titleEl) titleEl.textContent = song.title;
  if (artistEl) {
    artistEl.innerHTML = `<span class="ad-status-dot ad-dot-connecting"></span><strong style="color:#facc15;">CONNECTING</strong> • ${cleanAlbumName(song.album)}`;
  }

  const infoBanner = document.getElementById("radioInfoBanner");
  if (infoBanner) infoBanner.style.display = "none";

  updateCoverDisplay(song);
  updateUtilityStates(song);
  renderLibrary();
  if (typeof renderRadioList === "function") renderRadioList();

  try {
    let src = "";
    if (typeof resolveAudioSrc === "function") {
      try {
        src = await resolveAudioSrc(song);
      } catch (_) {
        src = "";
      }
    }
    if (!src) src = buildFallbackSongUrl(song);
    if (!src) throw new Error("No audio stream source");

    if (token !== state.playToken || state.isRadioMode) return;
    audio.src = src;
    audio.load();
    await audio.play();
    if (token !== state.playToken || state.isRadioMode) { hardStopMusic(); return; }
    if (artistEl) {
      artistEl.innerHTML = `<span class="ad-status-dot ad-dot-live"></span><strong style="color:#4ade80;">PLAYER READY</strong> • ${song.artist} • ${cleanAlbumName(song.album)}`;
    }
    setPlayingState(true);
    savePlaybackState();
    if (typeof preloadUpcomingTracks === "function") preloadUpcomingTracks(idx);
  } catch (_) {
    if (token === state.playToken) {
      if (artistEl) artistEl.textContent = `${song.artist} • Tap Play to Retry`;
      setPlayingState(false);
    }
  }
}

function updateCoverDisplay(song) {
  const artSrc = resolveSongArtwork(song);
  const fallbacks = [...(song?.fallbackList || []), "./radio-thumbs/logo.png", "./logo.png"].filter(Boolean);

  const artMainImg = document.getElementById("playerArtImg");
  if (artMainImg) {
    let fbIdx = 0;
    artMainImg.onerror = () => {
      while (fbIdx < fallbacks.length) {
        const nextUrl = fallbacks[fbIdx++];
        if (nextUrl && artMainImg.src !== nextUrl) {
          artMainImg.src = nextUrl;
          return;
        }
      }
    };
    artMainImg.src = artSrc;
  }

  const img = document.getElementById("playerCoverImg");
  const fb = document.getElementById("playerCoverFallback");
  if (!img || !fb) return;
  fb.textContent = (song?.title || "AD").slice(0, 2).toUpperCase();

  if (artSrc) {
    const coverFallbacks = [...(song?.fallbackList || [])];
    img.style.display = "none";
    fb.style.display = "flex";
    img.onload = () => { img.style.display = "block"; fb.style.display = "none"; };
    img.onerror = () => {
      if (coverFallbacks.length) { img.src = coverFallbacks.shift(); return; }
      img.style.display = "none";
      fb.style.display = "flex";
    };
    img.src = artSrc;
  } else {
    img.style.display = "none";
    fb.style.display = "flex";
  }
}

function setPlayingState(playing) {
  state.isPlaying = playing;
  document.getElementById("playPauseBtn")?.classList.toggle("playing", playing);
  if (typeof renderRadioList === "function") renderRadioList();
  renderLibrary();
  if (playing && typeof startVisualizerLoop === "function") startVisualizerLoop();
}

function cleanAlbumName(raw) {
  if (!raw) return "Singles";
  const parts = String(raw).split(/[\\/]/).map(p => p.trim()).filter(Boolean);
  let shortName = [...new Set(parts)].pop() || "Singles";
  shortName = shortName.replace(/\[[A-Za-z]{2}-[A-Za-z0-9]{2}\]\s*/g, "").trim() || "Singles";
  return shortName.length > 24 ? shortName.slice(0, 22) + "…" : shortName;
}

function renderLibrary() {
  const container = document.getElementById("tracksListContainer");
  const query = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
  const backBar = document.getElementById("albumBackBar");
  if (!container) return;
  container.innerHTML = "";

  const currentSong = !state.isRadioMode && state.currentIndex >= 0 ? state.songs[state.currentIndex] : null;
  const activeAlbumName = currentSong ? cleanAlbumName(currentSong.album) : null;

  if (state.subTab === "albums" && !state.selectedAlbum && !query) {
    backBar?.classList.add("hidden");
    const albumMap = new Map();
    state.songs.forEach(s => {
      const name = cleanAlbumName(s.album);
      if (!albumMap.has(name)) albumMap.set(name, []);
      albumMap.get(name).push(s);
    });

    albumMap.forEach((tracks, albumName) => {
      const cover = tracks.find(t => resolveSongArtwork(t)) ? resolveSongArtwork(tracks.find(t => resolveSongArtwork(t))) : "";
      const isAlbumPlaying = activeAlbumName === albumName;
      const offlineCnt = tracks.filter(t => state.offlineIds.has(t.id)).length;
      const row = document.createElement("div");
      row.className = "album-item" + (isAlbumPlaying ? " album-glowing" : "");
      row.innerHTML = `
        <img class="item-thumb" src="${cover}" onerror="this.style.visibility='hidden'" />
        <div class="item-info">
          <div class="item-title">📁 ${albumName}</div>
          <div class="item-sub">${tracks.length} tracks • ⬇${offlineCnt} ${isAlbumPlaying ? "• Playing" : ""}</div>
        </div>
        <div class="item-actions">
          <button type="button" class="mini-btn play-alb-btn" title="Play Album">${isAlbumPlaying && state.isPlaying ? "❚❚" : "▶"}</button>
          <button type="button" class="mini-btn dl-alb-btn" title="Download Album Offline">⬇</button>
        </div>
      `;
      row.querySelector(".item-info").onclick = () => { state.selectedAlbum = albumName; renderLibrary(); };
      const playBtn = row.querySelector(".play-alb-btn");
      playBtn.onclick = e => {
        e.stopPropagation();
        playBtn.classList.add("btn-clicked");
        row.classList.add("album-glowing");
        const firstIdx = state.songs.findIndex(s => cleanAlbumName(s.album) === albumName);
        if (firstIdx !== -1) { playSongAtIndex(firstIdx); switchTab("playerTab"); }
      };
      row.querySelector(".dl-alb-btn").onclick = e => {
        e.stopPropagation();
        if (typeof downloadAlbumOffline === "function") downloadAlbumOffline(albumName, tracks);
      };
      container.appendChild(row);
    });
    return;
  }

  if (state.subTab === "albums" && state.selectedAlbum) {
    backBar?.classList.remove("hidden");
    const albTitle = document.getElementById("activeAlbumTitle");
    if (albTitle) albTitle.textContent = state.selectedAlbum;
  } else {
    backBar?.classList.add("hidden");
  }

  let list = state.songs;
  if (state.subTab === "favorites") list = list.filter(s => state.favorites.has(s.id));
  if (state.subTab === "offline") list = list.filter(s => state.offlineIds.has(s.id));
  if (state.subTab === "albums" && state.selectedAlbum) list = list.filter(s => cleanAlbumName(s.album) === state.selectedAlbum);
  if (query) {
    list = list.filter(s =>
      (s.title || "").toLowerCase().includes(query) ||
      (s.artist || "").toLowerCase().includes(query) ||
      cleanAlbumName(s.album).toLowerCase().includes(query)
    );
  }

  list.forEach(song => {
    const globalIdx = state.songs.findIndex(x => x.id === song.id);
    const isCurrent = !state.isRadioMode && globalIdx === state.currentIndex;
    const isOffline = state.offlineIds.has(song.id);
    const row = document.createElement("div");
    row.className = "track-item" + (isCurrent ? " now-active" : "");
    row.innerHTML = `
      <img class="item-thumb" src="${resolveSongArtwork(song)}" onerror="this.style.visibility='hidden'" />
      <div class="item-info">
        <div class="item-title">${song.title}</div>
        <div class="item-sub">${cleanAlbumName(song.album)} ${isOffline ? "• Ready" : ""}</div>
      </div>
      <div class="item-actions">
        ${isOffline ? `<button type="button" class="mini-btn del-off-btn" title="Remove Offline">🗑</button>` : ""}
        <button type="button" class="mini-btn fav-row-btn">${state.favorites.has(song.id) ? "♥" : "♡"}</button>
      </div>
    `;
    row.querySelector(".item-info").onclick = () => { playSongAtIndex(globalIdx); switchTab("playerTab"); };
    row.querySelector(".fav-row-btn").onclick = () => toggleFavorite(song.id);
    row.querySelector(".del-off-btn")?.addEventListener("click", () => {
      if (typeof removeOfflineSong === "function") removeOfflineSong(song.id);
    });
    container.appendChild(row);
  });
}

function toggleFavorite(songId) {
  if (!songId) return;
  state.favorites.has(songId) ? state.favorites.delete(songId) : state.favorites.add(songId);
  localStorage.setItem("admusic_favs", JSON.stringify([...state.favorites]));
  if (state.songs[state.currentIndex]) updateUtilityStates(state.songs[state.currentIndex]);
  renderLibrary();
}

function updateUtilityStates(song) {
  document.getElementById("favBtn")?.classList.toggle("active-state", state.favorites.has(song.id));
  document.getElementById("offlineBtn")?.classList.toggle("active-state", state.manualOfflineIds.has(song.id) || state.offlineIds.has(song.id));
}

function pickSmartNextSong() {
  if (!Array.isArray(state.songs) || state.songs.length <= 1) return -1;
  const current = state.songs[state.currentIndex];
  if (!current) return (state.currentIndex + 1) % state.songs.length;

  if (current.id) {
    recentAutoDjHistory.push(current.id);
    if (recentAutoDjHistory.length > 6) recentAutoDjHistory.shift();
  }

  const curLang = (current.language || "").toLowerCase();
  const curCat = (current.category || "").toLowerCase();
  const curAlb = cleanAlbumName(current.album).toLowerCase();

  let bestScore = -999;
  let candidates = [];

  state.songs.forEach((s, idx) => {
    if (idx === state.currentIndex) return;
    let score = Math.random() * 2.5;
    if (curLang && (s.language || "").toLowerCase() === curLang) score += 5;
    if (curCat && (s.category || "").toLowerCase() === curCat) score += 4;
    if (curAlb && cleanAlbumName(s.album).toLowerCase() === curAlb) score += 1;
    if (recentAutoDjHistory.includes(s.id)) score -= 12;

    if (score > bestScore) { bestScore = score; candidates = [idx]; }
    else if (Math.abs(score - bestScore) < 0.5) candidates.push(idx);
  });

  return candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : (state.currentIndex + 1) % state.songs.length;
}

function playNextTrack() {
  if (state.isRadioMode) {
    if (typeof playRadioAtIndex === "function") playRadioAtIndex(state.radioIndex + 1);
    return;
  }
  if (!state.songs.length) return;
  if (state.autoDjEnabled && !state.shuffle && state.songs.length > 1) {
    const smartIdx = pickSmartNextSong();
    if (smartIdx !== -1) { playSongAtIndex(smartIdx); return; }
  }
  const next = state.shuffle ? Math.floor(Math.random() * state.songs.length) : (state.currentIndex + 1) % state.songs.length;
  playSongAtIndex(next);
}

/* ==================== CORE EVENT BINDINGS ==================== */
function bindCoreEvents() {
  document.querySelectorAll(".nav-tab").forEach(btn => { btn.onclick = () => switchTab(btn.dataset.tab); });
  document.getElementById("authSubmitBtn")?.addEventListener("click", handleAuth);
  document.querySelectorAll(".sub-tab").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".sub-tab").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state.subTab = btn.dataset.sub;
      state.selectedAlbum = null;
      renderLibrary();
    };
  });

  document.getElementById("backToAlbumsBtn")?.addEventListener("click", () => { state.selectedAlbum = null; renderLibrary(); });
  document.getElementById("searchInput")?.addEventListener("input", renderLibrary);

  const reactorToggle = document.getElementById("modeReactorToggle");
  if (reactorToggle) {
    reactorToggle.onchange = () => {
      if (reactorToggle.checked) {
        hardStopMusic();
        if (typeof playRadioAtIndex === "function") playRadioAtIndex(state.radioIndex >= 0 ? state.radioIndex : 0);
      } else {
        hardStopRadio();
        state.isRadioMode = false;
        syncPlayerModeControls(false);
        const infoBanner = document.getElementById("radioInfoBanner");
        if (infoBanner) infoBanner.style.display = "none";
        if (state.songs.length) {
          playSongAtIndex(state.lastSongIndex >= 0 ? state.lastSongIndex : 0);
        } else {
          if (typeof syncModeSwitchUI === "function") syncModeSwitchUI(false);
          const titleEl = document.getElementById("playerTitle") || document.getElementById("playerTrackTitle");
          const artistEl = document.getElementById("playerArtist") || document.getElementById("playerTrackSub");
          if (titleEl) titleEl.textContent = "Select a Track";
          if (artistEl) artistEl.textContent = "AD Music Library";
          setPlayingState(false);
        }
      }
    };
  }

  document.getElementById("playPauseBtn")?.addEventListener("click", () => {
    if (state.isRadioMode) {
      hardStopMusic();
      if (radioAudio.paused) radioAudio.play().then(() => setPlayingState(true));
      else { clearTimeout(window._radioLoadTimer); radioAudio.pause(); setPlayingState(false); }
      return;
    }

    hardStopRadio();
    if (state.currentIndex === -1 && state.songs.length) { playSongAtIndex(0); return; }
    if (!audio.src && state.songs[state.currentIndex]) { playSongAtIndex(state.currentIndex); return; }
    if (audio.paused) audio.play().then(() => setPlayingState(true));
    else { audio.pause(); savePlaybackState(); setPlayingState(false); }
  });

  document.getElementById("prevBtn")?.addEventListener("click", () => {
    if (state.isRadioMode) { if (typeof playRadioAtIndex === "function") playRadioAtIndex(state.radioIndex - 1); return; }
    if (state.songs.length) playSongAtIndex((state.currentIndex - 1 + state.songs.length) % state.songs.length);
  });

  document.getElementById("nextBtn")?.addEventListener("click", playNextTrack);
  document.getElementById("rew10Btn")?.addEventListener("click", () => { if (!state.isRadioMode) audio.currentTime = Math.max(0, audio.currentTime - 10); });
  document.getElementById("fwd10Btn")?.addEventListener("click", () => { if (!state.isRadioMode) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); });

  document.getElementById("shuffleBtn")?.addEventListener("click", () => {
    if (state.isRadioMode) return;
    state.shuffle = !state.shuffle;
    document.getElementById("shuffleBtn")?.classList.toggle("active-state", state.shuffle);
  });

  document.getElementById("loopBtn")?.addEventListener("click", () => {
    if (state.isRadioMode) return;
    state.loop = !state.loop;
    audio.loop = state.loop;
    document.getElementById("loopBtn")?.classList.toggle("active-state", state.loop);
  });

  document.getElementById("favBtn")?.addEventListener("click", () => {
    if (state.isRadioMode) {
      const list = typeof getVisibleRadios === "function" ? getVisibleRadios() : [];
      const rad = list[state.radioIndex];
      if (rad && typeof toggleFavoriteRadio === "function") toggleFavoriteRadio(rad.id || rad.name);
      return;
    }
    const s = state.songs[state.currentIndex];
    if (s) toggleFavorite(s.id);
  });

  document.getElementById("offlineBtn")?.addEventListener("click", () => { if (typeof saveCurrentOffline === "function") saveCurrentOffline(); });
  document.getElementById("volToggleBtn")?.addEventListener("click", () => {
    syncPlayerModeControls(state.isRadioMode);
    document.getElementById("volumeDrawer")?.classList.toggle("hidden");
  });

  const volSlider = document.getElementById("volSlider");
  if (volSlider) {
    volSlider.oninput = e => {
      const val = Math.max(0, Math.min(100, Number(e.target.value)));
      const lbl = document.getElementById("volVal");
      if (lbl) lbl.textContent = val + "%";
      const ratio = val / 100;
      if (state.isRadioMode) { radioAudio.volume = ratio; return; }
      initAudioGraph();
      applyGainValue(ratio, false);
    };
  }

  const seekSlider = document.getElementById("seekSlider");
  if (seekSlider) {
    seekSlider.oninput = () => { if (!state.isRadioMode && audio.duration) audio.currentTime = (seekSlider.value / 100) * audio.duration; };
  }

  audio.ontimeupdate = () => {
    if (state.isRadioMode) {
      if (seekSlider) seekSlider.value = 100;
      const cur = document.getElementById("currentTime") || document.getElementById("currentTimeLabel");
      const tot = document.getElementById("totalTime") || document.getElementById("durationTimeLabel");
      if (cur) cur.textContent = "LIVE";
      if (tot) tot.textContent = "FM";
      return;
    }
    if (!audio.duration) return;
    if (seekSlider) seekSlider.value = (audio.currentTime / audio.duration) * 100;
    const cur = document.getElementById("currentTime") || document.getElementById("currentTimeLabel");
    const tot = document.getElementById("totalTime") || document.getElementById("durationTimeLabel");
    if (cur) cur.textContent = formatTime(audio.currentTime);
    if (tot) tot.textContent = formatTime(audio.duration);
    if (Math.floor(audio.currentTime) % 3 === 0) savePlaybackState();

    if (document.getElementById("silenceSkipToggle")?.checked && analyserNode && audio.duration - audio.currentTime <= 10) {
      const data = new Uint8Array(analyserNode.frequencyBinCount);
      analyserNode.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;
      if (avg < 2) {
        state.silenceCounter += 0.25;
        if (state.silenceCounter >= 2) { state.silenceCounter = 0; playNextTrack(); }
      } else {
        state.silenceCounter = 0;
      }
    }
  };

  audio.onpause = savePlaybackState;
  audio.onended = () => { if (!state.loop && !state.isRadioMode) playNextTrack(); };
  document.querySelectorAll(".dot").forEach(d => { d.onclick = () => setAccentColor(d.dataset.color); });
}

function switchTab(tabId) {
  document.querySelectorAll(".nav-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-view").forEach(v => v.classList.toggle("active", v.id === tabId));
}

function renderProfile() {
  if (!state.user) return;
  const n = document.getElementById("profName");
  const e = document.getElementById("profEmail");
  const r = document.getElementById("profRoleBadge");
  if (n) n.textContent = state.user.name;
  if (e) e.textContent = state.user.email;
  if (r) r.textContent = state.user.role;
  document.getElementById("adminSection")?.classList.toggle("hidden", state.user.role !== "ADMIN");
  if (typeof updateOfflineCount === "function") updateOfflineCount();
  if (typeof ensureVersionDisplay === "function") ensureVersionDisplay();
}

function setAccentColor(hex) {
  document.documentElement.style.setProperty("--accent", hex);
  localStorage.setItem("admusic_accent", hex);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function showToast(text) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = text;
  t.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add("hidden"), 2200);
}
