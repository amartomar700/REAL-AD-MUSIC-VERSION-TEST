/**
 * AD Music PWA — EQ & Sound Engine (eq-engine.js)
 * Features:
 * 1. 10-Band EQ Sliders, Presets & Single-Active Acoustic Mode Selector
 * 2. Bass & Treble Rotary Knobs + Tempo & Compressor Sliders
 * 3. Real-Time Beat-Triggered Auto Bass Boost (low-end beat detection)
 * 4. Sleep Timer, Smooth Crossfade, Auto-DJ Smart Queue, Ringtone Cutter & Car/Drive Mode
 * 5. Clean 0-100% Master Volume Sync (no extra amplification/boost)
 */

(function initAdEqEngine() {
  const EQ_STORAGE_KEY = "ad_music_eq_engine_v1";
  const DEFAULT_10_BANDS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  const LOCAL_EQ_PRESETS = {
    normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    dance: [6, 4, 2, 0, -1, 1, 3, 4, 5, 5],
    folk: [3, 2, 1, 1, 3, 2, 1, 2, 3, 2],
    hiphop: [7, 5, 3, 1, -1, 0, 2, 3, 4, 4],
    pop: [-1, 1, 3, 4, 3, 1, 0, 2, 4, 5]
  };

  const LOCAL_ACOUSTIC_PRESETS = {
    pure: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    solid: [5, 4, 2, 1, 0, 0, 1, 2, 2, 1],
    around: [3, 2, 0, -2, -2, 1, 3, 4, 5, 4],
    strong: [6, 5, 3, 1, 0, 2, 3, 4, 5, 4],
    steady: [2, 2, 1, 1, 0, 0, 1, 2, 2, 2],
    resonant: [4, 3, 1, -2, -2, 2, 4, 3, 2, 3],
    amiable: [2, 3, 3, 2, 1, 1, 2, 2, 0, -1],
    tall: [-2, 0, 1, 2, 3, 3, 4, 5, 6, 6],
    color: [3, 2, -1, 2, 3, 2, 2, 4, 3, 4],
    crisp: [-2, -1, 0, 1, 2, 3, 4, 6, 6, 5],
    bright: [-2, 0, 1, 2, 2, 3, 4, 5, 6, 6],
    express: [4, 3, 1, 2, 3, 2, 3, 4, 4, 3]
  };

  function getEqPresetsMap() {
    return typeof EQ_PRESETS !== "undefined" ? EQ_PRESETS : LOCAL_EQ_PRESETS;
  }

  function getAcousticPresetsMap() {
    return typeof ACOUSTIC_PRESETS !== "undefined" ? ACOUSTIC_PRESETS : LOCAL_ACOUSTIC_PRESETS;
  }

  function safeState() {
    if (typeof state === "undefined" || !state) return {};
    if (!Array.isArray(state.eqGains) || state.eqGains.length !== 10) {
      state.eqGains = [...DEFAULT_10_BANDS];
    }
    if (!Array.isArray(state.acousticGains) || state.acousticGains.length !== 10) {
      state.acousticGains = [...DEFAULT_10_BANDS];
    }
    if (typeof state.activeAcousticMode !== "string") state.activeAcousticMode = "pure";
    if (typeof state.bassDb !== "number") state.bassDb = 0;
    if (typeof state.trebleDb !== "number") state.trebleDb = 0;
    if (typeof state.crossfadeSec !== "number") state.crossfadeSec = 0;
    if (typeof state.autoBassBoost !== "boolean") state.autoBassBoost = false;
    return state;
  }

  /* ==================== STYLES FOR EQ CONTROLS & DRIVE OVERLAY ==================== */
  function injectEqEngineStyles() {
    if (document.getElementById("adEqEngineStyles")) return;
    const st = document.createElement("style");
    st.id = "adEqEngineStyles";
    st.textContent = `
      .ad-eq-card {
        margin: 14px 0 20px;
        padding: 14px;
        border-radius: 16px;
        background: rgba(18, 14, 36, 0.88);
        border: 1px solid rgba(168, 85, 247, 0.35);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      }
      .ad-eq-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
        font-size: 13.5px;
        font-weight: 700;
        color: #f3e8ff;
      }
      .ad-eq-pills {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 8px;
      }
      .ad-eq-pill {
        flex: 1;
        min-width: 58px;
        padding: 7px 10px;
        border-radius: 10px;
        border: 1px solid rgba(192, 132, 252, 0.35);
        background: rgba(147, 51, 234, 0.14);
        color: #e9d5ff;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        text-align: center;
        transition: all 0.2s ease;
      }
      .ad-eq-pill.active {
        background: linear-gradient(135deg, #9333ea, #06b6d4);
        color: #fff;
        border-color: #f3e8ff;
        box-shadow: 0 0 14px rgba(168, 85, 247, 0.6);
      }
      .ad-eq-toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-top: 12px;
        padding: 10px 12px;
        border-radius: 12px;
        background: rgba(6, 182, 212, 0.1);
        border: 1px solid rgba(56, 189, 248, 0.3);
      }
      .ad-eq-switch {
        position: relative;
        display: inline-block;
        width: 44px;
        height: 24px;
        flex-shrink: 0;
      }
      .ad-eq-switch input {
        opacity: 0;
        width: 0;
        height: 0;
      }
      .ad-eq-slider-track {
        position: absolute;
        inset: 0;
        cursor: pointer;
        background: rgba(255, 255, 255, 0.16);
        border-radius: 999px;
        transition: 0.25s;
      }
      .ad-eq-slider-track:before {
        content: "";
        position: absolute;
        height: 18px;
        width: 18px;
        left: 3px;
        bottom: 3px;
        background: #fff;
        border-radius: 50%;
        transition: 0.25s;
      }
      .ad-eq-switch input:checked + .ad-eq-slider-track {
        background: linear-gradient(135deg, #00f5d4, #9333ea);
      }
      .ad-eq-switch input:checked + .ad-eq-slider-track:before {
        transform: translateX(20px);
      }
      .ad-trail-spark {
        position: fixed;
        width: 4.5px;
        height: 4.5px;
        border-radius: 50%;
        pointer-events: none;
        z-index: 99999;
        background: radial-gradient(circle, #ffffff 0%, var(--sp-mid, #d8b4fe) 48%, var(--sp-outer, #9333ea) 100%);
        box-shadow: 0 0 8px var(--sp-mid, #c084fc), 0 0 14px var(--sp-outer, #9333ea);
        animation: adEqSparkFly 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      @keyframes adEqSparkFly {
        0%   { opacity: 1; transform: translate(-50%, -50%) scale(1.2); }
        100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(0.1); }
      }
      #adEqDriveOverlay {
        position: fixed;
        inset: 0;
        z-index: 99995;
        background: radial-gradient(circle at top, #1e1035 0%, #090712 85%);
        display: none;
        flex-direction: column;
        justify-content: space-between;
        padding: 22px 18px 28px;
        color: #fff;
      }
      #adEqDriveOverlay.open {
        display: flex;
      }
      .eq-drive-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .eq-drive-badge {
        padding: 7px 13px;
        border-radius: 999px;
        background: rgba(6, 182, 212, 0.18);
        border: 1px solid rgba(56, 189, 248, 0.5);
        color: #7dd3fc;
        font-size: 12.5px;
        font-weight: 700;
      }
      .eq-drive-exit {
        padding: 9px 16px;
        border-radius: 12px;
        border: 1px solid rgba(244, 63, 94, 0.6);
        background: rgba(244, 63, 94, 0.22);
        color: #fecdd3;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .eq-drive-switch {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 14px;
      }
      .eq-drive-src-btn {
        height: 52px;
        border-radius: 16px;
        border: 1px solid rgba(192, 132, 252, 0.35);
        background: rgba(255, 255, 255, 0.06);
        color: #cbd5e1;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
      }
      .eq-drive-src-btn.active {
        background: linear-gradient(135deg, #9333ea, #06b6d4);
        color: #fff;
        border-color: #f3e8ff;
        box-shadow: 0 0 18px rgba(168, 85, 247, 0.65);
      }
      .eq-drive-track {
        text-align: center;
        padding: 12px 10px;
      }
      .eq-drive-title {
        font-size: 25px;
        font-weight: 800;
        color: #f3e8ff;
        line-height: 1.3;
        margin-bottom: 8px;
      }
      .eq-drive-sub {
        font-size: 14.5px;
        color: #38bdf8;
        font-weight: 600;
      }
      .eq-drive-grid {
        display: grid;
        grid-template-columns: 1fr 1.25fr 1fr;
        gap: 14px;
        align-items: center;
      }
      .eq-drive-btn {
        height: 94px;
        border-radius: 22px;
        border: 1px solid rgba(192, 132, 252, 0.45);
        background: rgba(147, 51, 234, 0.2);
        color: #fff;
        font-size: 26px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .eq-drive-btn span {
        font-size: 11.5px;
        color: #d8b4fe;
      }
      .eq-drive-btn.main {
        height: 110px;
        background: linear-gradient(135deg, #9333ea, #0284c7);
        border-color: #f3e8ff;
        font-size: 32px;
      }
    `;
    document.head.appendChild(st);
  }

  /* ==================== SINGLE-ACTIVE ACOUSTIC MODE & EQ AUDIO APPLY ==================== */
  function selectAcousticMode(mode) {
    const s = safeState();
    const map = getAcousticPresetsMap();
    const targetMode = map[mode] ? mode : "pure";

    s.activeAcousticMode = targetMode;
    s.acousticGains = [...map[targetMode]];

    document.querySelectorAll(".ac-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.ac === targetMode);
    });

    applyEqSettingsToAudio();
    saveEqEngineSettings();
  }

  function selectEqPreset(presetName) {
    const s = safeState();
    const map = getEqPresetsMap();
    const gains = map[presetName] || map.normal || DEFAULT_10_BANDS;

    s.eqGains = [...gains];
    document.querySelectorAll(".eq-preset-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.preset === presetName);
    });
    document.querySelectorAll("#eqBandsGrid input[type='range']").forEach((inp, idx) => {
      inp.value = gains[idx] ?? 0;
      updateSliderFill(inp);
    });

    applyEqSettingsToAudio();
    saveEqEngineSettings();
  }

  let beatBoostFilter = null;
  let beatBoostWired = false;
  let beatFreqArray = null;
  let beatLoopRunning = false;
  let autoBassCurrentDb = 0;

  function ensureBeatBoostFilter() {
    if (beatBoostWired) return true;
    if (typeof audioCtx === "undefined" || !audioCtx || typeof gainNode === "undefined" || !gainNode) {
      return false;
    }
    try {
      beatBoostFilter = audioCtx.createBiquadFilter();
      beatBoostFilter.type = "lowshelf";
      beatBoostFilter.frequency.value = 65;
      beatBoostFilter.gain.value = 0;

      gainNode.disconnect();
      gainNode.connect(beatBoostFilter);
      if (typeof analyserNode !== "undefined" && analyserNode) {
        beatBoostFilter.connect(analyserNode);
        analyserNode.connect(audioCtx.destination);
      } else {
        beatBoostFilter.connect(audioCtx.destination);
      }
      beatBoostWired = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyEqSettingsToAudio() {
    const s = safeState();
    if (typeof eqFilters === "undefined" || !Array.isArray(eqFilters) || !eqFilters.length) return;

    const eqOn = document.getElementById("eqMasterToggle")?.checked ?? true;
    const fxOn = document.getElementById("fxMasterToggle")?.checked ?? true;
    const bassDb = eqOn ? (s.bassDb || 0) : 0;
    const trebleDb = eqOn ? (s.trebleDb || 0) : 0;

    eqFilters.forEach((f, i) => {
      const baseGain = eqOn ? (s.eqGains[i] || 0) : 0;
      const acGain = fxOn ? (s.acousticGains[i] || 0) * 0.75 : 0;

      let knobExtra = 0;
      if (i === 0) knobExtra = bassDb;
      else if (i === 1) knobExtra = bassDb * 0.65;
      else if (i === 2) knobExtra = bassDb * 0.25;
      else if (i === eqFilters.length - 3) knobExtra = trebleDb * 0.25;
      else if (i === eqFilters.length - 2) knobExtra = trebleDb * 0.65;
      else if (i === eqFilters.length - 1) knobExtra = trebleDb;

      const totalGain = Math.max(-12, Math.min(12, baseGain + acGain + knobExtra));
      if (typeof audioCtx !== "undefined" && audioCtx) {
        f.gain.setTargetAtTime(totalGain, audioCtx.currentTime, 0.015);
      } else {
        f.gain.value = totalGain;
      }
    });

    if (typeof compressorNode !== "undefined" && compressorNode) {
      const compVal = Number(document.getElementById("compSlider")?.value || 3);
      compressorNode.ratio.value = fxOn ? Math.max(1, Math.min(8, compVal)) : 1;
    }

    if (typeof applyGainValue === "function" && typeof getCurrentVolumeRatio === "function") {
      applyGainValue(getCurrentVolumeRatio(), true);
    }
  }

  window.applyEffectiveEqToAudio = applyEqSettingsToAudio;

  /* ==================== REAL-TIME BEAT-TRIGGERED AUTO BASS BOOST ==================== */
  function startRealTimeBeatBassLoop() {
    if (beatLoopRunning) return;
    beatLoopRunning = true;

    function monitorBeats() {
      requestAnimationFrame(monitorBeats);
      const s = safeState();
      const statusEl = document.getElementById("autoBassStatusText");
      const canRun = Boolean(
        s.autoBassBoost &&
        !s.isRadioMode &&
        typeof audioCtx !== "undefined" && audioCtx &&
        typeof analyserNode !== "undefined" && analyserNode &&
        typeof audio !== "undefined" && audio && !audio.paused
      );

      if (!canRun) {
        autoBassCurrentDb = 0;
        if (beatBoostFilter && typeof audioCtx !== "undefined" && audioCtx) {
          beatBoostFilter.gain.setTargetAtTime(0, audioCtx.currentTime, 0.04);
        }
        if (statusEl) {
          statusEl.textContent = s.autoBassBoost
            ? "Waiting for active music playback..."
            : "Boosts low-end automatically on beats";
        }
        return;
      }

      if (!ensureBeatBoostFilter() || !beatBoostFilter) return;

      if (!beatFreqArray || beatFreqArray.length !== analyserNode.frequencyBinCount) {
        beatFreqArray = new Uint8Array(analyserNode.frequencyBinCount);
      }
      analyserNode.getByteFrequencyData(beatFreqArray);

      let lowEnergy = 0;
      const sampleBins = Math.min(8, beatFreqArray.length);
      for (let i = 1; i < sampleBins; i++) {
        lowEnergy += beatFreqArray[i] || 0;
      }
      const avgLow = lowEnergy / Math.max(1, sampleBins - 1);

      let targetBoost = 0;
      if (avgLow > 142) {
        targetBoost = Math.min(9, ((avgLow - 142) / 105) * 9);
      }

      autoBassCurrentDb = autoBassCurrentDb * 0.65 + targetBoost * 0.35;
      beatBoostFilter.gain.setTargetAtTime(autoBassCurrentDb, audioCtx.currentTime, 0.015);

      if (statusEl) {
        statusEl.textContent = autoBassCurrentDb > 1.2
          ? `⚡ Beat Kick: +${autoBassCurrentDb.toFixed(1)} dB`
          : "🎧 Monitoring beats in real time";
      }
    }

    monitorBeats();
  }

  /* ==================== SLIDERS, ROTARY KNOBS & SPARK FEEDBACK ==================== */
  function updateSliderFill(inp) {
    if (!inp) return;
    const min = Number(inp.min || 0);
    const max = Number(inp.max || 100);
    const val = Number(inp.value || 0);
    const pct = ((val - min) / Math.max(1, max - min)) * 100;
    inp.style.setProperty("--fill", `${pct}%`);
  }

  function refreshSliderFills() {
    document.querySelectorAll("#eqBandsGrid input[type='range'], #tempoSlider, #compSlider").forEach(updateSliderFill);
  }

  function emitSparkBurst(x, y) {
    for (let i = 0; i < 6; i++) {
      const sp = document.createElement("span");
      sp.className = "ad-trail-spark";
      const angle = Math.random() * Math.PI * 2;
      const dist = 14 + Math.random() * 20;
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sp.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      sp.style.setProperty("--dy", `${Math.sin(angle) * dist}px`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 520);
    }
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    if (Math.abs(endAngle - startAngle) < 0.5) return "";
    const start = polarToCartesian(cx, cy, r, startAngle);
    const end = polarToCartesian(cx, cy, r, endAngle);
    const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
    const sweep = endAngle > startAngle ? 1 : 0;
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
  }

  function setupRotaryKnob(unitId, dotId, arcId, valId, onChangeDb) {
    const unit = document.getElementById(unitId);
    const dot = document.getElementById(dotId);
    const arc = document.getElementById(arcId);
    const valEl = document.getElementById(valId);
    if (!unit || !dot || !arc || unit.dataset.eqBound === "1") return;
    unit.dataset.eqBound = "1";

    function renderKnob(db) {
      const clamped = Math.max(-10, Math.min(10, Math.round(db)));
      const deg = (clamped / 10) * 135;
      dot.style.transform = `translateX(-50%) rotate(${deg}deg)`;
      arc.setAttribute("d", describeArc(70, 70, 56, -135, deg));
      if (valEl) valEl.textContent = `${clamped > 0 ? "+" : ""}${clamped} dB`;
      onChangeDb(clamped);
    }

    renderKnob(0);

    let dragging = false;
    function handlePointer(clientX, clientY) {
      const ringWrap = unit.querySelector(".eq-knob-ring-wrap") || unit;
      const rect = ringWrap.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let angle = (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI + 90;
      if (angle > 180) angle -= 360;
      angle = Math.max(-135, Math.min(135, angle));
      renderKnob((angle / 135) * 10);
    }

    unit.addEventListener("pointerdown", e => {
      dragging = true;
      unit.setPointerCapture(e.pointerId);
      handlePointer(e.clientX, e.clientY);
      emitSparkBurst(e.clientX, e.clientY);
    });
    unit.addEventListener("pointermove", e => {
      if (dragging) handlePointer(e.clientX, e.clientY);
    });
    unit.addEventListener("pointerup", () => {
      if (dragging) {
        dragging = false;
        saveEqEngineSettings();
      }
    });
    unit.addEventListener("pointercancel", () => { dragging = false; });
  }

  /* ==================== SLEEP TIMER, CROSSFADE, AUTO-DJ, VOLUME & DRIVE MODE ==================== */
  let sleepTimerId = null;
  let sleepEndAt = 0;

  function setSleepTimerMinutes(mins) {
    clearInterval(sleepTimerId);
    const statusEl = document.getElementById("eqSleepStatus");
    document.querySelectorAll(".eq-sleep-pill").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.min) === Number(mins));
    });

    if (!mins || mins <= 0) {
      sleepEndAt = 0;
      if (statusEl) statusEl.textContent = "Off";
      return;
    }

    sleepEndAt = Date.now() + mins * 60 * 1000;
    sleepTimerId = setInterval(() => {
      const leftMs = sleepEndAt - Date.now();
      if (leftMs <= 0) {
        clearInterval(sleepTimerId);
        sleepEndAt = 0;
        if (typeof audio !== "undefined" && !audio.paused) audio.pause();
        if (typeof radioAudio !== "undefined" && !radioAudio.paused) radioAudio.pause();
        if (typeof setPlayingState === "function") setPlayingState(false);
        if (statusEl) statusEl.textContent = "Stopped";
        document.querySelectorAll(".eq-sleep-pill").forEach(b => b.classList.toggle("active", Number(b.dataset.min) === 0));
        return;
      }
      if (leftMs < 15000 && typeof applyGainValue === "function" && typeof getCurrentVolumeRatio === "function") {
        applyGainValue(getCurrentVolumeRatio() * Math.max(0.05, leftMs / 15000), true);
      }
      const m = Math.floor(leftMs / 60000);
      const sec = Math.floor((leftMs % 60000) / 1000);
      if (statusEl) statusEl.textContent = `${m}:${sec < 10 ? "0" : ""}${sec} left`;
    }, 1000);
  }

  function setupCrossfadeListener() {
    if (typeof audio === "undefined" || !audio || audio.dataset.eqCfBound === "1") return;
    audio.dataset.eqCfBound = "1";

    audio.addEventListener("timeupdate", () => {
      const s = safeState();
      const cf = Number(s.crossfadeSec || 0);
      if (cf <= 0 || s.isRadioMode || !audio.duration || audio.paused) return;
      const rem = audio.duration - audio.currentTime;
      if (rem <= cf && rem > 0.25 && typeof applyGainValue === "function" && typeof getCurrentVolumeRatio === "function") {
        applyGainValue(getCurrentVolumeRatio() * Math.max(0.12, rem / cf), true);
      }
    });

    audio.addEventListener("play", () => {
      const s = safeState();
      const cf = Number(s.crossfadeSec || 0);
      if (cf <= 0 || s.isRadioMode || audio.currentTime > 1.5) return;
      if (typeof gainNode !== "undefined" && gainNode && typeof audioCtx !== "undefined" && audioCtx && typeof getCurrentVolumeRatio === "function") {
        const target = getCurrentVolumeRatio();
        gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
        gainNode.gain.setValueAtTime(Math.min(0.05, target), audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(target, audioCtx.currentTime + Math.min(2, cf * 0.7));
      }
    });
  }

  function buildDriveModeOverlay() {
    if (document.getElementById("adEqDriveOverlay")) return;
    const ov = document.createElement("div");
    ov.id = "adEqDriveOverlay";
    ov.innerHTML = `
      <div>
        <div class="eq-drive-top">
          <div class="eq-drive-badge">🚗 CAR / DRIVE MODE</div>
          <button class="eq-drive-exit" id="eqDriveExitBtn">✕ Exit</button>
        </div>
        <div class="eq-drive-switch">
          <button class="eq-drive-src-btn" id="eqDriveMusicBtn">🎵 Music</button>
          <button class="eq-drive-src-btn" id="eqDriveRadioBtn">📻 Live Radio</button>
        </div>
      </div>

      <div class="eq-drive-track">
        <div class="eq-drive-title" id="eqDriveTitle">AD Music Player</div>
        <div class="eq-drive-sub" id="eqDriveSub">Ready</div>
      </div>

      <div class="eq-drive-grid">
        <button class="eq-drive-btn" id="eqDrivePrevBtn">⏮<span>PREV</span></button>
        <button class="eq-drive-btn main" id="eqDrivePlayBtn">⏯<span>PLAY / PAUSE</span></button>
        <button class="eq-drive-btn" id="eqDriveNextBtn">⏭<span>NEXT</span></button>
      </div>

      <div style="text-align:center;font-size:12px;color:#94a3b8;">Large touch controls • Switch Music or Radio anytime</div>
    `;
    document.body.appendChild(ov);

    document.getElementById("eqDriveExitBtn").onclick = () => ov.classList.remove("open");
    document.getElementById("eqDriveMusicBtn").onclick = () => {
      const s = safeState();
      if (s.isRadioMode) {
        const toggle = document.getElementById("modeReactorToggle");
        if (toggle) {
          toggle.checked = false;
          toggle.dispatchEvent(new Event("change"));
        } else if (typeof playSongAtIndex === "function" && s.songs?.length) {
          playSongAtIndex(s.lastSongIndex >= 0 ? s.lastSongIndex : 0);
        }
      }
      setTimeout(syncDriveOverlayInfo, 150);
    };
    document.getElementById("eqDriveRadioBtn").onclick = () => {
      const s = safeState();
      if (!s.isRadioMode) {
        const toggle = document.getElementById("modeReactorToggle");
        if (toggle) {
          toggle.checked = true;
          toggle.dispatchEvent(new Event("change"));
        } else if (typeof playRadioAtIndex === "function") {
          playRadioAtIndex(s.radioIndex >= 0 ? s.radioIndex : 0);
        }
      }
      setTimeout(syncDriveOverlayInfo, 150);
    };
    document.getElementById("eqDrivePrevBtn").onclick = () => {
      document.getElementById("prevBtn")?.click();
      setTimeout(syncDriveOverlayInfo, 150);
    };
    document.getElementById("eqDriveNextBtn").onclick = () => {
      document.getElementById("nextBtn")?.click();
      setTimeout(syncDriveOverlayInfo, 150);
    };
    document.getElementById("eqDrivePlayBtn").onclick = () => {
      document.getElementById("playPauseBtn")?.click();
      setTimeout(syncDriveOverlayInfo, 150);
    };
  }

  function syncDriveOverlayInfo() {
    const s = safeState();
    const titleEl = document.getElementById("eqDriveTitle");
    const subEl = document.getElementById("eqDriveSub");
    const mBtn = document.getElementById("eqDriveMusicBtn");
    const rBtn = document.getElementById("eqDriveRadioBtn");

    if (mBtn) mBtn.classList.toggle("active", !s.isRadioMode);
    if (rBtn) rBtn.classList.toggle("active", Boolean(s.isRadioMode));
    if (!titleEl || !subEl) return;

    if (s.isRadioMode) {
      const list = typeof getVisibleRadios === "function" ? getVisibleRadios() : [];
      const rad = list[s.radioIndex];
      titleEl.textContent = rad ? rad.name : "Live FM Radio";
      subEl.textContent = `📻 ${rad?.genre || "Live FM Stream"}`;
    } else {
      const song = s.songs?.[s.currentIndex];
      const alb = typeof cleanAlbumName === "function" ? cleanAlbumName(song?.album) : (song?.album || "");
      titleEl.textContent = song ? song.title : "No Track Selected";
      subEl.textContent = song ? `🎵 ${alb} • ${song.language || ""}` : "Music Mode";
    }
  }

  function injectEqTabCards() {
    const s = safeState();
    const eqTab = document.getElementById("eqTab");
    const mainVol = document.getElementById("volSlider");
    if (!eqTab) return;

    if (mainVol && !document.getElementById("eqCleanVolCard")) {
      const volCard = document.createElement("div");
      volCard.id = "eqCleanVolCard";
      volCard.className = "ad-eq-card";
      volCard.innerHTML = `
        <div class="ad-eq-head">
          <span>🔊 Master Volume (0–100%)</span>
          <span id="eqCleanVolVal" style="color:#00f5d4;">${mainVol.value}%</span>
        </div>
        <input type="range" id="eqCleanVolSlider" min="0" max="100" step="1" value="${mainVol.value}" style="width:100%;accent-color:#00f5d4;cursor:pointer;">
      `;
      eqTab.appendChild(volCard);

      const cloneVol = document.getElementById("eqCleanVolSlider");
      const cloneVal = document.getElementById("eqCleanVolVal");
      cloneVol.oninput = () => {
        cloneVal.textContent = `${cloneVol.value}%`;
        mainVol.value = cloneVol.value;
        mainVol.dispatchEvent(new Event("input"));
      };
      mainVol.addEventListener("input", () => {
        cloneVol.value = mainVol.value;
        cloneVal.textContent = `${mainVol.value}%`;
      });
    }

    if (!document.getElementById("eqToolsCard")) {
      const toolsCard = document.createElement("div");
      toolsCard.id = "eqToolsCard";
      toolsCard.className = "ad-eq-card";
      toolsCard.innerHTML = `
        <div class="ad-eq-toggle-row" style="margin-top:0;">
          <div>
            <div style="font-size:13px;font-weight:700;color:#f3e8ff;">🔥 Auto Bass Boost</div>
            <div id="autoBassStatusText" style="font-size:11px;color:#7dd3fc;">Boosts low-end automatically on beats</div>
          </div>
          <label class="ad-eq-switch">
            <input type="checkbox" id="eqAutoBassToggle" ${s.autoBassBoost ? "checked" : ""}>
            <span class="ad-eq-slider-track"></span>
          </label>
        </div>

        <div class="ad-eq-toggle-row">
          <div>
            <div style="font-size:13px;font-weight:700;color:#f3e8ff;">🎧 Auto-DJ Smart Queue</div>
            <div style="font-size:11px;color:#c084fc;">Plays mood & language matched next track</div>
          </div>
          <label class="ad-eq-switch">
            <input type="checkbox" id="eqAutoDjToggle" ${s.autoDjEnabled ? "checked" : ""}>
            <span class="ad-eq-slider-track"></span>
          </label>
        </div>

        <div class="ad-eq-head" style="margin-top:14px;">
          <span>🌙 Sleep Timer</span>
          <span id="eqSleepStatus" style="font-size:12px;color:#38bdf8;">Off</span>
        </div>
        <div class="ad-eq-pills">
          <button type="button" class="ad-eq-pill eq-sleep-pill active" data-min="0">Off</button>
          <button type="button" class="ad-eq-pill eq-sleep-pill" data-min="15">15m</button>
          <button type="button" class="ad-eq-pill eq-sleep-pill" data-min="30">30m</button>
          <button type="button" class="ad-eq-pill eq-sleep-pill" data-min="60">60m</button>
        </div>

        <div class="ad-eq-head" style="margin-top:14px;">
          <span>🎚️ Smooth Crossfade</span>
          <span id="eqCrossfadeVal" style="font-size:12px;color:#c084fc;">${s.crossfadeSec ? `${s.crossfadeSec} sec` : "Off"}</span>
        </div>
        <div class="ad-eq-pills">
          <button type="button" class="ad-eq-pill eq-cf-pill ${Number(s.crossfadeSec) === 0 ? "active" : ""}" data-cf="0">Off</button>
          <button type="button" class="ad-eq-pill eq-cf-pill ${Number(s.crossfadeSec) === 3 ? "active" : ""}" data-cf="3">3s</button>
          <button type="button" class="ad-eq-pill eq-cf-pill ${Number(s.crossfadeSec) === 5 ? "active" : ""}" data-cf="5">5s</button>
        </div>

        <button type="button" id="eqOpenDriveModeBtn" style="width:100%;margin-top:14px;padding:12px;border-radius:12px;border:1px solid rgba(56,189,248,0.55);background:linear-gradient(135deg,rgba(147,51,234,0.35),rgba(6,182,212,0.35));color:#fff;font-size:13.5px;font-weight:700;cursor:pointer;">
          🚗 Open Car / Drive Mode
        </button>
      `;
      eqTab.appendChild(toolsCard);

      document.getElementById("eqAutoBassToggle").onchange = e => {
        const cur = safeState();
        cur.autoBassBoost = e.target.checked;
        if (cur.autoBassBoost && typeof initAudioGraph === "function") {
          initAudioGraph();
          if (typeof audioCtx !== "undefined" && audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
          ensureBeatBoostFilter();
        }
        startRealTimeBeatBassLoop();
        saveEqEngineSettings();
      };

      document.getElementById("eqAutoDjToggle").onchange = e => {
        const cur = safeState();
        cur.autoDjEnabled = e.target.checked;
        localStorage.setItem("ad_music_autodj", cur.autoDjEnabled ? "1" : "0");
        saveEqEngineSettings();
      };

      toolsCard.querySelectorAll(".eq-sleep-pill").forEach(btn => {
        btn.onclick = () => setSleepTimerMinutes(Number(btn.dataset.min || 0));
      });

      toolsCard.querySelectorAll(".eq-cf-pill").forEach(btn => {
        btn.onclick = () => {
          const cur = safeState();
          cur.crossfadeSec = Number(btn.dataset.cf || 0);
          toolsCard.querySelectorAll(".eq-cf-pill").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
          const lbl = document.getElementById("eqCrossfadeVal");
          if (lbl) lbl.textContent = cur.crossfadeSec ? `${cur.crossfadeSec} sec` : "Off";
          saveEqEngineSettings();
        };
      });

      document.getElementById("eqOpenDriveModeBtn").onclick = () => {
        buildDriveModeOverlay();
        syncDriveOverlayInfo();
        document.getElementById("adEqDriveOverlay").classList.add("open");
      };
    }
  }

  /* ==================== SAVE & RESTORE EQ ENGINE SETTINGS ==================== */
  function saveEqEngineSettings() {
    const s = safeState();
    try {
      localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify({
        eqGains: s.eqGains,
        acousticGains: s.acousticGains,
        activeAcousticMode: s.activeAcousticMode,
        bassDb: s.bassDb,
        trebleDb: s.trebleDb,
        crossfadeSec: s.crossfadeSec,
        autoBassBoost: s.autoBassBoost,
        autoDjEnabled: s.autoDjEnabled,
        eqOn: document.getElementById("eqMasterToggle")?.checked ?? true,
        fxOn: document.getElementById("fxMasterToggle")?.checked ?? true,
        tempo: document.getElementById("tempoSlider")?.value || "1",
        comp: document.getElementById("compSlider")?.value || "3"
      }));
    } catch (_) {}
  }

  function restoreEqEngineSettings() {
    const s = safeState();
    try {
      const raw = localStorage.getItem(EQ_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);

      if (Array.isArray(saved.eqGains) && saved.eqGains.length === 10) {
        s.eqGains = [...saved.eqGains];
        document.querySelectorAll("#eqBandsGrid input[type='range']").forEach((inp, i) => {
          inp.value = s.eqGains[i];
          updateSliderFill(inp);
        });
      }
      if (typeof saved.bassDb === "number") s.bassDb = saved.bassDb;
      if (typeof saved.trebleDb === "number") s.trebleDb = saved.trebleDb;
      if (typeof saved.crossfadeSec === "number") s.crossfadeSec = saved.crossfadeSec;
      if (typeof saved.autoBassBoost === "boolean") s.autoBassBoost = saved.autoBassBoost;
      if (typeof saved.autoDjEnabled === "boolean") s.autoDjEnabled = saved.autoDjEnabled;

      const eqTgl = document.getElementById("eqMasterToggle");
      if (eqTgl && typeof saved.eqOn === "boolean") eqTgl.checked = saved.eqOn;
      const fxTgl = document.getElementById("fxMasterToggle");
      if (fxTgl && typeof saved.fxOn === "boolean") fxTgl.checked = saved.fxOn;

      const bassBox = document.getElementById("eqAutoBassToggle");
      if (bassBox) bassBox.checked = Boolean(s.autoBassBoost);
      const djBox = document.getElementById("eqAutoDjToggle");
      if (djBox) djBox.checked = Boolean(s.autoDjEnabled);

      const cfVal = document.getElementById("eqCrossfadeVal");
      if (cfVal) cfVal.textContent = s.crossfadeSec ? `${s.crossfadeSec} sec` : "Off";
      document.querySelectorAll(".eq-cf-pill").forEach(b => {
        b.classList.toggle("active", Number(b.dataset.cf) === Number(s.crossfadeSec));
      });

      const tempoEl = document.getElementById("tempoSlider");
      if (tempoEl && saved.tempo) {
        tempoEl.value = saved.tempo;
        updateSliderFill(tempoEl);
        if (typeof audio !== "undefined" && audio) audio.playbackRate = Number(saved.tempo);
        const tv = document.getElementById("tempoVal");
        if (tv) tv.textContent = Number(saved.tempo).toFixed(1) + "x";
      }

      const compEl = document.getElementById("compSlider");
      if (compEl && saved.comp) {
        compEl.value = saved.comp;
        updateSliderFill(compEl);
        const cv = document.getElementById("compVal");
        if (cv) cv.textContent = saved.comp;
      }

      const bassLbl = document.getElementById("bassDbVal");
      const trebleLbl = document.getElementById("trebleDbVal");
      if (bassLbl) bassLbl.textContent = `${s.bassDb > 0 ? "+" : ""}${s.bassDb} dB`;
      if (trebleLbl) trebleLbl.textContent = `${s.trebleDb > 0 ? "+" : ""}${s.trebleDb} dB`;

      selectAcousticMode(saved.activeAcousticMode || "pure");
      startRealTimeBeatBassLoop();
    } catch (_) {}
  }

  function bindEqEngineControls() {
    document.querySelectorAll(".eq-preset-btn").forEach(btn => {
      if (btn.dataset.eqBound === "1") return;
      btn.dataset.eqBound = "1";
      btn.onclick = () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        if (typeof audioCtx !== "undefined" && audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        selectEqPreset(btn.dataset.preset || "normal");
      };
    });

    document.querySelectorAll(".ac-btn").forEach(btn => {
      if (btn.dataset.eqBound === "1") return;
      btn.dataset.eqBound = "1";
      btn.onclick = () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        if (typeof audioCtx !== "undefined" && audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
        selectAcousticMode(btn.dataset.ac || "pure");
      };
    });

    document.querySelectorAll("#eqBandsGrid input[type='range']").forEach((inp, idx) => {
      if (inp.dataset.eqBound === "1") return;
      inp.dataset.eqBound = "1";
      inp.addEventListener("input", () => {
        const s = safeState();
        if (typeof initAudioGraph === "function") initAudioGraph();
        s.eqGains[idx] = Number(inp.value);
        updateSliderFill(inp);
        applyEqSettingsToAudio();
        saveEqEngineSettings();
      });
    });

    const tempoEl = document.getElementById("tempoSlider");
    if (tempoEl && tempoEl.dataset.eqBound !== "1") {
      tempoEl.dataset.eqBound = "1";
      tempoEl.addEventListener("input", () => {
        if (typeof audio !== "undefined" && audio) audio.playbackRate = Number(tempoEl.value);
        const tv = document.getElementById("tempoVal");
        if (tv) tv.textContent = Number(tempoEl.value).toFixed(1) + "x";
        updateSliderFill(tempoEl);
        saveEqEngineSettings();
      });
    }

    const compEl = document.getElementById("compSlider");
    if (compEl && compEl.dataset.eqBound !== "1") {
      compEl.dataset.eqBound = "1";
      compEl.addEventListener("input", () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        const cv = document.getElementById("compVal");
        if (cv) cv.textContent = compEl.value;
        updateSliderFill(compEl);
        applyEqSettingsToAudio();
        saveEqEngineSettings();
      });
    }

    ["eqMasterToggle", "fxMasterToggle"].forEach(id => {
      const el = document.getElementById(id);
      if (el && el.dataset.eqBound !== "1") {
        el.dataset.eqBound = "1";
        el.addEventListener("change", () => {
          if (typeof initAudioGraph === "function") initAudioGraph();
          applyEqSettingsToAudio();
          saveEqEngineSettings();
        });
      }
    });

    setupRotaryKnob("bassKnobUnit", "bassDot", "bassArcPath", "bassDbVal", db => {
      const s = safeState();
      if (typeof initAudioGraph === "function") initAudioGraph();
      s.bassDb = db;
      applyEqSettingsToAudio();
    });

    setupRotaryKnob("trebleKnobUnit", "trebleDot", "trebleArcPath", "trebleDbVal", db => {
      const s = safeState();
      if (typeof initAudioGraph === "function") initAudioGraph();
      s.trebleDb = db;
      applyEqSettingsToAudio();
    });
  }

  function bootEqEngine() {
    injectEqEngineStyles();
    injectEqTabCards();
    bindEqEngineControls();
    refreshSliderFills();
    setupCrossfadeListener();
    restoreEqEngineSettings();
    startRealTimeBeatBassLoop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(bootEqEngine, 120));
  } else {
    setTimeout(bootEqEngine, 120);
  }
})();
