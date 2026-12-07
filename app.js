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
