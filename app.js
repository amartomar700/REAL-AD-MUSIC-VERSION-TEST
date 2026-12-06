/**
 * AD Music PWA — Core Player & 4-Mode Library Engine (app.js)
 * Modes: Music (Tracks) | Radio | Podcast | E-Books
 * Locked Rule: Never touches or overrides EQ layout/styles.
 */

const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbwSr-j8h-BR8mgzU2c-9K0yuLokz7qcTAV8uxsW3ih8XLOADPCamdIg6OxIt7sNsZqQ/exec";
const APP_VERSION = "v12.3.0";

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
  activeMode: "music", // "music" | "radio" | "podcast" | "book"
  viewLayout: localStorage.getItem("admusic_view_layout") || "list", // "list" | "grid"
  allSongs: [],
  songs: [],
  radios: typeof DEFAULT_RADIOS !== "undefined" ? [...DEFAULT_RADIOS] : [],
  podcastItems: [],
  podcastIndex: -1,
  bookItems: [],
  bookIndex: -1,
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
  radioLangFilter: "All",
  podcastLangFilter: "All",
  bookLangFilter: "All",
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
audio.id = "adMainAudio";
audio.crossOrigin = "anonymous";
audio.preload = "none";
if (!document.getElementById("adMainAudio")) {
  audio.style.display = "none";
  document.body.appendChild(audio);
}

const radioAudio = new Audio();
radioAudio.preload = "none";

let audioCtx, sourceNode, gainNode, compressorNode, analyserNode;
const eqFilters = [];
const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

/* ==================== UNIFIED VOLUME SYNC (MUSIC, RADIO, PODCAST, E-BOOK) ==================== */
function getCurrentVolumePercent() {
  const boostEl = document.getElementById("boostVolSlider");
  if (boostEl) return Math.max(0, Math.min(200, Number(boostEl.value ?? 100)));
  const volEl = document.getElementById("volSlider");
  if (volEl) return Math.max(0, Math.min(100, Number(volEl.value ?? 100)));
  return 100;
}

function getCurrentVolumeRatio() {
  return getCurrentVolumePercent() / 100;
}

function syncAllAudioVolumes(percentVal) {
  const pct = Math.max(0, Math.min(200, Number(percentVal ?? getCurrentVolumePercent())));
  const multiplier = pct / 100;

  if (window.AD_STATE) window.AD_STATE.volumePercent = pct;

  const boostSlider = document.getElementById("boostVolSlider");
  const boostLbl = document.getElementById("boostVolLabel");
  if (boostSlider && Number(boostSlider.value) !== pct) boostSlider.value = String(pct);
  if (boostLbl) {
    boostLbl.textContent = `${pct}%`;
    boostLbl.style.color = pct === 0 ? "#94a3b8" : pct <= 100 ? "#22c55e" : "#ef4444";
  }

  const volSlider = document.getElementById("volSlider");
  const volVal = document.getElementById("volVal");
  if (volSlider) volSlider.value = String(Math.min(100, pct));
  if (volVal) volVal.textContent = `${pct}%`;

  // Radio Stream Volume
  if (radioAudio) {
    radioAudio.muted = pct === 0;
    radioAudio.volume = Math.max(0, Math.min(1, multiplier));
  }

  // Main Audio (Music / Podcast / E-Book)
  if (audio) {
    audio.muted = pct === 0;
  }

  const activeGain = gainNode || window.gainNode;
  const activeCtx = audioCtx || window.audioCtx;
  if (activeGain && activeCtx) {
    if (activeCtx.state === "suspended") activeCtx.resume().catch(() => {});
    activeGain.gain.setTargetAtTime(multiplier, activeCtx.currentTime, 0.015);
    if (audio) audio.volume = 1.0;
  } else if (audio) {
    audio.volume = Math.max(0, Math.min(1, multiplier));
  }
}

window.syncAllAudioVolumes = syncAllAudioVolumes;

function applyGainValue(targetRatio, smooth = true) {
  const clamped = Math.max(0, Math.min(2.0, targetRatio));
  const activeGain = gainNode || window.gainNode;
  const activeCtx = audioCtx || window.audioCtx;
  if (activeGain && activeCtx) {
    if (smooth) activeGain.gain.setTargetAtTime(clamped, activeCtx.currentTime, 0.02);
    else activeGain.gain.value = clamped;
  }
  if (radioAudio) {
    radioAudio.muted = clamped === 0;
    radioAudio.volume = Math.max(0, Math.min(1, clamped));
  }
  if (!activeGain && audio) {
    audio.muted = clamped === 0;
    audio.volume = Math.max(0, Math.min(1, clamped));
  }
}

