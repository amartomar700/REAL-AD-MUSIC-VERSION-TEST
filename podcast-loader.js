/**
 * AD Music PWA — Podcast Loader (podcast-loader.js)
 * Fetches audio episodes from a dedicated Google Drive Podcast folder
 * while keeping Music and Radio strictly isolated.
 */
(function () {
  // Apna Podcast Google Drive Folder ID ya full folder link yahan daalein
  const PODCAST_DRIVE_FOLDER_INPUT = "";

  const AUDIO_EXT_RE = /\.(mp3|m4a|ogg|wav|aac|flac|webm|opus)$/i;
  const IMG_EXT_RE = /\.(jpg|jpeg|png|webp|gif)$/i;

  function extractDriveId(input) {
    const raw = String(input || "").trim();
    if (!raw) return "";
    const patterns = [
      /\/folders\/([a-zA-Z0-9_-]{15,})/,
      /\/file\/d\/([a-zA-Z0-9_-]{15,})/,
      /[?&]id=([a-zA-Z0-9_-]{15,})/
    ];
    for (const re of patterns) {
      const m = raw.match(re);
      if (m) return m[1];
    }
    return /^[a-zA-Z0-9_-]{15,60}$/.test(raw) ? raw : "";
  }

  function buildStreamUrl(fileId) {
    if (!fileId) return "";
    const scriptUrl =
      window.APPS_SCRIPT_URL ||
      window.API_URL ||
      localStorage.getItem("ad_music_api_url") ||
      "";
    const email = encodeURIComponent(localStorage.getItem("ad_music_email") || "");
    const devId = encodeURIComponent(localStorage.getItem("ad_music_device_id") || "");

    if (scriptUrl) {
      return `${scriptUrl}?action=streamAudio&fileId=${encodeURIComponent(fileId)}&email=${email}&deviceId=${devId}`;
    }
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
  }

  function parseFolderHtmlForItems(htmlText, defaultShowName) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, "text/html");
    const links = Array.from(doc.querySelectorAll("a[href]"));
    const coversByBase = {};
    const episodes = [];

    links.forEach(a => {
      const href = a.getAttribute("href") || "";
      const label = (a.textContent || "").trim();
      const idMatch = href.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
      if (!idMatch || !label) return;
      const fileId = idMatch[1];
      if (IMG_EXT_RE.test(label)) {
        const key = label.replace(IMG_EXT_RE, "").toLowerCase().trim();
        coversByBase[key] = `https://lh3.googleusercontent.com/d/${fileId}=s600`;
      }
    });

    links.forEach((a, idx) => {
      const href = a.getAttribute("href") || "";
      const label = (a.textContent || "").trim();
      const idMatch = href.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
      if (!idMatch || !label || !AUDIO_EXT_RE.test(label)) return;

      const fileId = idMatch[1];
      const cleanTitle = label.replace(AUDIO_EXT_RE, "").replace(/[_-]+/g, " ").trim();
      const baseKey = label.replace(AUDIO_EXT_RE, "").toLowerCase().trim();

      episodes.push({
        id: `pod_${fileId}_${idx}`,
        title: cleanTitle || `Episode ${idx + 1}`,
        artist: "Podcast",
        album: defaultShowName || "Podcast Series",
        category: "podcast",
        url: buildStreamUrl(fileId),
        artwork: coversByBase[baseKey] || coversByBase.cover || "./radio-thumbs/logo.png",
        raw: { fileId, source: "podcast_drive" }
      });
    });

    return episodes;
  }

  async function loadPodcastEpisodes() {
    const state = window.AD_STATE || {};
    const folderId = extractDriveId(
      window.PODCAST_DRIVE_FOLDER_ID || PODCAST_DRIVE_FOLDER_INPUT || ""
    );

    if (Array.isArray(window.PODCAST_ITEMS) && window.PODCAST_ITEMS.length > 0) {
      state.podcasts = window.PODCAST_ITEMS.map((item, i) => ({
        id: item.id || `pod_custom_${i}`,
        title: item.title || `Episode ${i + 1}`,
        artist: item.artist || "Podcast",
        album: item.album || "Podcast Series",
        category: "podcast",
        url: item.url || buildStreamUrl(extractDriveId(item.fileId || item.driveUrl || "")),
        artwork: item.artwork || "./radio-thumbs/logo.png",
        raw: item
      }));
      return state.podcasts;
    }

    if (!folderId) {
      state.podcasts = [];
      return [];
    }

    try {
      const folderUrl = `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
      const res = await fetch(folderUrl);
      const html = await res.text();
      const parsed = parseFolderHtmlForItems(html, "Podcast Series");
      state.podcasts = parsed;
      return parsed;
    } catch (_) {
      state.podcasts = state.podcasts || [];
      return state.podcasts;
    }
  }

  function playEpisodeAt(index, shouldAutoPlay) {
    const state = window.AD_STATE || {};
    const list = state.podcasts || [];
    if (!list.length) return;

    const safeIdx = ((index % list.length) + list.length) % list.length;
    const ep = list[safeIdx];

    if (typeof window.haltAllPlaybackModes === "function") {
      window.haltAllPlaybackModes("podcast");
    }

    state.mode = "podcast";
    state.currentTrack = null;
    state.currentStation = null;
    state.currentBook = null;
    state.currentPodcast = ep;
    state.queue = list.slice();
    state.queueIndex = safeIdx;

    const titleEl = document.getElementById("playerTrackTitle");
    const subEl = document.getElementById("playerTrackSub");
    const artEl = document.getElementById("playerArtImg");
    const catEl = document.getElementById("playerCategoryPill");

    if (titleEl) titleEl.textContent = ep.title;
    if (subEl) subEl.textContent = `${ep.artist} • ${ep.album}`;
    if (catEl) catEl.textContent = "Podcast • Drive";
    if (artEl && ep.artwork) artEl.src = ep.artwork;

    const audio = document.querySelector("audio");
    if (audio && ep.url && shouldAutoPlay !== false) {
      audio.src = ep.url;
      audio.play().catch(() => {});
    }
  }

  async function activatePodcastMode(shouldAutoPlay) {
    if (typeof window.haltAllPlaybackModes === "function") {
      window.haltAllPlaybackModes("podcast");
    }
    const state = window.AD_STATE || {};
    state.mode = "podcast";
    state.currentTrack = null;
    state.currentStation = null;
    state.currentBook = null;

    const episodes = await loadPodcastEpisodes();
    if (!episodes.length) {
      const titleEl = document.getElementById("playerTrackTitle");
      const subEl = document.getElementById("playerTrackSub");
      if (titleEl) titleEl.textContent = "Podcast Folder Not Configured";
      if (subEl) subEl.textContent = "Add Podcast Drive Folder ID in podcast-loader.js";
      return;
    }

    const startIdx = state.currentPodcast
      ? Math.max(0, episodes.findIndex(e => e.id === state.currentPodcast.id))
      : 0;
    playEpisodeAt(startIdx, shouldAutoPlay !== false);
  }

  window.loadPodcastEpisodes = loadPodcastEpisodes;
  window.activatePodcastMode = activatePodcastMode;
  window.playPodcastEpisode = ep => {
    const list = (window.AD_STATE && window.AD_STATE.podcasts) || [];
    const idx = list.findIndex(x => x.id === ep.id);
    playEpisodeAt(idx >= 0 ? idx : 0, true);
  };
  window.nextPodcastEpisode = () => {
    const state = window.AD_STATE || {};
    playEpisodeAt((state.queueIndex || 0) + 1, true);
  };
  window.prevPodcastEpisode = () => {
    const state = window.AD_STATE || {};
    playEpisodeAt((state.queueIndex || 0) - 1, true);
  };
})();
