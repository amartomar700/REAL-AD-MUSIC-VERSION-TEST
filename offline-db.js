/**
 * AD Music PWA — Offline Storage & Cache Engine (offline-db.js)
 * Handles:
 * 1. IndexedDB sliding-window offline audio blob storage (MAX_OFFLINE_SONGS = 45)
 * 2. Manual offline track & album downloads + Cache Storage fallback
 * 3. Audio source resolution, category preloading & upcoming track preloading
 * 4. Offline count updates, single-song delete & full cache clear
 */

(function initAdOfflineDbModule() {
  const DB_NAME = "admusic_offline_db";
  const DB_STORE = "audio_blobs";
  const MAX_OFFLINE_SONGS = 45;
  let preloadBatchToken = 0;

  function getSafeState() {
    if (typeof state === "undefined" || !state) return null;
    if (!(state.offlineIds instanceof Set)) {
      state.offlineIds = new Set(JSON.parse(localStorage.getItem("admusic_offline_ids") || "[]"));
    }
    if (!(state.manualOfflineIds instanceof Set)) {
      state.manualOfflineIds = new Set(JSON.parse(localStorage.getItem("admusic_manual_offline") || "[]"));
    }
    if (!(state.blobCache instanceof Map)) {
      state.blobCache = new Map();
    }
    return state;
  }

  function notifyUser(msg) {
    if (typeof showToast === "function") showToast(msg);
  }

  function refreshReadyBadge() {
    const s = getSafeState();
    if (s && s.serverReady && typeof setServerStatus === "function") {
      setServerStatus("READY");
    }
  }

  function refreshLibraryView() {
    if (typeof renderLibrary === "function") renderLibrary();
  }

  function updateOfflineCount() {
    const s = getSafeState();
    const statEl = document.getElementById("offlineCountStat");
    if (statEl && s) statEl.textContent = s.offlineIds.size;
  }

  function saveManualOfflinePrefs() {
    const s = getSafeState();
    if (!s) return;
    try {
      localStorage.setItem("admusic_manual_offline", JSON.stringify([...s.manualOfflineIds]));
    } catch (_) {}
  }

  /* ==================== INDEXEDDB OPERATIONS ==================== */
  function openOfflineDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveBlobToOfflineDB(keyId, blob) {
    const s = getSafeState();
    if (!s || !keyId || !blob) return false;
    try {
      const db = await openOfflineDB();
      return await new Promise(resolve => {
        const tx = db.transaction(DB_STORE, "readwrite");
        const store = tx.objectStore(DB_STORE);
        const keysReq = store.getAllKeys();
        keysReq.onsuccess = () => {
          const keys = keysReq.result || [];
          if (keys.length >= MAX_OFFLINE_SONGS && !keys.includes(keyId)) {
            const evictKey = keys.find(k => !s.manualOfflineIds.has(k)) || keys[0];
            if (evictKey && evictKey !== keyId) {
              store.delete(evictKey);
              s.offlineIds.delete(evictKey);
              if (s.blobCache.has(evictKey)) {
                URL.revokeObjectURL(s.blobCache.get(evictKey));
                s.blobCache.delete(evictKey);
              }
            }
          }
          store.put(blob, keyId);
        };
        tx.oncomplete = () => {
          s.offlineIds.add(keyId);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          updateOfflineCount();
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      return false;
    }
  }

  async function getBlobFromOfflineDB(keyId) {
    if (!keyId) return null;
    try {
      const db = await openOfflineDB();
      return await new Promise(resolve => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).get(keyId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function deleteFromOfflineDB(keyId, force = false) {
    const s = getSafeState();
    if (!s || !keyId) return false;
    if (!force && s.manualOfflineIds.has(keyId)) return false;
    try {
      const db = await openOfflineDB();
      return await new Promise(resolve => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(keyId);
        tx.oncomplete = () => {
          s.offlineIds.delete(keyId);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          if (s.blobCache.has(keyId)) {
            URL.revokeObjectURL(s.blobCache.get(keyId));
            s.blobCache.delete(keyId);
          }
          updateOfflineCount();
          refreshReadyBadge();
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      return false;
    }
  }

  async function syncOfflineIdsFromDB() {
    const s = getSafeState();
    if (!s) return;
    try {
      const db = await openOfflineDB();
      await new Promise(resolve => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).getAllKeys();
        req.onsuccess = () => {
          s.offlineIds = new Set(req.result || []);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          updateOfflineCount();
          resolve();
        };
        req.onerror = () => resolve();
      });
    } catch (_) {}
  }

  /* ==================== AUDIO SOURCE RESOLUTION & SMART PRELOADING ==================== */
  async function resolveAudioSrc(song) {
    const s = getSafeState();
    if (!s || !song) return "";

    const savedBlob = await getBlobFromOfflineDB(song.id);
    if (savedBlob) {
      s.offlineIds.add(song.id);
      if (s.blobCache.has(song.id)) return s.blobCache.get(song.id);
      const localUrl = URL.createObjectURL(savedBlob);
      s.blobCache.set(song.id, localUrl);
      return localUrl;
    }

    if (s.offlineIds.has(song.id) && "caches" in window) {
      const cache = await caches.open("admusic-offline-v1");
      const match = await cache.match(`/offline-track/${song.id}`);
      if (match) {
        const blob = await match.blob();
        await saveBlobToOfflineDB(song.id, blob);
        return URL.createObjectURL(blob);
      }
    }

    if (s.blobCache.has(song.id)) {
      return s.blobCache.get(song.id);
    }
    if (song.sourceType === "CLOUD" && song.audioUrl) {
      return song.audioUrl;
    }

    const gasUrl = typeof GAS_WEBAPP_URL !== "undefined" ? GAS_WEBAPP_URL : "";
    if (!gasUrl || !s.user || typeof jsonpRequest !== "function") {
      throw new Error("Stream source unavailable");
    }

    const url = `${gasUrl}?action=streamAudio&email=${encodeURIComponent(s.user.email)}&deviceId=${encodeURIComponent(s.deviceId)}&fileId=${encodeURIComponent(song.fileId)}`;
    const data = await jsonpRequest(url);
    if (!data || !data.ok) throw new Error(data?.error || "Stream failed");

    const mime = data.mimeType || "audio/webm";
    const res = await fetch(`data:${mime};base64,${data.base64}`);
    const blob = await res.blob();
    await saveBlobToOfflineDB(song.id, blob);

    const blobUrl = URL.createObjectURL(blob);
    s.blobCache.set(song.id, blobUrl);
    return blobUrl;
  }

  async function autoCacheCategoryAlbums(tracksPerAlbum = 3) {
    const s = getSafeState();
    if (!s || !Array.isArray(s.songs)) return;
    const toggle = document.getElementById("preloadToggle");
    if (toggle && !toggle.checked) return;

    const token = ++preloadBatchToken;
    const albumGroups = {};

    s.songs.forEach(song => {
      const alb = typeof cleanAlbumName === "function" ? cleanAlbumName(song.album) : (song.album || "Singles");
      if (!albumGroups[alb]) albumGroups[alb] = [];
      if (albumGroups[alb].length < tracksPerAlbum) {
        albumGroups[alb].push(song);
      }
    });

    const queue = Object.values(albumGroups).flat();
    for (const song of queue) {
      if (token !== preloadBatchToken) return;
      if (s.offlineIds.has(song.id)) continue;
      try {
        await resolveAudioSrc(song);
        refreshReadyBadge();
        refreshLibraryView();
      } catch (_) {}
    }
  }

  function preloadUpcomingTracks(currentIdx) {
    const s = getSafeState();
    const toggle = document.getElementById("preloadToggle");
    if (!s || !Array.isArray(s.songs) || !s.songs.length) return;
    if (toggle && !toggle.checked) return;

    clearTimeout(window._preloadTimer);
    window._preloadTimer = setTimeout(() => {
      [1, 2, 3].forEach(offset => {
        const nextIdx = (currentIdx + offset) % s.songs.length;
        const nextSong = s.songs[nextIdx];
        if (nextSong && !s.offlineIds.has(nextSong.id)) {
          resolveAudioSrc(nextSong)
            .then(() => {
              refreshReadyBadge();
              refreshLibraryView();
            })
            .catch(() => {});
        }
      });
    }, 1500);
  }

  /* ==================== MANUAL OFFLINE SAVE, ALBUM DOWNLOAD & DELETE ==================== */
  async function saveCurrentOffline() {
    const s = getSafeState();
    if (!s || s.isRadioMode) return;
    const song = s.songs?.[s.currentIndex];
    if (!song) return;

    if (s.manualOfflineIds.has(song.id)) {
      s.manualOfflineIds.delete(song.id);
      saveManualOfflinePrefs();
      await removeOfflineSong(song.id);
      if (typeof updateUtilityStates === "function") updateUtilityStates(song);
      return;
    }

    try {
      s.manualOfflineIds.add(song.id);
      saveManualOfflinePrefs();
      await resolveAudioSrc(song);
      if (typeof updateUtilityStates === "function") updateUtilityStates(song);
      updateOfflineCount();
      refreshLibraryView();
    } catch (_) {}
  }

  async function downloadAlbumOffline(albumName, tracks) {
    const s = getSafeState();
    if (!s || !Array.isArray(tracks)) return;
    notifyUser(`Downloading ${tracks.length} tracks from ${albumName}...`);

    for (const song of tracks) {
      s.manualOfflineIds.add(song.id);
      saveManualOfflinePrefs();
      if (s.offlineIds.has(song.id)) continue;
      try {
        await resolveAudioSrc(song);
      } catch (_) {}
    }

    updateOfflineCount();
    refreshLibraryView();
    notifyUser(`${albumName} saved offline!`);
  }

  async function removeOfflineSong(songId) {
    const s = getSafeState();
    if (!s || !songId) return;
    s.manualOfflineIds.delete(songId);
    saveManualOfflinePrefs();
    await deleteFromOfflineDB(songId, true);
    if ("caches" in window) {
      const cache = await caches.open("admusic-offline-v1");
      await cache.delete(`/offline-track/${songId}`);
    }
    updateOfflineCount();
    refreshLibraryView();
  }

  function bindOfflineCacheEvents() {
    const clearBtn = document.getElementById("clearOfflineBtn");
    if (clearBtn && clearBtn.dataset.offlineBound !== "1") {
      clearBtn.dataset.offlineBound = "1";
      clearBtn.onclick = async () => {
        const s = getSafeState();
        if (!s) return;
        try {
          const db = await openOfflineDB();
          const tx = db.transaction(DB_STORE, "readwrite");
          tx.objectStore(DB_STORE).clear();
        } catch (_) {}

        if ("caches" in window) {
          await caches.delete("admusic-offline-v1");
        }

        s.blobCache.forEach(url => {
          try { URL.revokeObjectURL(url); } catch (_) {}
        });
        s.blobCache.clear();
        s.offlineIds.clear();
        s.manualOfflineIds.clear();
        saveManualOfflinePrefs();
        localStorage.setItem("admusic_offline_ids", "[]");

        updateOfflineCount();
        refreshReadyBadge();
        refreshLibraryView();
        notifyUser("Offline cache cleared");
      };
    }
  }

  window.openOfflineDB = openOfflineDB;
  window.saveBlobToOfflineDB = saveBlobToOfflineDB;
  window.getBlobFromOfflineDB = getBlobFromOfflineDB;
  window.deleteFromOfflineDB = deleteFromOfflineDB;
  window.syncOfflineIdsFromDB = syncOfflineIdsFromDB;
  window.saveManualOfflinePrefs = saveManualOfflinePrefs;
  window.resolveAudioSrc = resolveAudioSrc;
  window.autoCacheCategoryAlbums = autoCacheCategoryAlbums;
  window.preloadUpcomingTracks = preloadUpcomingTracks;
  window.saveCurrentOffline = saveCurrentOffline;
  window.downloadAlbumOffline = downloadAlbumOffline;
  window.removeOfflineSong = removeOfflineSong;
  window.updateOfflineCount = updateOfflineCount;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      syncOfflineIdsFromDB();
      bindOfflineCacheEvents();
    });
  } else {
    syncOfflineIdsFromDB();
    bindOfflineCacheEvents();
  }
})();