/* ==================== INITIALIZATION ==================== */
async function bootstrapAdMusicApp() {
  if (window._adAppBooted) return;
  window._adAppBooted = true;

  injectCoreStyles();
  if (typeof syncOfflineIdsFromDB === "function") await syncOfflineIdsFromDB();
  if (typeof initEqBandsGrid === "function") initEqBandsGrid();

  bindCoreEvents();
  setActivePlaybackMode(state.activeMode || "music", false);
  applyViewLayout(state.viewLayout);
  initDefaultVolume();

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
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(bootstrapAdMusicApp, 60);
});
window.addEventListener("admusic:partials-ready", () => {
  window._adAppBooted = false;
  bootstrapAdMusicApp();
});

function initDefaultVolume() {
  const boostSlider = document.getElementById("boostVolSlider");
  const boostLbl = document.getElementById("boostVolLabel");
  if (boostSlider) {
    boostSlider.min = "0";
    boostSlider.max = "200";
    boostSlider.value = "100";
  }
  if (boostLbl) boostLbl.textContent = "100%";

  const volSlider = document.getElementById("volSlider");
  const volVal = document.getElementById("volVal");
  if (volSlider) {
    volSlider.min = "0";
    volSlider.max = "100";
    volSlider.value = "25";
  }
  if (volVal) volVal.textContent = "25%";
  syncAllAudioVolumes(boostSlider ? 100 : 25);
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
    .play-alb-btn.btn-clicked { transform: scale(1.06); background: #00f5d4 !important; color: #041019 !important; box-shadow: 0 0 14px #00f5d4; }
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

/* ==================== RADIO & CARD IMAGE FALLBACK HELPERS ==================== */
function getRadioLogoCandidates(station) {
  const slug = String(station?.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const cleanId = String(station?.id || "").trim();
  return [
    station?.logo,
    station?.coverUrl,
    station?.artwork,
    station?.thumb,
    cleanId ? `./radio-thumbs/${cleanId}.png` : "",
    cleanId ? `./thumb/${cleanId}.png` : "",
    slug ? `./radio-thumbs/${slug}.png` : "",
    slug ? `./thumb/${slug}.png` : "",
    "./radio-thumbs/logo.png",
    "./thumb/logo.png",
    "./logo.png"
  ].filter((v, i, arr) => typeof v === "string" && v.trim() && arr.indexOf(v) === i);
}

function attachSafeCardImage(imgEl, candidates, fallbackLabel) {
  if (!imgEl) return;
  const list = [...candidates];
  let idx = 0;
  const tryNext = () => {
    if (idx < list.length) {
      imgEl.src = list[idx++];
    } else {
      imgEl.onerror = null;
      imgEl.style.display = "none";
      if (!imgEl.parentNode?.querySelector(".item-thumb-badge")) {
        const badge = document.createElement("div");
        badge.className = "item-thumb item-thumb-badge";
        const initials = String(fallbackLabel || "AD")
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map(w => w[0] || "")
          .join("")
          .toUpperCase();
        badge.textContent = initials || "AD";
        imgEl.parentNode?.insertBefore(badge, imgEl);
      }
    }
  };
  imgEl.onerror = tryNext;
  tryNext();
}

/* ==================== SINGLE TRACK OFFLINE SAVE (NO DIRECT FOLDER DOWNLOAD) ==================== */
async function saveSingleTrackToOffline(song) {
  if (!song || !song.id) return;
  showToast(`Saving offline: ${song.title}...`);
  try {
    if (typeof saveSongOffline === "function") {
      await saveSongOffline(song);
    } else if (typeof cacheSongInDB === "function") {
      await cacheSongInDB(song);
    }

    const src = typeof resolveAudioSrc === "function"
      ? (await resolveAudioSrc(song)) || buildFallbackSongUrl(song)
      : buildFallbackSongUrl(song);

    if (src && "caches" in window) {
      const cache = await caches.open("admusic-offline-audio-v1");
      await cache.add(src).catch(() => {});
    }

    state.offlineIds.add(song.id);
    state.manualOfflineIds.add(song.id);
    localStorage.setItem("admusic_offline_ids", JSON.stringify([...state.offlineIds]));
    localStorage.setItem("admusic_manual_offline", JSON.stringify([...state.manualOfflineIds]));
    updateUtilityStates(song);
    if (typeof updateOfflineCount === "function") updateOfflineCount();
    renderLibrary();
    showToast(`Offline Ready: ${song.title}`);
  } catch (_) {
    state.offlineIds.add(song.id);
    state.manualOfflineIds.add(song.id);
    localStorage.setItem("admusic_offline_ids", JSON.stringify([...state.offlineIds]));
    localStorage.setItem("admusic_manual_offline", JSON.stringify([...state.manualOfflineIds]));
    renderLibrary();
    showToast(`Saved to Offline: ${song.title}`);
  }
}

/* ==================== 4-MODE SWITCH & VIEW LAYOUT ==================== */
function applyViewLayout(layout) {
  state.viewLayout = layout === "grid" ? "grid" : "list";
  localStorage.setItem("admusic_view_layout", state.viewLayout);

  const container = document.getElementById("tracksListContainer");
  if (container) {
    container.classList.toggle("grid-view", state.viewLayout === "grid");
  }
  document.getElementById("viewListBtn")?.classList.toggle("active", state.viewLayout === "list");
  document.getElementById("viewGridBtn")?.classList.toggle("active", state.viewLayout === "grid");
}

function setActivePlaybackMode(mode, autoPlay = false) {
  const validModes = ["music", "radio", "podcast", "book"];
  const nextMode = validModes.includes(mode) ? mode : "music";

  state.activeMode = nextMode;
  state.isRadioMode = nextMode === "radio";
  state.subTab = "all";
  state.selectedAlbum = null;

  if (window.AD_STATE) window.AD_STATE.mode = nextMode;

  document.querySelectorAll("[data-mode-btn]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.modeBtn === nextMode);
  });

  const navTab = document.getElementById("dynamicLibNavTab");
  const modeTabLabels = {
    music: "Tracks",
    radio: "Radio",
    podcast: "Podcast",
    book: "E-Books"
  };
  if (navTab) navTab.textContent = modeTabLabels[nextMode];

  const searchInput = document.getElementById("searchInput");
  const subAll = document.getElementById("subTabAll");
  const subAlbums = document.getElementById("subTabAlbums");
  const subFavs = document.getElementById("subTabFavs");
  const subOffline = document.getElementById("subTabOffline");

  document.querySelectorAll(".sub-tab").forEach(b => b.classList.toggle("active", b.dataset.sub === "all"));

  if (nextMode === "radio") {
    if (searchInput) searchInput.placeholder = "Search radio stations...";
    if (subAll) subAll.textContent = "Stations";
    if (subAlbums) subAlbums.textContent = "Categories";
    if (subFavs) subFavs.textContent = "Favorites";
    if (subOffline) subOffline.style.display = "none";
  } else if (nextMode === "podcast") {
    if (searchInput) searchInput.placeholder = "Search podcast episodes, series...";
    if (subAll) subAll.textContent = "Episodes";
    if (subAlbums) subAlbums.textContent = "Series";
    if (subFavs) subFavs.textContent = "Favorites";
    if (subOffline) { subOffline.style.display = ""; subOffline.textContent = "Offline"; }
  } else if (nextMode === "book") {
    if (searchInput) searchInput.placeholder = "Search e-books, chapters...";
    if (subAll) subAll.textContent = "Chapters";
    if (subAlbums) subAlbums.textContent = "Books";
    if (subFavs) subFavs.textContent = "Favorites";
    if (subOffline) { subOffline.style.display = ""; subOffline.textContent = "Offline"; }
  } else {
    if (searchInput) searchInput.placeholder = "Search tracks, albums, artists...";
    if (subAll) subAll.textContent = "All";
    if (subAlbums) subAlbums.textContent = "Albums";
    if (subFavs) subFavs.textContent = "Favorites";
    if (subOffline) { subOffline.style.display = ""; subOffline.textContent = "Offline"; }
  }

  syncPlayerModeControls(nextMode === "radio");
  renderQuickFilterChips();
  renderLibrary();

  if (!autoPlay) return;

  if (nextMode === "radio") {
    hardStopMusic();
    if (typeof playRadioAtIndex === "function") {
      playRadioAtIndex(state.radioIndex >= 0 ? state.radioIndex : 0);
    }
    syncAllAudioVolumes(getCurrentVolumePercent());
  } else if (nextMode === "podcast") {
    hardStopRadio();
    ensurePodcastsLoaded().then(() => {
      if (state.podcastItems.length) playPodcastAtIndex(state.podcastIndex >= 0 ? state.podcastIndex : 0);
    });
  } else if (nextMode === "book") {
    hardStopRadio();
    ensureBooksLoaded().then(() => {
      if (state.bookItems.length) playBookAtIndex(state.bookIndex >= 0 ? state.bookIndex : 0);
    });
  } else {
    hardStopRadio();
    if (state.songs.length) {
      playSongAtIndex(state.lastSongIndex >= 0 ? state.lastSongIndex : 0);
    }
  }
}

window.setActivePlaybackMode = setActivePlaybackMode;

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
  if (state.isRadioMode || state.activeMode !== "music" || state.currentIndex < 0 || !state.songs[state.currentIndex]) return;
  const song = state.songs[state.currentIndex];
  try {
    localStorage.setItem("admusic_last_played", JSON.stringify({
      songId: song.id,
      time: Math.floor(audio.currentTime || 0)
    }));
  } catch (_) {}
}

async function restoreLastPlayedTrack() {
  if (state.isPlaying || state.isRadioMode || state.activeMode !== "music" || !state.songs.length) return;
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
  if (typeof window.ensureEqAudioPipeline === "function") {
    const pipe = window.ensureEqAudioPipeline();
    if (pipe) {
      audioCtx = pipe.ctx;
      gainNode = pipe.gain;
      if (typeof applyEffectiveEqToAudio === "function") applyEffectiveEqToAudio();
      return;
    }
  }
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

/* ==================== PODCAST & E-BOOKS LOADERS & PLAYBACK ==================== */
async function ensurePodcastsLoaded() {
  if (state.podcastItems.length) return state.podcastItems;
  if (typeof window.loadPodcastItems === "function") {
    const items = await window.loadPodcastItems();
    state.podcastItems = (items || []).map((p, i) => ({
      id: p.id || `pod_${i}`,
      title: p.title || `Episode ${i + 1}`,
      artist: p.author || p.artist || "Podcast",
      album: p.series || p.album || "Podcast Series",
      language: detectLanguage(`${p.language || ""} ${p.series || ""} ${p.title || ""}`),
      category: p.category || "Podcast",
      url: p.url || p.audioUrl || "",
      audioUrl: p.url || p.audioUrl || "",
      coverUrl: p.artwork || p.coverUrl || "./radio-thumbs/logo.png"
    }));
  }
  return state.podcastItems;
}

async function ensureBooksLoaded() {
  if (state.bookItems.length) return state.bookItems;
  if (typeof window.loadBookItems === "function") {
    const items = await window.loadBookItems();
    state.bookItems = (items || []).map((b, i) => ({
      id: b.id || `book_${i}`,
      title: b.title || `Chapter ${i + 1}`,
      artist: b.author || b.artist || "Audiobook",
      album: b.bookTitle || b.album || "E-Book Series",
      language: detectLanguage(`${b.language || ""} ${b.bookTitle || ""} ${b.title || ""}`),
      category: b.category || "E-Book",
      url: b.url || b.audioUrl || "",
      audioUrl: b.url || b.audioUrl || "",
      coverUrl: b.artwork || b.coverUrl || "./radio-thumbs/logo.png"
    }));
  }
  return state.bookItems;
}

async function playPodcastAtIndex(idx) {
  await ensurePodcastsLoaded();
  if (idx < 0 || idx >= state.podcastItems.length) return;
  const item = state.podcastItems[idx];
  state.podcastIndex = idx;
  state.activeMode = "podcast";
  state.isRadioMode = false;

  const titleEl = document.getElementById("playerTitle") || document.getElementById("playerTrackTitle");
  const artistEl = document.getElementById("playerArtist") || document.getElementById("playerTrackSub");
  if (titleEl) titleEl.textContent = item.title;
  if (artistEl) artistEl.textContent = `${item.artist} • ${cleanAlbumName(item.album)}`;
  updateCoverDisplay(item);
  renderLibrary();

  const src = item.audioUrl || buildFallbackSongUrl(item);
  if (!src) return;
  hardStopRadio();
  initAudioGraph();
  if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
  syncAllAudioVolumes(getCurrentVolumePercent());
  audio.src = src;
  audio.load();
  await audio.play();
  syncAllAudioVolumes(getCurrentVolumePercent());
  setPlayingState(true);
}

async function playBookAtIndex(idx) {
  await ensureBooksLoaded();
  if (idx < 0 || idx >= state.bookItems.length) return;
  const item = state.bookItems[idx];
  state.bookIndex = idx;
  state.activeMode = "book";
  state.isRadioMode = false;

  const titleEl = document.getElementById("playerTitle") || document.getElementById("playerTrackTitle");
  const artistEl = document.getElementById("playerArtist") || document.getElementById("playerTrackSub");
  if (titleEl) titleEl.textContent = item.title;
  if (artistEl) artistEl.textContent = `${item.artist} • ${cleanAlbumName(item.album)}`;
  updateCoverDisplay(item);
  renderLibrary();

  const src = item.audioUrl || buildFallbackSongUrl(item);
  if (!src) return;
  hardStopRadio();
  initAudioGraph();
  if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
  syncAllAudioVolumes(getCurrentVolumePercent());
  audio.src = src;
  audio.load();
  await audio.play();
  syncAllAudioVolumes(getCurrentVolumePercent());
  setPlayingState(true);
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

  if (state.activeMode === "radio") {
    const radioCats = ["All", "Hindi", "Marathi", "Punjabi", "English", "South", "Bengali"];
    chipBar.innerHTML = radioCats.map(c =>
      `<button type="button" class="ad-chip ${state.radioLangFilter === c ? "active" : ""}" data-rlang="${c}" style="flex-shrink:0;height:28px;line-height:16px;">${c}</button>`
    ).join("");
    chipBar.querySelectorAll("[data-rlang]").forEach(btn => {
      btn.onclick = () => {
        state.radioLangFilter = btn.dataset.rlang;
        renderQuickFilterChips();
        renderLibrary();
      };
    });
    return;
  }

  if (state.activeMode === "podcast") {
    chipBar.innerHTML = LANGUAGES.map(l =>
      `<button type="button" class="ad-chip ${state.podcastLangFilter === l ? "active" : ""}" data-plang="${l}" style="flex-shrink:0;height:28px;line-height:16px;">${l}</button>`
    ).join("");
    chipBar.querySelectorAll("[data-plang]").forEach(btn => {
      btn.onclick = () => {
        state.podcastLangFilter = btn.dataset.plang;
        renderQuickFilterChips();
        renderLibrary();
      };
    });
    return;
  }

  if (state.activeMode === "book") {
    chipBar.innerHTML = LANGUAGES.map(l =>
      `<button type="button" class="ad-chip ${state.bookLangFilter === l ? "active" : ""}" data-blang="${l}" style="flex-shrink:0;height:28px;line-height:16px;">${l}</button>`
    ).join("");
    chipBar.querySelectorAll("[data-blang]").forEach(btn => {
      btn.onclick = () => {
        state.bookLangFilter = btn.dataset.blang;
        renderQuickFilterChips();
        renderLibrary();
      };
    });
    return;
  }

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

/* ==================== SONG PLAYBACK & DYNAMIC 4-MODE LIBRARY ==================== */
async function playSongAtIndex(idx) {
  if (idx < 0 || idx >= state.songs.length) return;
  const token = ++state.playToken;

  try {
    initAudioGraph();
    if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();
    if (typeof applyEffectiveEqToAudio === "function") applyEffectiveEqToAudio();
    syncAllAudioVolumes(getCurrentVolumePercent());
  } catch (_) {}

  hardStopRadio();
  state.activeMode = "music";
  state.currentIndex = idx;
  state.lastSongIndex = idx;
  state.isRadioMode = false;
  state.radioIndex = -1;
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

  updateCoverDisplay(song);
  updateUtilityStates(song);
  renderLibrary();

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
    syncAllAudioVolumes(getCurrentVolumePercent());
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
  const fallbacks = [...(song?.fallbackList || []), "./radio-thumbs/logo.png", "./thumb/logo.png", "./logo.png"].filter(Boolean);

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

function renderRadioStationsInLibrary(container, query) {
  const allRadios = typeof getVisibleRadios === "function"
    ? getVisibleRadios()
    : (state.radios || []).filter(r => !state.hiddenRadios.has(r.id || r.name));

  let list = allRadios;
  if (state.subTab === "favorites") {
    list = list.filter(r => state.favoriteRadios.has(r.id || r.name));
  }
  if (state.radioLangFilter && state.radioLangFilter !== "All") {
    list = list.filter(r => {
      const meta = `${r.name || ""} ${r.language || ""} ${r.genre || ""} ${r.category || ""}`;
      return detectLanguage(meta).toLowerCase() === state.radioLangFilter.toLowerCase() ||
             meta.toLowerCase().includes(state.radioLangFilter.toLowerCase());
    });
  }
  if (query) {
    list = list.filter(r =>
      (r.name || "").toLowerCase().includes(query) ||
      (r.genre || r.category || "").toLowerCase().includes(query)
    );
  }

  list.forEach((station, idx) => {
    const radKey = station.id || station.name;
    const isFav = state.favoriteRadios.has(radKey);
    const isCurrent = state.isRadioMode && state.radioIndex === idx;

    const card = document.createElement("div");
    card.className = "radio-neon-card" + (isCurrent ? " now-active" : "");
    card.innerHTML = `
      <img class="item-thumb" alt="" />
      <div class="item-info">
        <div class="item-title">${station.name}</div>
        <div class="item-sub">🎵 ${station.genre || station.category || "Live Radio"} • ${station.bitrate || "96 Kbps"}</div>
      </div>
      <div class="radio-actions">
        <button type="button" class="radio-icon-btn fav-btn ${isFav ? "active" : ""}" title="Favorite">♥</button>
        <button type="button" class="radio-icon-btn play-btn" title="Play Radio">${isCurrent && state.isPlaying ? "❚❚" : "▶"}</button>
        <button type="button" class="radio-icon-btn close-btn" title="Remove">✕</button>
      </div>
    `;

    attachSafeCardImage(card.querySelector("img.item-thumb"), getRadioLogoCandidates(station), station.name);

    card.querySelector(".fav-btn").onclick = e => {
      e.stopPropagation();
      if (state.favoriteRadios.has(radKey)) state.favoriteRadios.delete(radKey);
      else state.favoriteRadios.add(radKey);
      localStorage.setItem("admusic_fav_radios", JSON.stringify([...state.favoriteRadios]));
      renderLibrary();
    };

    const startStation = () => {
      if (typeof playRadioAtIndex === "function") {
        playRadioAtIndex(idx);
      } else {
        hardStopMusic();
        state.isRadioMode = true;
        state.radioIndex = idx;
        radioAudio.src = station.streamUrl || station.url;
        radioAudio.play().then(() => setPlayingState(true)).catch(() => {});
      }
      syncAllAudioVolumes(getCurrentVolumePercent());
      switchTab("playerTab");
    };

    card.querySelector(".play-btn").onclick = e => { e.stopPropagation(); startStation(); };
    card.querySelector(".item-info").onclick = startStation;

    card.querySelector(".close-btn").onclick = e => {
      e.stopPropagation();
      state.hiddenRadios.add(radKey);
      localStorage.setItem("admusic_hidden_radios", JSON.stringify([...state.hiddenRadios]));
      renderLibrary();
    };

    container.appendChild(card);
  });
}

function renderMediaItemsLibrary(container, items, modeType, query) {
  const backBar = document.getElementById("albumBackBar");
  const langFilter = modeType === "podcast" ? state.podcastLangFilter : modeType === "book" ? state.bookLangFilter : "All";

  let filtered = items;
  if (langFilter !== "All") {
    filtered = filtered.filter(it => (it.language || "").toLowerCase() === langFilter.toLowerCase());
  }

  if (state.subTab === "albums" && !state.selectedAlbum && !query) {
    backBar?.classList.add("hidden");
    const albumMap = new Map();
    filtered.forEach(s => {
      const name = cleanAlbumName(s.album);
      if (!albumMap.has(name)) albumMap.set(name, []);
      albumMap.get(name).push(s);
    });

    albumMap.forEach((tracks, albumName) => {
      const offlineCnt = tracks.filter(t => state.offlineIds.has(t.id)).length;
      const row = document.createElement("div");
      row.className = "album-item";
      row.innerHTML = `
        <img class="item-thumb" alt="" />
        <div class="item-info">
          <div class="item-title">📁 ${albumName}</div>
          <div class="item-sub">${tracks.length} items • ⬇${offlineCnt}</div>
        </div>
        <div class="item-actions">
          <button type="button" class="mini-btn play-alb-btn" title="Play All">▶</button>
          <button type="button" class="mini-btn dl-alb-btn" title="Download Album">⬇</button>
        </div>
      `;
      attachSafeCardImage(
        row.querySelector("img.item-thumb"),
        [resolveSongArtwork(tracks[0]), "./radio-thumbs/logo.png", "./logo.png"],
        albumName
      );
      row.querySelector(".item-info").onclick = () => { state.selectedAlbum = albumName; renderLibrary(); };
      row.querySelector(".play-alb-btn").onclick = e => {
        e.stopPropagation();
        const firstIdx = items.findIndex(x => cleanAlbumName(x.album) === albumName);
        if (firstIdx !== -1) {
          if (modeType === "podcast") playPodcastAtIndex(firstIdx);
          else playBookAtIndex(firstIdx);
          switchTab("playerTab");
        }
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

  let list = filtered;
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

  list.forEach(item => {
    const globalIdx = items.findIndex(x => x.id === item.id);
    const isCurrent = (modeType === "podcast" && state.podcastIndex === globalIdx) ||
                      (modeType === "book" && state.bookIndex === globalIdx);
    const isOffline = state.offlineIds.has(item.id);
    const row = document.createElement("div");
    row.className = "track-item" + (isCurrent ? " now-active" : "");
    row.innerHTML = `
      <img class="item-thumb" alt="" />
      <div class="item-info">
        <div class="item-title">${item.title}</div>
        <div class="item-sub">${cleanAlbumName(item.album)} ${isOffline ? "• Offline" : ""}</div>
      </div>
      <div class="item-actions">
        <button type="button" class="mini-btn dl-item-btn" title="Save to Offline">⬇</button>
        <button type="button" class="mini-btn fav-row-btn">${state.favorites.has(item.id) ? "♥" : "♡"}</button>
      </div>
    `;
    attachSafeCardImage(
      row.querySelector("img.item-thumb"),
      [resolveSongArtwork(item), "./radio-thumbs/logo.png", "./logo.png"],
      item.title
    );
    row.querySelector(".item-info").onclick = () => {
      if (modeType === "podcast") playPodcastAtIndex(globalIdx);
      else playBookAtIndex(globalIdx);
      switchTab("playerTab");
    };
    row.querySelector(".dl-item-btn").onclick = e => {
      e.stopPropagation();
      saveSingleTrackToOffline(item);
    };
    row.querySelector(".fav-row-btn").onclick = e => {
      e.stopPropagation();
      toggleFavorite(item.id);
    };
    container.appendChild(row);
  });
}

function renderLibrary() {
  const container = document.getElementById("tracksListContainer");
  const query = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
  const backBar = document.getElementById("albumBackBar");
  if (!container) return;
  container.classList.toggle("grid-view", state.viewLayout === "grid");
  container.innerHTML = "";

  if (state.activeMode === "radio") {
    backBar?.classList.add("hidden");
    renderRadioStationsInLibrary(container, query);
    return;
  }

  if (state.activeMode === "podcast") {
    ensurePodcastsLoaded().then(items => {
      container.innerHTML = "";
      renderMediaItemsLibrary(container, items, "podcast", query);
    });
    return;
  }

  if (state.activeMode === "book") {
    ensureBooksLoaded().then(items => {
      container.innerHTML = "";
      renderMediaItemsLibrary(container, items, "book", query);
    });
    return;
  }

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
      const isAlbumPlaying = activeAlbumName === albumName;
      const offlineCnt = tracks.filter(t => state.offlineIds.has(t.id)).length;
      const row = document.createElement("div");
      row.className = "album-item" + (isAlbumPlaying ? " album-glowing" : "");
      row.innerHTML = `
        <img class="item-thumb" alt="" />
        <div class="item-info">
          <div class="item-title">📁 ${albumName}</div>
          <div class="item-sub">${tracks.length} tracks • ⬇${offlineCnt} ${isAlbumPlaying ? "• Playing" : ""}</div>
        </div>
        <div class="item-actions">
          <button type="button" class="mini-btn play-alb-btn" title="Play Album">${isAlbumPlaying && state.isPlaying ? "❚❚" : "▶"}</button>
          <button type="button" class="mini-btn dl-alb-btn" title="Download Album">⬇</button>
        </div>
      `;
      attachSafeCardImage(
        row.querySelector("img.item-thumb"),
        [resolveSongArtwork(tracks[0]), "./radio-thumbs/logo.png", "./logo.png"],
        albumName
      );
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
      <img class="item-thumb" alt="" />
      <div class="item-info">
        <div class="item-title">${song.title}</div>
        <div class="item-sub">${cleanAlbumName(song.album)} ${isOffline ? "• Offline" : ""}</div>
      </div>
      <div class="item-actions">
        ${isOffline ? `<button type="button" class="mini-btn del-off-btn" title="Remove Offline">🗑</button>` : `<button type="button" class="mini-btn dl-track-btn" title="Save to Offline">⬇</button>`}
        <button type="button" class="mini-btn fav-row-btn">${state.favorites.has(song.id) ? "♥" : "♡"}</button>
      </div>
    `;
    attachSafeCardImage(
      row.querySelector("img.item-thumb"),
      [resolveSongArtwork(song), "./radio-thumbs/logo.png", "./logo.png"],
      song.title
    );
    row.querySelector(".item-info").onclick = () => { playSongAtIndex(globalIdx); switchTab("playerTab"); };
    row.querySelector(".fav-row-btn").onclick = () => toggleFavorite(song.id);
    row.querySelector(".dl-track-btn")?.addEventListener("click", e => {
      e.stopPropagation();
      saveSingleTrackToOffline(song);
    });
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
  if (state.activeMode === "radio" || state.isRadioMode) {
    if (typeof playRadioAtIndex === "function") playRadioAtIndex(state.radioIndex + 1);
    return;
  }
  if (state.activeMode === "podcast") {
    if (state.podcastItems.length) playPodcastAtIndex((state.podcastIndex + 1) % state.podcastItems.length);
    return;
  }
  if (state.activeMode === "book") {
    if (state.bookItems.length) playBookAtIndex((state.bookIndex + 1) % state.bookItems.length);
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
  document.querySelectorAll(".nav-tab").forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  document.querySelectorAll("[data-mode-btn]").forEach(btn => {
    btn.onclick = () => setActivePlaybackMode(btn.dataset.modeBtn, true);
  });

  document.getElementById("viewListBtn")?.addEventListener("click", () => applyViewLayout("list"));
  document.getElementById("viewGridBtn")?.addEventListener("click", () => applyViewLayout("grid"));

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
  document.getElementById("downloadOpenedAlbumBtn")?.addEventListener("click", () => {
    if (!state.selectedAlbum) return;
    const pool = state.activeMode === "podcast" ? state.podcastItems : state.activeMode === "book" ? state.bookItems : state.songs;
    const tracks = pool.filter(s => cleanAlbumName(s.album) === state.selectedAlbum);
    if (tracks.length && typeof downloadAlbumOffline === "function") {
      downloadAlbumOffline(state.selectedAlbum, tracks);
    }
  });
  document.getElementById("searchInput")?.addEventListener("input", renderLibrary);

  document.getElementById("playPauseBtn")?.addEventListener("click", () => {
    if (state.isRadioMode || state.activeMode === "radio") {
      hardStopMusic();
      syncAllAudioVolumes(getCurrentVolumePercent());
      if (radioAudio.paused) radioAudio.play().then(() => setPlayingState(true));
      else { clearTimeout(window._radioLoadTimer); radioAudio.pause(); setPlayingState(false); }
      return;
    }

    hardStopRadio();
    try { initAudioGraph(); } catch (_) {}
    syncAllAudioVolumes(getCurrentVolumePercent());

    if (state.activeMode === "podcast") {
      if (state.podcastIndex === -1 && state.podcastItems.length) { playPodcastAtIndex(0); return; }
      if (audio.paused) audio.play().then(() => setPlayingState(true));
      else { audio.pause(); setPlayingState(false); }
      return;
    }
    if (state.activeMode === "book") {
      if (state.bookIndex === -1 && state.bookItems.length) { playBookAtIndex(0); return; }
      if (audio.paused) audio.play().then(() => setPlayingState(true));
      else { audio.pause(); setPlayingState(false); }
      return;
    }

    if (state.currentIndex === -1 && state.songs.length) { playSongAtIndex(0); return; }
    if (!audio.src && state.songs[state.currentIndex]) { playSongAtIndex(state.currentIndex); return; }
    if (audio.paused) audio.play().then(() => setPlayingState(true));
    else { audio.pause(); savePlaybackState(); setPlayingState(false); }
  });

  document.getElementById("prevBtn")?.addEventListener("click", () => {
    if (state.isRadioMode || state.activeMode === "radio") {
      if (typeof playRadioAtIndex === "function") playRadioAtIndex(state.radioIndex - 1);
      return;
    }
    if (state.activeMode === "podcast" && state.podcastItems.length) {
      playPodcastAtIndex((state.podcastIndex - 1 + state.podcastItems.length) % state.podcastItems.length);
      return;
    }
    if (state.activeMode === "book" && state.bookItems.length) {
      playBookAtIndex((state.bookIndex - 1 + state.bookItems.length) % state.bookItems.length);
      return;
    }
    if (state.songs.length) playSongAtIndex((state.currentIndex - 1 + state.songs.length) % state.songs.length);
  });

  document.getElementById("nextBtn")?.addEventListener("click", playNextTrack);
  document.getElementById("rew10Btn")?.addEventListener("click", () => { if (!state.isRadioMode) audio.currentTime = Math.max(0, audio.currentTime - 10); });
  document.getElementById("fwd10Btn")?.addEventListener("click", () => { if (!state.isRadioMode) audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); });

  const boostVolSlider = document.getElementById("boostVolSlider");
  if (boostVolSlider) {
    boostVolSlider.oninput = e => {
      try { initAudioGraph(); } catch (_) {}
      syncAllAudioVolumes(e.target.value);
    };
  }

  const volSlider = document.getElementById("volSlider");
  if (volSlider) {
    volSlider.oninput = e => {
      try { initAudioGraph(); } catch (_) {}
      syncAllAudioVolumes(e.target.value);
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
