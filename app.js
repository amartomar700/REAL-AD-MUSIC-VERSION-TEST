(function () {
  const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbwSr-j8h-BR8mgzU2c-9K0yuLokz7qcTAV8uxsW3ih8XLOADPCamdIg6OxIt7sNsZqQ/exec";

  function getDeviceId() {
    let devId = localStorage.getItem("admusic_device_id");
    if (!devId) {
      devId = "DEV-" + Math.random().toString(36).slice(2, 10).toUpperCase() + "-" + Date.now().toString(36).toUpperCase();
      localStorage.setItem("admusic_device_id", devId);
    }
    return devId;
  }

  window.AD_STATE = Object.assign(
    {
      user: JSON.parse(localStorage.getItem("admusic_user") || "null"),
      deviceId: getDeviceId(),
      tracks: [],
      currentTrack: null,
      isPlaying: false,
      volumePercent: 100,
      muted: false
    },
    window.AD_STATE || {}
  );
window.renderLibrary = function(mode) {
  const container = document.getElementById("partialsMount");
  if (!container) return;
  
  // मोड के हिसाब से अलग हेडिंग सेट करना
  const modeTitles = {
    music: "My Music Library",
    radio: "Live Radio Stations",
    podcast: "Podcast Episodes",
    book: "Audiobooks Collection"
  };
  
  const titleText = modeTitles[mode] || "Library";
  container.innerHTML = `<h3>${titleText}</h3><p>Loading ${mode} content...</p>`;
  
  // यहाँ आप संबंधित लोडर या डेटा रेंडरिंग लॉजिक कॉल कर सकते हैं
};
  const mainAudio = new Audio();
  mainAudio.preload = "metadata";
  mainAudio.crossOrigin = "anonymous";
  window.mainAudio = mainAudio;

  function syncVolume(percent) {
    const clamped = Math.max(0, Math.min(200, Number(percent) || 0));
    window.AD_STATE.volumePercent = clamped;
    const norm = Math.min(1, clamped / 100);
    const muted = Boolean(window.AD_STATE.muted);

    mainAudio.muted = muted;
    mainAudio.volume = norm;
  }
  window.syncVolume = syncVolume;

  async function handleAuth() {
    const emailEl = document.getElementById("authEmail");
    const nameEl = document.getElementById("authName");
    const codeEl = document.getElementById("authCode");
    const errEl = document.getElementById("authError");

    const email = (emailEl?.value || "").trim();
    const name = (nameEl?.value || "").trim();
    const accessCode = (codeEl?.value || "").trim();

    if (errEl) errEl.textContent = "";

    try {
      const res = await fetch(GAS_WEBAPP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "auth",
          email,
          name,
          accessCode,
          deviceId: window.AD_STATE.deviceId
        })
      });
      const data = await res.json();
      if (!data.ok) {
        if (errEl) errEl.textContent = data.error || "Sign in failed";
        return;
      }
      window.AD_STATE.user = data.user;
      localStorage.setItem("admusic_user", JSON.stringify(data.user));
      document.getElementById("authScreen")?.classList.add("hidden");
    } catch (err) {
      if (errEl) errEl.textContent = "Auth connection error.";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const authBtn = document.getElementById("authSubmitBtn");
    if (authBtn) authBtn.addEventListener("click", handleAuth);

    if (!window.AD_STATE.user) {
      document.getElementById("authScreen")?.classList.remove("hidden");
    }

    document.querySelectorAll(".top-nav .nav-tab").forEach(btn => {
      btn.addEventListener("click", (e) => {
        document.querySelectorAll(".top-nav .nav-tab").forEach(t => t.classList.remove("active"));
        e.currentTarget.classList.add("active");
      });
    });
  });
})();
document.addEventListener("DOMContentLoaded", () => {
  const mount = document.getElementById("partialsMount");
  const tabs = document.querySelectorAll(".top-nav .nav-tab");

  async function loadPartition(tabName) {
    if (!mount) return;
    try {
      const res = await fetch(`./partials/${tabName}.html`);
      if (!res.ok) throw new Error("Failed to load");
      const html = await res.text();
      mount.innerHTML = html;
      
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, "text/html");
      doc.querySelectorAll("script").forEach(oldScript => {
        const newScript = document.createElement("script");
        Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
        newScript.textContent = oldScript.textContent;
    console.log("Injecting script from partial:", tabName);
document.body.appendChild(newScript);
        oldScript.remove();
      });
    } catch (err) {
      mount.innerHTML = `<p style="padding:20px; text-align:center;">Error loading module.</p>`;
    }
  }

  tabs.forEach(tab => {
    tab.addEventListener("click", (e) => {
      tabs.forEach(t => t.classList.remove("active"));
      e.currentTarget.classList.add("active");
      const targetTab = e.currentTarget.getAttribute("data-tab").replace("Tab", "").toLowerCase();
      loadPartition(targetTab);
    });
  });

  if (tabs.length > 0) {
    const activeTab = document.querySelector(".top-nav .nav-tab.active") || tabs[0];
    const initialModule = activeTab.getAttribute("data-tab").replace("Tab", "").toLowerCase();
    loadPartition(initialModule);
    if (window.renderLibrary) window.renderLibrary(window.AD_STATE?.mode || 'music');
  }
});
window.addEventListener("admusic:mode-change", (e) => {
  const mode = e?.detail?.mode || window.AD_STATE?.mode || "music";
  if (typeof window.renderLibrary === "function") {
    window.renderLibrary(mode);
  }
});
