(function () {
  const DB_NAME = "admusic_offline_db";
  const DB_STORE = "audio_blobs";

  function getSafeState() {
    if (typeof window.AD_STATE === "undefined" || !window.AD_STATE) {
      window.AD_STATE = { offlineIds: new Set(), manualOfflineIds: new Set(), blobCache: new Map() };
    } else {
      if (!(window.AD_STATE.offlineIds instanceof Set)) {
        window.AD_STATE.offlineIds = new Set(JSON.parse(localStorage.getItem("admusic_offline_ids") || "[]"));
      }
      if (!(window.AD_STATE.manualOfflineIds instanceof Set)) {
        window.AD_STATE.manualOfflineIds = new Set(JSON.parse(localStorage.getItem("admusic_manual_offline") || "[]"));
      }
      if (!(window.AD_STATE.blobCache instanceof Map)) {
        window.AD_STATE.blobCache = new Map();
      }
    }
    return window.AD_STATE;
  }

  function openOfflineDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  async function syncOfflineStorage() {
    const s = getSafeState();
    try {
      const db = await openOfflineDB();
      return new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).getAllKeys();
        req.onsuccess = () => {
          s.offlineIds = new Set(req.result || []);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          resolve(true);
        };
        req.onerror = () => resolve(false);
      });
    } catch (err) {
      return false;
    }
  }

  async function saveBlobOffline(songId, blob) {
    const s = getSafeState();
    if (!songId || !blob) return false;
    try {
      const db = await openOfflineDB();
      return new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        const store = tx.objectStore(DB_STORE);
        store.put(blob, songId);
        tx.oncomplete = () => {
          s.offlineIds.add(songId);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      });
    } catch (err) {
      return false;
    }
  }

  async function getBlobOffline(songId) {
    if (!songId) return null;
    try {
      const db = await openOfflineDB();
      return new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, "readonly");
        const req = tx.objectStore(DB_STORE).get(songId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (err) {
      return null;
    }
  }

  async function removeBlobOffline(songId) {
    const s = getSafeState();
    if (!songId) return false;
    try {
      const db = await openOfflineDB();
      return new Promise((resolve) => {
        const tx = db.transaction(DB_STORE, "readwrite");
        tx.objectStore(DB_STORE).delete(songId);
        tx.oncomplete = () => {
          s.offlineIds.delete(songId);
          localStorage.setItem("admusic_offline_ids", JSON.stringify([...s.offlineIds]));
          if (s.blobCache.has(songId)) {
            URL.revokeObjectURL(s.blobCache.get(songId));
            s.blobCache.delete(songId);
          }
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      });
    } catch (err) {
      return false;
    }
  }

  window.AD_OFFLINE_MODULE = {
    syncOfflineStorage,
    saveBlobOffline,
    getBlobOffline,
    removeBlobOffline
  };

  syncOfflineStorage();
})();
