/**
 * AD Music PWA — Online Book Loader (book-loader.js)
 * Fetches audiobook chapters from a dedicated Google Drive Online Book folder
 * while keeping Music, Radio, and Podcast strictly isolated.
 */
(function () {
  // Apna Online Book Google Drive Folder ID ya full folder link yahan daalein
  const BOOK_DRIVE_FOLDER_INPUT = "";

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

  function parseFolderHtmlForChapters(htmlText, defaultBookName) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, "text/html");
    const links = Array.from(doc.querySelectorAll("a[href]"));
    const coversByBase = {};
    const chapters = [];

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

      chapters.push({
        id: `book_${fileId}_${idx}`,
        title: cleanTitle || `Chapter ${idx + 1}`,
        artist: "Audiobook",
        album: defaultBookName || "Online Book",
        category: "book",
        url: buildStreamUrl(fileId),
        artwork: coversByBase[baseKey] || coversByBase.cover || "./radio-thumbs/logo.png",
        raw: { fileId, source: "book_drive" }
      });
    });

    return chapters;
  }

  async function loadBookChapters() {
    const state = window.AD_STATE || {};
    const folderId = extractDriveId(
      window.BOOK_DRIVE_FOLDER_ID || BOOK_DRIVE_FOLDER_INPUT || ""
    );

    if (Array.isArray(window.BOOK_ITEMS) && window.BOOK_ITEMS.length > 0) {
      state.books = window.BOOK_ITEMS.map((item, i) => ({
        id: item.id || `book_custom_${i}`,
        title: item.title || `Chapter ${i + 1}`,
        artist: item.artist || "Audiobook",
        album: item.album || "Online Book",
        category: "book",
        url: item.url || buildStreamUrl(extractDriveId(item.fileId || item.driveUrl || "")),
        artwork: item.artwork || "./radio-thumbs/logo.png",
        raw: item
      }));
      return state.books;
    }

    if (!folderId) {
      state.books = [];
      return [];
    }

    try {
      const folderUrl = `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`;
      const res = await fetch(folderUrl);
      const html = await res.text();
      const parsed = parseFolderHtmlForChapters(html, "Online Book");
      state.books = parsed;
      return parsed;
    } catch (_) {
      state.books = state.books || [];
      return state.books;
    }
  }

  function playChapterAt(index, shouldAutoPlay) {
    const state = window.AD_STATE || {};
    const list = state.books || [];
    if (!list.length) return;

    const safeIdx = ((index % list.length) + list.length) % list.length;
    const ch = list[safeIdx];

    if (typeof window.haltAllPlaybackModes === "function") {
      window.haltAllPlaybackModes("book");
    }

    state.mode = "book";
    state.currentTrack = null;
    state.currentStation = null;
    state.currentPodcast = null;
    state.currentBook = ch;
    state.queue = list.slice();
    state.queueIndex = safeIdx;

    const titleEl = document.getElementById("playerTrackTitle");
    const subEl = document.getElementById("playerTrackSub");
    const artEl = document.getElementById("playerArtImg");
    const catEl = document.getElementById("playerCategoryPill");

    if (titleEl) titleEl.textContent = ch.title;
    if (subEl) subEl.textContent = `${ch.artist} • ${ch.album}`;
    if (catEl) catEl.textContent = "Online Book • Chapters";
    if (artEl && ch.artwork) artEl.src = ch.artwork;

    const audio = document.querySelector("audio");
    if (audio && ch.url && shouldAutoPlay !== false) {
      audio.src = ch.url;
      audio.play().catch(() => {});
    }
  }

  async function activateBookMode(shouldAutoPlay) {
    if (typeof window.haltAllPlaybackModes === "function") {
      window.haltAllPlaybackModes("book");
    }
    const state = window.AD_STATE || {};
    state.mode = "book";
    state.currentTrack = null;
    state.currentStation = null;
    state.currentPodcast = null;

    const chapters = await loadBookChapters();
    if (!chapters.length) {
      const titleEl = document.getElementById("playerTrackTitle");
      const subEl = document.getElementById("playerTrackSub");
      if (titleEl) titleEl.textContent = "Online Book Folder Not Configured";
      if (subEl) subEl.textContent = "Add Book Drive Folder ID in book-loader.js";
      return;
    }

    const startIdx = state.currentBook
      ? Math.max(0, chapters.findIndex(c => c.id === state.currentBook.id))
      : 0;
    playChapterAt(startIdx, shouldAutoPlay !== false);
  }

  window.loadBookChapters = loadBookChapters;
  window.activateBookMode = activateBookMode;
  window.playBookChapter = ch => {
    const list = (window.AD_STATE && window.AD_STATE.books) || [];
    const idx = list.findIndex(x => x.id === ch.id);
    playChapterAt(idx >= 0 ? idx : 0, true);
  };
  window.nextBookChapter = () => {
    const state = window.AD_STATE || {};
    playChapterAt((state.queueIndex || 0) + 1, true);
  };
  window.prevBookChapter = () => {
    const state = window.AD_STATE || {};
    playChapterAt((state.queueIndex || 0) - 1, true);
  };
})();
