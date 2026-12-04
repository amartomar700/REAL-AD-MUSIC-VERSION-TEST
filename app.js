/* AD Music — Core Application & Sync Engine (app.js) */
(function () {
  "use strict";

  const AD_LOGO_FALLBACKS = ["thumb/logo.png", "radio-thumbs/logo.png", "logo.png"];

  const state = (window.AD_STATE = Object.assign(
    {
      tracks: [],
      stations: [],
      view: "all",
      search: "",
      activeAlbum: null,
      queue: [],
      queueIndex: -1,
      currentTrack: null,
      currentStation: null,
      mode: "music",
      repeatMode: 0, // 0: off, 1: all, 2: one
      shuffle: false,
      favorites: JSON.parse(localStorage.getItem("ad_music_favs_v1") || "[]"),
      offlineIds: JSON.parse(localStorage.getItem("ad_music_offline_v1") || "[]")
    },
    window.AD_STATE || {}
  ));

  let audioCtx = null;
  let sourceNode = null;
  let gainNode = null;
  let audioEl = null;

  function ensureAudioElement() {
    if (audioEl && document.body.contains(audioEl)) return audioEl;
    let el = document.querySelector("audio");
    if (!el) {
      el = document.createElement("audio");
      el.id = "adAudioPlayer";
      el.preload = "metadata";
      el.crossOrigin = "anonymous";
      document.body.appendChild(el);
    }
    audioEl = el;
    return audioEl;
  }

  function ensureAudioGraph() {
    const el = ensureAudioElement();
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      if (!sourceNode && el.src) {
        try {
          sourceNode = audioCtx.createMediaElementSource(el);
          gainNode = audioCtx.createGain();
          gainNode.gain.value = el.volume ?? 1;
          sourceNode.connect(gainNode);
          gainNode.connect(audioCtx.destination);
          window.audioCtx = audioCtx;
          window.gainNode = gainNode;
        } catch (_) {
          // Fallback if cross-origin or already connected
        }
      }
    } catch (_) {}
  }

  function savePreferences() {
    try {
      localStorage.setItem("ad_music_favs_v1", JSON.stringify(state.favorites || []));
      localStorage.setItem("ad_music_offline_v1", JSON.stringify(state.offlineIds || []));
    } catch (_) {}
  }

  function setImgWithFallback(imgEl, preferredSrc) {
    if (!imgEl) return;
    const list = [preferredSrc, ...AD_LOGO_FALLBACKS]
      .map(s => (s ? String(s).trim() : ""))
      .filter(Boolean);
    const unique = Array.from(new Set(list));
    let idx = 0;

    function tryNext() {
      if (idx >= unique.length) {
        imgEl.style.opacity = "0";
        return;
      }
      imgEl.style.opacity = "1";
      imgEl.src = unique[idx++];
    }

    imgEl.onerror = tryNext;
    tryNext();
  }

  function syncPlayButtonState() {
    const playBtn = document.getElementById("playPauseBtn");
    if (!playBtn) return;
    const el = ensureAudioElement();
    const isPlaying = !el.paused && !!el.src;
    playBtn.classList.toggle("is-playing", isPlaying);

    let logoImg = playBtn.querySelector(".play-ad-ring-logo");
    if (!logoImg) {
      logoImg = document.createElement("img");
      logoImg.className = "play-ad-ring-logo";
      logoImg.alt = "AD";
      setImgWithFallback(logoImg, AD_LOGO_FALLBACKS[0]);
      playBtn.appendChild(logoImg);
    }

    let glyph = playBtn.querySelector(".play-transport-glyph");
    if (!glyph) {
      glyph = document.createElement("span");
      glyph.className = "play-transport-glyph";
      playBtn.appendChild(glyph);
    }
    glyph.textContent = isPlaying ? "❚❚" : "▶";
  }

  function updatePlayerUI({ title, subtitle, artwork, isRadio }) {
    const el = ensureAudioElement();
    const titleNode = document.getElementById("playerTrackTitle");
    const subNode = document.getElementById("playerTrackSub");
    const statusNode = document.getElementById("playerStatusBadge");
    const catNode = document.getElementById("playerCategoryPill");
    const artImg = document.getElementById("playerArtImg");

    if (titleNode && title) titleNode.textContent = title;
    if (subNode && subtitle) subNode.textContent = subtitle;
    if (statusNode) {
      statusNode.textContent = isRadio ? "LIVE" : !el.paused && el.src ? "PLAYING" : "WAITING";
    }
    if (catNode) {
      catNode.textContent = isRadio
        ? "Radio • Live"
        : state.activeAlbum
        ? `${state.activeAlbum} • Album`
        : "All • All";
    }
    if (artImg) {
      setImgWithFallback(artImg, artwork || AD_LOGO_FALLBACKS[0]);
    }
    syncPlayButtonState();
  }

  function normalizeTrack(item, index) {
    if (!item || typeof item !== "object") return null;
    const title = item.title || item.name || item.trackName || item.fileName || `Track ${index + 1}`;
    const artist = item.artist || item.singer || item.channel || "AD Music";
    const album =
      item.album ||
      item.folder ||
      item.folderName ||
      item.category ||
      "General";
    const url =
      item.url ||
      item.audioUrl ||
      item.streamUrl ||
      item.src ||
      item.link ||
      item.downloadUrl ||
      "";
    const artwork =
      item.artwork ||
      item.thumb ||
      item.thumbnail ||
      item.cover ||
      item.image ||
      item.art ||
      "";
    const id = String(item.id ?? `${album}__${title}__${index}`);
    return { id, title, artist, album, url, artwork, raw: item };
  }

  function normalizeStation(item, index) {
    if (!item || typeof item !== "object") return null;
    const name = item.name || item.title || item.stationName || `Station ${index + 1}`;
    const sub = item.genre || item.subtitle || item.language || item.bitrate || "Live Radio";
    const url = item.url || item.streamUrl || item.src || "";
    const artwork =
      item.artwork ||
      item.thumb ||
      item.thumbnail ||
      item.cover ||
      item.image ||
      AD_LOGO_FALLBACKS[0];
    const id = String(item.id ?? `station_${index}`);
    return { id, name, sub, url, artwork, raw: item };
  }

  function extractArrayFromPayload(payload) {
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    if (typeof payload === "string") {
      try {
        return extractArrayFromPayload(JSON.parse(payload));
      } catch (_) {
        return [];
      }
    }
    if (typeof payload === "object") {
      for (const key of ["tracks", "items", "data", "songs", "library", "files", "stations"]) {
        if (Array.isArray(payload[key]) && payload[key].length > 0) {
          return payload[key];
        }
      }
    }
    return [];
  }

  function collectTracksAndStations() {
    const trackSources = [
      window.AD_TRACKS,
      window.tracks,
      window.ALL_TRACKS,
      window.musicTracks,
      window.libraryTracks,
      window.catalogTracks
    ];

    for (const src of trackSources) {
      const arr = extractArrayFromPayload(src);
      if (arr.length > 0) {
        const mapped = arr.map(normalizeTrack).filter(Boolean);
        if (mapped.length > 0) {
          state.tracks = mapped;
          break;
        }
      }
    }

    if (!state.tracks.length) {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i) || "";
        if (!/track|song|music|library|catalog/i.test(key)) continue;
        const arr = extractArrayFromPayload(localStorage.getItem(key));
        if (arr.length > 0 && (arr[0].url || arr[0].audioUrl || arr[0].title || arr[0].name)) {
          const mapped = arr.map(normalizeTrack).filter(Boolean);
          if (mapped.length > 0) {
            state.tracks = mapped;
            break;
          }
        }
      }
    }

    const stationSources = [
      window.AD_STATIONS,
      window.RADIO_STATIONS,
