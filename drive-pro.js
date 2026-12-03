/* ==================== AD DRIVE PRO (CAR MODE + SYNCED VOLUME/BOOST + FULL-SCREEN WAVE) ==================== */
(function initAdDrivePro() {
  let driveWaveCanvas, driveWaveCtx, driveWaveAnimId, driveWavePulse = 0, driveWavePhase = 0;

  if (!document.getElementById("adDriveProStyles")) {
    const st = document.createElement("style");
    st.id = "adDriveProStyles";
    st.textContent = `
      #adDriveModeOverlay {
        position: fixed;
        inset: 0;
        z-index: 99995;
        background: radial-gradient(circle at top, #1e1035 0%, #090712 85%);
        display: none;
        flex-direction: column;
        justify-content: space-between;
        padding: 22px 18px 28px;
        color: #fff;
        overflow-y: auto;
      }
      #adDriveModeOverlay.open {
        display: flex;
      }
      #driveFullScreenWaveCanvas {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        pointer-events: none;
        z-index: 0;
        opacity: 0;
        transition: opacity 0.25s ease;
      }
      #driveFullScreenWaveCanvas.active {
        opacity: 1;
      }
      #adDriveModeOverlay > *:not(#driveFullScreenWaveCanvas) {
        position: relative;
        z-index: 1;
      }
      .drive-top-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .drive-badge {
        padding: 7px 13px;
        border-radius: 999px;
        background: rgba(6, 182, 212, 0.18);
        border: 1px solid rgba(56, 189, 248, 0.5);
        color: #7dd3fc;
        font-size: 12.5px;
        font-weight: 700;
      }
      .drive-exit-btn {
        padding: 9px 16px;
        border-radius: 12px;
        border: 1px solid rgba(244, 63, 94, 0.6);
        background: rgba(244, 63, 94, 0.22);
        color: #fecdd3;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .drive-mode-switch {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 14px;
      }
      .drive-source-btn {
        height: 54px;
        border-radius: 16px;
        border: 1px solid rgba(192, 132, 252, 0.35);
        background: rgba(255, 255, 255, 0.06);
        color: #cbd5e1;
        font-size: 16px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .drive-source-btn.active {
        background: linear-gradient(135deg, #9333ea, #06b6d4);
        color: #fff;
        border-color: #f3e8ff;
        box-shadow: 0 0 18px rgba(168, 85, 247, 0.65);
      }
      .drive-track-box {
        text-align: center;
        padding: 12px 10px;
      }
      .drive-track-title {
        font-size: 26px;
        font-weight: 800;
        color: #f3e8ff;
        line-height: 1.3;
        margin-bottom: 8px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .drive-track-sub {
        font-size: 15px;
        color: #38bdf8;
        font-weight: 600;
      }
      .drive-controls-grid {
        display: grid;
        grid-template-columns: 1fr 1.25fr 1fr;
        gap: 14px;
        align-items: center;
        margin: 8px 0;
      }
      .drive-big-btn {
        height: 96px;
        border-radius: 24px;
        border: 1px solid rgba(192, 132, 252, 0.45);
        background: rgba(147, 51, 234, 0.2);
        color: #fff;
        font-size: 28px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
      }
      .drive-big-btn:active {
        transform: scale(0.95);
      }
      .drive-big-btn span {
        font-size: 12px;
        color: #d8b4fe;
      }
      .drive-big-btn.play-main {
        height: 112px;
        background: linear-gradient(135deg, #9333ea, #0284c7);
        border-color: #f3e8ff;
        box-shadow: 0 0 28px rgba(168, 85, 247, 0.65);
        font-size: 34px;
      }
      #driveVolCloneBox {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(56, 189, 248, 0.35);
        border-radius: 18px;
        padding: 12px 16px;
        margin: 4px 0;
      }
      #driveVolCloneBox input[type="range"] {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.14);
        cursor: pointer;
      }
      #driveCloneVolSlider {
        height: 10px;
        accent-color: #00f5d4;
      }
      #driveCloneBoostSlider {
        height: 9px;
        accent-color: #f97316;
      }
      #driveVolCloneBox input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: #ffffff;
        border: 3px solid #00f5d4;
        box-shadow: 0 0 12px rgba(0, 245, 212, 0.75);
        cursor: pointer;
      }
      #driveCloneBoostSlider::-webkit-slider-thumb {
        border-color: #f97316 !important;
        box-shadow: 0 0 12px rgba(249, 115, 22, 0.8) !important;
      }
    `;
    document.head.appendChild(st);
  }

  function resizeDriveWave() {
    if (!driveWaveCanvas) return;
    driveWaveCanvas.width = window.innerWidth;
    driveWaveCanvas.height = window.innerHeight;
  }

  function ensureDriveFullScreenWave() {
    const ov = document.getElementById("adDriveModeOverlay");
    if (!ov) return;

    driveWaveCanvas = document.getElementById("driveFullScreenWaveCanvas");
    if (!driveWaveCanvas) {
      driveWaveCanvas = document.createElement("canvas");
      driveWaveCanvas.id = "driveFullScreenWaveCanvas";
      ov.prepend(driveWaveCanvas);
    }
    driveWaveCtx = driveWaveCanvas.getContext("2d");
    resizeDriveWave();
    window.removeEventListener("resize", resizeDriveWave);
    window.addEventListener("resize", resizeDriveWave);
  }

  function triggerDriveVolumeWave(volPercent = 50, isBoost = false) {
    ensureDriveFullScreenWave();
    if (!driveWaveCanvas || !driveWaveCtx) return;

    const normVol = Math.max(0.15, Math.min(1, Number(volPercent || 0) / 100));
    driveWavePulse = Math.max(driveWavePulse, 0.55 + normVol * 0.45);
    driveWaveCanvas.classList.add("active");

    if (driveWaveAnimId) return;

    function renderWaveFrame() {
      if (!driveWaveCtx || !driveWaveCanvas) return;
      const w = driveWaveCanvas.width;
      const h = driveWaveCanvas.height;
      driveWaveCtx.clearRect(0, 0, w, h);

      driveWavePhase += 0.14;
      driveWavePulse *= 0.94;

      const layers = isBoost
        ? [
            { amp: 52 * driveWavePulse, freq: 0.011, speed: 1.05, color: "rgba(251, 146, 60, 0.45)", width: 3 },
            { amp: 76 * driveWavePulse, freq: 0.008, speed: -0.8, color: "rgba(239, 68, 68, 0.35)", width: 2.5 },
            { amp: 96 * driveWavePulse, freq: 0.006, speed: 0.6, color: "rgba(250, 204, 21, 0.34)", width: 2.5 }
          ]
        : [
            { amp: 46 * driveWavePulse, freq: 0.011, speed: 1.0, color: "rgba(0, 245, 212, 0.42)", width: 3 },
            { amp: 68 * driveWavePulse, freq: 0.008, speed: -0.75, color: "rgba(56, 189, 248, 0.32)", width: 2.5 },
            { amp: 88 * driveWavePulse, freq: 0.006, speed: 0.55, color: "rgba(168, 85, 247, 0.36)", width: 2.5 }
          ];

      const midY = h * 0.52;

      layers.forEach((layer, idx) => {
        driveWaveCtx.beginPath();
        driveWaveCtx.strokeStyle = layer.color;
        driveWaveCtx.lineWidth = layer.width;

        for (let x = 0; x <= w; x += 8) {
          const edgeFade = Math.sin((x / Math.max(1, w)) * Math.PI);
          const y =
            midY +
            Math.sin(x * layer.freq + driveWavePhase * layer.speed + idx) *
              layer.amp *
              edgeFade;
          if (x === 0) driveWaveCtx.moveTo(x, y);
          else driveWaveCtx.lineTo(x, y);
        }
        driveWaveCtx.stroke();
      });

      if (driveWavePulse > 0.02) {
        driveWaveAnimId = requestAnimationFrame(renderWaveFrame);
      } else {
        driveWaveCtx.clearRect(0, 0, w, h);
        driveWaveCanvas.classList.remove("active");
        driveWaveAnimId = null;
      }
    }

    driveWaveAnimId = requestAnimationFrame(renderWaveFrame);
  }

  window.syncDriveModeInfo = function syncDriveModeInfo() {
    if (typeof state === "undefined") return;
    const titleEl = document.getElementById("driveTrackTitle");
    const subEl = document.getElementById("driveTrackSub");
    const mBtn = document.getElementById("driveMusicModeBtn");
    const rBtn = document.getElementById("driveRadioModeBtn");
    const boostWrap = document.getElementById("driveCloneBoostWrap");
    const mainVol = document.getElementById("volSlider");
    const dVol = document.getElementById("driveCloneVolSlider");
    const dVolLbl = document.getElementById("driveCloneVolVal");

    if (mBtn) mBtn.classList.toggle("active", !state.isRadioMode);
    if (rBtn) rBtn.classList.toggle("active", Boolean(state.isRadioMode));
    if (boostWrap) boostWrap.style.display = state.isRadioMode ? "none" : "block";
    if (mainVol && dVol && dVolLbl) {
      dVol.value = mainVol.value;
      dVolLbl.textContent = `${mainVol.value}%`;
    }

    if (!titleEl || !subEl) return;
    if (state.isRadioMode) {
      const list = typeof getVisibleRadios === "function" ? getVisibleRadios() : [];
      const rad = list[state.radioIndex];
      titleEl.textContent = rad ? rad.name : "Live FM Radio";
      subEl.textContent = `📻 ${rad?.genre || "Live FM Stream"}`;
    } else {
      const song = state.songs?.[state.currentIndex];
      const alb = typeof cleanAlbumName === "function" ? cleanAlbumName(song?.album) : (song?.album || "");
      titleEl.textContent = song ? song.title : "No Track Selected";
      subEl.textContent = song ? `🎵 ${alb} • ${song.language || ""}` : "Music Mode";
    }
  };

  window.buildDriveModeOverlay = function buildDriveModeOverlay() {
    if (document.getElementById("adDriveModeOverlay")) {
      ensureDriveFullScreenWave();
      return;
    }

    const isRadio = Boolean(typeof state !== "undefined" && state.isRadioMode);
    const mainVol = document.getElementById("volSlider");
    const mainBoost = document.getElementById("boostSlider");
    const initVol = mainVol ? mainVol.value : "25";
    const initBoost = mainBoost ? mainBoost.value : "100";

    const ov = document.createElement("div");
    ov.id = "adDriveModeOverlay";
    ov.innerHTML = `
      <div>
        <div class="drive-top-bar">
          <div class="drive-badge">🚗 CAR / DRIVE MODE</div>
          <button class="drive-exit-btn" id="exitDriveModeBtn" type="button">✕ Exit</button>
        </div>
        <div class="drive-mode-switch">
          <button class="drive-source-btn" id="driveMusicModeBtn" type="button">🎵 Music</button>
          <button class="drive-source-btn" id="driveRadioModeBtn" type="button">📻 Live Radio</button>
        </div>
      </div>

      <div class="drive-track-box">
        <div class="drive-track-title" id="driveTrackTitle">AD Music Player</div>
        <div class="drive-track-sub" id="driveTrackSub">Ready to Drive</div>
      </div>

      <div class="drive-controls-grid">
        <button class="drive-big-btn" id="drivePrevBtn" type="button">⏮<span>PREV</span></button>
        <button class="drive-big-btn play-main" id="drivePlayBtn" type="button">⏯<span>PLAY / PAUSE</span></button>
        <button class="drive-big-btn" id="driveNextBtn" type="button">⏭<span>NEXT</span></button>
      </div>

      <div id="driveVolCloneBox">
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:700;color:#e0f2fe;margin-bottom:6px;">
          <span>🔊 Volume</span>
          <span id="driveCloneVolVal" style="color:#00f5d4;">${initVol}%</span>
        </div>
        <input type="range" id="driveCloneVolSlider" min="0" max="100" step="1" value="${initVol}">

        <div id="driveCloneBoostWrap" style="margin-top:10px;display:${isRadio ? "none" : "block"};">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:700;color:#fed7aa;margin-bottom:5px;">
            <span>🚀 Boost</span>
            <span id="driveCloneBoostVal" style="color:#f97316;">${initBoost}%</span>
          </div>
          <input type="range" id="driveCloneBoostSlider" min="100" max="200" step="1" value="${initBoost}">
        </div>
      </div>

      <div style="text-align:center;font-size:12px;color:#94a3b8;">Large touch controls • Switch Music or Radio anytime</div>
    `;
    document.body.appendChild(ov);
    ensureDriveFullScreenWave();

    const dVol = document.getElementById("driveCloneVolSlider");
    const dVolLbl = document.getElementById("driveCloneVolVal");
    const dBoost = document.getElementById("driveCloneBoostSlider");
    const dBoostLbl = document.getElementById("driveCloneBoostVal");

    if (dVol && mainVol) {
      dVol.oninput = () => {
        dVolLbl.textContent = `${dVol.value}%`;
        mainVol.value = dVol.value;
        mainVol.dispatchEvent(new Event("input"));
        triggerDriveVolumeWave(dVol.value, false);
      };
      mainVol.addEventListener("input", () => {
        dVol.value = mainVol.value;
        dVolLbl.textContent = `${mainVol.value}%`;
      });
    }

    if (dBoost && mainBoost) {
      dBoost.oninput = () => {
        dBoostLbl.textContent = `${dBoost.value}%`;
        mainBoost.value = dBoost.value;
        mainBoost.dispatchEvent(new Event("input"));
        const boostNorm = Math.max(0, Math.min(100, (Number(dBoost.value) - 100)));
        triggerDriveVolumeWave(boostNorm, true);
      };
      mainBoost.addEventListener("input", () => {
        dBoost.value = mainBoost.value;
        dBoostLbl.textContent = `${mainBoost.value}%`;
      });
    }

    document.getElementById("exitDriveModeBtn").onclick = () => ov.classList.remove("open");

    document.getElementById("driveMusicModeBtn").onclick = () => {
      if (typeof state !== "undefined" && state.isRadioMode) {
        const reactor = document.getElementById("modeReactorToggle");
        if (reactor) {
          reactor.checked = false;
          reactor.dispatchEvent(new Event("change"));
        } else if (state.songs?.length && typeof playSongAtIndex === "function") {
          playSongAtIndex(state.lastSongIndex >= 0 ? state.lastSongIndex : 0);
        }
      }
      setTimeout(window.syncDriveModeInfo, 150);
    };

    document.getElementById("driveRadioModeBtn").onclick = () => {
      if (typeof state !== "undefined" && !state.isRadioMode) {
        const reactor = document.getElementById("modeReactorToggle");
        if (reactor) {
          reactor.checked = true;
          reactor.dispatchEvent(new Event("change"));
        } else if (typeof playRadioAtIndex === "function") {
          playRadioAtIndex(state.radioIndex >= 0 ? state.radioIndex : 0);
        }
      }
      setTimeout(window.syncDriveModeInfo, 150);
    };

    document.getElementById("drivePrevBtn").onclick = () => {
      document.getElementById("prevBtn")?.click();
      setTimeout(window.syncDriveModeInfo, 150);
    };
    document.getElementById("driveNextBtn").onclick = () => {
      document.getElementById("nextBtn")?.click();
      setTimeout(window.syncDriveModeInfo, 150);
    };
    document.getElementById("drivePlayBtn").onclick = () => {
      document.getElementById("playPauseBtn")?.click();
      setTimeout(window.syncDriveModeInfo, 150);
    };
  };

  document.addEventListener("click", e => {
    if (e.target.closest("#launchDriveModeBtn")) {
      window.buildDriveModeOverlay();
      window.syncDriveModeInfo();
      document.getElementById("adDriveModeOverlay")?.classList.add("open");
    }
  });
})();
