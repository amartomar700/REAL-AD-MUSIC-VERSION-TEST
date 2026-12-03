/**
 * AD Music PWA — Equalizer, FX, Linked Bass/Treble, Bass Boost Dot Warning & Core Bass Speakers (eq-engine.js)
 * Note: Does NOT force extra volume boost (boostSlider / boostGain stays untouched unless user sets it).
 */

(function initAdEqEngineModule() {
  const LOCAL_EQ_PRESETS = typeof EQ_PRESETS !== "undefined" ? EQ_PRESETS : {
    normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    dance: [6, 4, 2, 0, -1, 1, 3, 4, 5, 5],
    folk: [3, 2, 1, 1, 3, 2, 1, 2, 3, 2],
    hiphop: [7, 5, 3, 1, -1, 0, 2, 3, 4, 4],
    pop: [-1, 1, 3, 4, 3, 1, 0, 2, 4, 5]
  };

  const LOCAL_ACOUSTIC_PRESETS = typeof ACOUSTIC_PRESETS !== "undefined" ? ACOUSTIC_PRESETS : {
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

  const particles = [];
  let fxCanvas = null;
  let fxCtx = null;
  let fxLoopRunning = false;
  let lastFxEmitTime = 0;

  let speakerCanvas = null;
  let speakerCtx = null;
  let speakerAnimId = null;
  let speakerPhase = 0;
  let speakerFreqData = null;
  let bassCloneArmed = false;

  function getSafeState() {
    if (typeof state === "undefined" || !state) return null;
    if (!Array.isArray(state.eqGains) || state.eqGains.length !== 10) {
      state.eqGains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }
    if (!Array.isArray(state.acousticGains) || state.acousticGains.length !== 10) {
      state.acousticGains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }
    if (typeof state.bassDb !== "number") state.bassDb = 0;
    if (typeof state.trebleDb !== "number") state.trebleDb = 0;
    if (typeof state.autoBassBoost !== "boolean") {
      state.autoBassBoost = localStorage.getItem("admusic_autobass") === "1";
    }
    return state;
  }

  function removeLegacyWaveCanvasIfAny() {
    const oldWave = document.getElementById("adAutoBassWaveBg");
    if (oldWave) oldWave.remove();
  }

  /* ==================== STYLES FOR LINKED BAR, DOT CLONE & CORE SPEAKERS ==================== */
  function injectEqInteractiveStyles() {
    if (document.getElementById("adEqInteractiveStyles")) return;
    const style = document.createElement("style");
    style.id = "adEqInteractiveStyles";
    style.textContent = `
      .eq-btn-spark-flash {
        box-shadow: 0 0 14px rgba(0, 245, 212, 0.85), 0 0 24px rgba(168, 85, 247, 0.65) !important;
        border-color: #00f5d4 !important;
        transform: scale(0.96);
        transition: transform 0.1s ease, box-shadow 0.15s ease !important;
      }

      /* Center Line Transformed into Interactive Linked Bass+Treble Fader Bar */
      .eq-knobs-vsep.ad-linked-bar {
        position: relative !important;
        width: 24px !important;
        height: 126px !important;
        background: rgba(15, 23, 42, 0.88) !important;
        border: 1.5px solid rgba(0, 245, 212, 0.45) !important;
        border-radius: 999px !important;
        cursor: ns-resize !important;
        touch-action: none !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        box-shadow: inset 0 0 10px rgba(0, 0, 0, 0.75), 0 0 14px rgba(168, 85, 247, 0.25) !important;
        overflow: visible !important;
        flex-shrink: 0 !important;
      }

      .ad-linked-bar-track {
        position: absolute;
        width: 4px;
        height: 98px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.12);
        pointer-events: none;
      }

      .ad-linked-bar-fill {
        position: absolute;
        left: 50%;
        width: 5px;
        transform: translateX(-50%);
        border-radius: 999px;
        background: linear-gradient(180deg, #00f5d4, #a855f7);
        box-shadow: 0 0 10px #00f5d4, 0 0 14px #a855f7;
        pointer-events: none;
        transition: height 0.04s linear, top 0.04s linear;
      }

      .ad-linked-bar-thumb {
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 28px;
        height: 16px;
        border-radius: 999px;
        background: linear-gradient(135deg, #a855f7, #00f5d4);
        border: 2px solid #ffffff;
        box-shadow: 0 0 12px #00f5d4, 0 0 18px #a855f7;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 8.5px;
        font-weight: 900;
        color: #030712;
        letter-spacing: -0.5px;
        pointer-events: none;
      }

      .ad-linked-bar-tag {
        position: absolute;
        bottom: -18px;
        left: 50%;
        transform: translateX(-50%);
        font-size: 9px;
        font-weight: 700;
        color: #38bdf8;
        white-space: nowrap;
        text-shadow: 0 0 6px rgba(56, 189, 248, 0.65);
        pointer-events: none;
      }

      /* Auto Bass Boost Bar + Tiny Dot Clone Button */
      .ad-autobass-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 12px;
        margin: 8px 0 4px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(168, 85, 247, 0.14), rgba(0, 245, 212, 0.12));
        border: 1px solid rgba(0, 245, 212, 0.35);
      }
      .ad-autobass-bar.active {
        box-shadow: 0 0 18px rgba(0, 245, 212, 0.32), inset 0 0 12px rgba(168, 85, 247, 0.25);
        border-color: #00f5d4;
      }

      .ad-bass-dot-clone {
        width: 16px;
        height: 16px;
        min-width: 16px;
        border-radius: 50%;
        border: 1.5px solid #f59e0b;
        background: radial-gradient(circle at 35% 35%, #fde047, #f97316 65%, #9a3412);
        box-shadow: 0 0 10px rgba(245, 158, 11, 0.8), 0 0 18px rgba(239, 68, 68, 0.45);
        cursor: pointer;
        padding: 0;
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .ad-bass-dot-clone:hover {
        transform: scale(1.18);
      }
      .ad-bass-dot-clone.armed {
        border-color: #ef4444;
        box-shadow: 0 0 14px #ef4444, 0 0 24px #f59e0b;
        transform: scale(1.22);
      }

      .ad-bass-warning-banner {
        margin-top: 6px;
        padding: 8px 10px;
        border-radius: 10px;
        background: rgba(239, 68, 68, 0.16);
        border: 1px solid rgba(248, 113, 113, 0.65);
        color: #fecaca;
        font-size: 11px;
        line-height: 1.35;
        box-shadow: 0 0 14px rgba(239, 68, 68, 0.25);
      }
      .ad-bass-warning-banner.hidden {
        display: none;
      }
    `;
    document.head.appendChild(style);
  }

  /* ==================== PARTICLE ENGINE: NEON SPARKS & SMOKE ==================== */
  function ensureFxOverlayCanvas() {
    if (fxCanvas && document.body.contains(fxCanvas)) return;
    fxCanvas = document.createElement("canvas");
    fxCanvas.id = "adEqFxOverlay";
    fxCanvas.style.cssText = `
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 9998;
    `;
    document.body.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext("2d");

    const resize = () => {
      if (!fxCanvas) return;
      fxCanvas.width = window.innerWidth;
      fxCanvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
  }

  function startFxLoop() {
    if (fxLoopRunning) return;
    fxLoopRunning = true;

    function tick() {
      if (!fxCtx || !fxCanvas) {
        fxLoopRunning = false;
        return;
      }
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        if (p.type === "spark") {
          p.vy += 0.08;
          fxCtx.save();
          fxCtx.globalAlpha = Math.max(0, p.life);
          fxCtx.strokeStyle = p.color;
          fxCtx.shadowColor = p.color;
          fxCtx.shadowBlur = 10;
          fxCtx.lineWidth = p.size;
          fxCtx.lineCap = "round";
          fxCtx.beginPath();
          fxCtx.moveTo(p.x, p.y);
          fxCtx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4);
          fxCtx.stroke();
          fxCtx.restore();
        } else if (p.type === "smoke") {
          p.radius += p.grow;
          p.vx *= 0.97;
          p.vy -= 0.025;
          fxCtx.save();
          fxCtx.globalAlpha = Math.max(0, p.life * 0.36);
          const grad = fxCtx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius);
          grad.addColorStop(0, p.color);
          grad.addColorStop(0.55, p.color2);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          fxCtx.fillStyle = grad;
          fxCtx.beginPath();
          fxCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
        }
      }

      if (particles.length > 0) {
        requestAnimationFrame(tick);
      } else {
        fxLoopRunning = false;
      }
    }

    requestAnimationFrame(tick);
  }

  function spawnNeonSparks(x, y, primaryColor = "#00f5d4", count = 14) {
    ensureFxOverlayCanvas();
    const palette = [primaryColor, "#38bdf8", "#a855f7", "#f0abfc", "#ffffff"];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 1.8 + Math.random() * 4.2;
      particles.push({
        type: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        size: 1.6 + Math.random() * 1.8,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1,
        decay: 0.035 + Math.random() * 0.025
      });
    }
    startFxLoop();
  }

  function spawnKnobSparkAndSmoke(dialEl, angleDeg, colorMain = "#a855f7", colorAlt = "#00f5d4") {
    if (!dialEl) return;
    const now = performance.now();
    if (now - lastFxEmitTime < 28) return;
    lastFxEmitTime = now;

    ensureFxOverlayCanvas();
    const rect = dialEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const r = rect.width * 0.44;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const edgeX = cx + Math.cos(rad) * r;
    const edgeY = cy + Math.sin(rad) * r;

    for (let i = 0; i < 5; i++) {
      const spread = rad + (Math.random() - 0.5) * 1.3;
      const speed = 1.6 + Math.random() * 3.4;
      particles.push({
        type: "spark",
        x: edgeX,
        y: edgeY,
        vx: Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed - 0.5,
        size: 1.7 + Math.random() * 1.4,
        color: i % 2 === 0 ? colorMain : colorAlt,
        life: 1,
        decay: 0.045 + Math.random() * 0.025
      });
    }

    for (let j = 0; j < 2; j++) {
      particles.push({
        type: "smoke",
        x: edgeX + (Math.random() - 0.5) * 14,
        y: edgeY + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -0.6 - Math.random() * 0.9,
        radius: 7 + Math.random() * 6,
        grow: 0.55 + Math.random() * 0.35,
        color: colorMain,
        color2: colorAlt,
        life: 1,
        decay: 0.022 + Math.random() * 0.012
      });
    }

    startFxLoop();
  }

  /* ==================== 2 PUMPING BASS SPEAKERS ABOVE CORE PLAY BUTTON ==================== */
  function ensureCoreBassSpeakers() {
    const transportRow = document.querySelector("#playerTab .transport-row");
    const playBtn = document.getElementById("playPauseBtn");
    if (!transportRow || !playBtn) return;

    transportRow.style.position = "relative";

    if (!speakerCanvas || !transportRow.contains(speakerCanvas)) {
      speakerCanvas = document.createElement("canvas");
      speakerCanvas.id = "adCoreBassSpeakersCanvas";
      speakerCanvas.width = 240;
      speakerCanvas.height = 76;
      speakerCanvas.style.cssText = `
        position: absolute;
        left: 50%;
        top: -54px;
        transform: translateX(-50%);
        width: 224px;
        height: 68px;
        pointer-events: none;
        z-index: 6;
      `;
      transportRow.appendChild(speakerCanvas);
      speakerCtx = speakerCanvas.getContext("2d");
    }

    if (!speakerAnimId) {
      startCoreBassSpeakersLoop();
    }
  }

  function drawSinglePumpingSpeaker(ctx, cx, cy, pumpAmount, side, bassEnergy) {
    const dir = side === "left" ? -1 : 1;
    const coneScale = 1 + pumpAmount * 0.24;

    // 1. Expanding extra bass waves coming out of the speaker cone
    for (let w = 0; w < 3; w++) {
      const waveProg = ((speakerPhase * 0.22 + w * 0.33) % 1);
      const waveRadius = 15 + waveProg * 28;
      const waveAlpha = (1 - waveProg) * (0.25 + bassEnergy * 0.65);

      ctx.save();
      ctx.beginPath();
      const startAng = side === "left" ? Math.PI * 0.65 : -Math.PI * 0.35;
      const endAng = side === "left" ? Math.PI * 1.35 : Math.PI * 0.35;
      ctx.arc(cx + dir * 6, cy, waveRadius, startAng, endAng);
      ctx.strokeStyle = w % 2 === 0 ? `rgba(0, 245, 212, ${waveAlpha.toFixed(3)})` : `rgba(168, 85, 247, ${waveAlpha.toFixed(3)})`;
      ctx.lineWidth = 2.2 - waveProg * 1.1;
      ctx.shadowColor = w % 2 === 0 ? "#00f5d4" : "#a855f7";
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Speaker cabinet housing
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(coneScale, coneScale);

    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.strokeStyle = "#00f5d4";
    ctx.shadowColor = "#a855f7";
    ctx.shadowBlur = 12 + pumpAmount * 14;
    ctx.lineWidth = 1.8;

    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 28, 7);
    ctx.fill();
    ctx.stroke();

    // Outer woofer ring
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.strokeStyle = "#a855f7";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pumping inner dust cap
    ctx.beginPath();
    ctx.arc(0, 0, 4.2 + pumpAmount * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = "#00f5d4";
    ctx.fill();

    ctx.restore();
  }

  function startCoreBassSpeakersLoop() {
    if (!speakerCtx) return;

    function tickSpeakers() {
      speakerAnimId = requestAnimationFrame(tickSpeakers);
      if (!speakerCtx || !speakerCanvas) return;

      const s = getSafeState();
      const hasAnalyser = typeof analyserNode !== "undefined" && analyserNode;
      let bassEnergy = 0;

      if (s?.isPlaying && !s.isRadioMode && hasAnalyser) {
        if (!speakerFreqData || speakerFreqData.length !== analyserNode.frequencyBinCount) {
          speakerFreqData = new Uint8Array(analyserNode.frequencyBinCount);
        }
        analyserNode.getByteFrequencyData(speakerFreqData);
        let sum = 0;
        for (let i = 0; i < 7; i++) sum += speakerFreqData[i] || 0;
        bassEnergy = Math.min(1, sum / (7 * 225));
      } else if (s?.isPlaying) {
        bassEnergy = 0.35 + Math.abs(Math.sin(speakerPhase * 1.4)) * 0.45;
      } else {
        bassEnergy = 0.08;
      }

      const boostMult = s?.autoBassBoost ? 1.35 : 1.0;
      const pump = Math.min(1.25, (bassEnergy * 0.85 + Math.max(0, (s?.bassDb || 0) / 20)) * boostMult);
      speakerPhase += 0.08 + pump * 0.14;

      speakerCtx.clearRect(0, 0, speakerCanvas.width, speakerCanvas.height);

      // Left speaker just above-left of thumb/play button, Right speaker just above-right
      drawSinglePumpingSpeaker(speakerCtx, 52, 42, pump, "left", bassEnergy * boostMult);
      drawSinglePumpingSpeaker(speakerCtx, 188, 42, pump, "right", bassEnergy * boostMult);
    }

    tickSpeakers();
  }

  /* ==================== AUTO BASS BOOST + TINY DOT CLONE WITH WARNING ==================== */
  function triggerBassBoostWarning(messageText) {
    const warnEl = document.getElementById("adBassBoostWarningBox");
    if (warnEl) {
      warnEl.textContent = messageText;
      warnEl.classList.remove("hidden");
    }
    if (typeof showToast === "function") {
      showToast(messageText);
    }
  }

  function setAutoBassBoost(enabled) {
    removeLegacyWaveCanvasIfAny();
    const s = getSafeState();
    if (!s) return;
    s.autoBassBoost = Boolean(enabled);
    localStorage.setItem("admusic_autobass", s.autoBassBoost ? "1" : "0");

    const bar = document.getElementById("autoBassBarWrap");
    const chk = document.getElementById("autoBassBoostToggle");
    const dotBtn = document.getElementById("adBassDotCloneBtn");
    if (bar) bar.classList.toggle("active", s.autoBassBoost);
    if (chk) chk.checked = s.autoBassBoost;
    if (dotBtn) dotBtn.classList.toggle("armed", s.autoBassBoost);

    if (s.autoBassBoost) {
      if (typeof initAudioGraph === "function") initAudioGraph();
      if (s.bassDb < 5) {
        updateRotaryKnobUI("bass", 6, false);
      }
      if (typeof showToast === "function") showToast("Auto Bass Boost ON • Speakers Pumping");
    } else {
      bassCloneArmed = false;
      if (typeof showToast === "function") showToast("Auto Bass Boost OFF");
    }
    applyEffectiveEqToAudio();
  }

  function injectAutoBassBoostControl() {
    removeLegacyWaveCanvasIfAny();
    const shell = document.querySelector("#eqTab .eq-neon-shell");
    const divider = shell?.querySelector(".eq-neon-divider");
    if (!shell || !divider) return;

    if (!document.getElementById("autoBassBarWrap")) {
      const s = getSafeState();
      const wrap = document.createElement("div");
      wrap.id = "autoBassBarWrap";
      wrap.className = "ad-autobass-bar" + (s?.autoBassBoost ? " active" : "");
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:15px;">⚡</span>
          <div>
            <div style="font-size:12.5px;font-weight:700;color:#f8fafc;">Auto Bass Boost</div>
            <div style="font-size:10px;color:#38bdf8;">Dynamic Low-End + Dual Speaker Pump</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <button type="button" id="adBassDotCloneBtn" class="ad-bass-dot-clone ${s?.autoBassBoost ? "armed" : ""}" title="Bass Boost Warning Dot — Press to warn / toggle"></button>
          <label class="switch">
            <input type="checkbox" id="autoBassBoostToggle" ${s?.autoBassBoost ? "checked" : ""} />
            <span class="slider"></span>
          </label>
        </div>
      `;

      const warnBox = document.createElement("div");
      warnBox.id = "adBassBoostWarningBox";
      warnBox.className = "ad-bass-warning-banner hidden";

      divider.parentNode.insertBefore(wrap, divider);
      divider.parentNode.insertBefore(warnBox, divider);

      const toggle = document.getElementById("autoBassBoostToggle");
      if (toggle) {
        toggle.addEventListener("change", e => {
          const rect = wrap.getBoundingClientRect();
          spawnNeonSparks(rect.right - 28, rect.top + rect.height / 2, "#00f5d4", 16);
          setAutoBassBoost(e.target.checked);
        });
      }

      const dotBtn = document.getElementById("adBassDotCloneBtn");
      if (dotBtn) {
        dotBtn.addEventListener("click", e => {
          e.preventDefault();
          const rect = dotBtn.getBoundingClientRect();
          spawnNeonSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, "#f59e0b", 16);

          const curState = getSafeState();
          if (!curState?.autoBassBoost && !bassCloneArmed) {
            bassCloneArmed = true;
            triggerBassBoostWarning("⚠️ Warning: High Bass Boost speakers aur earphones par heavy pressure daal sakta hai. Confirm karne ke liye dot par dobara press karein.");
          } else {
            const nextVal = !curState?.autoBassBoost;
            bassCloneArmed = false;
            const warnEl = document.getElementById("adBassBoostWarningBox");
            if (warnEl) warnEl.classList.add("hidden");
            setAutoBassBoost(nextVal);
          }
        });
      }
    }
  }

  /* ==================== APPLY EFFECTIVE EQ & FX TO AUDIO (NO EXTRA VOLUME BOOST) ==================== */
  function applyEffectiveEqToAudio() {
    const s = getSafeState();
    if (!s) return;

    const eqOn = document.getElementById("eqMasterToggle")?.checked ?? true;
    const fxOn = document.getElementById("fxMasterToggle")?.checked ?? true;

    const bassShelf = eqOn ? s.bassDb : 0;
    const trebleShelf = eqOn ? s.trebleDb : 0;
    const autoBassExtra = eqOn && s.autoBassBoost ? 4.5 : 0;

    if (typeof eqFilters !== "undefined" && Array.isArray(eqFilters) && eqFilters.length) {
      eqFilters.forEach((filter, i) => {
        const baseBand = eqOn ? (s.eqGains[i] || 0) : 0;
        const acBand = fxOn ? (s.acousticGains[i] || 0) : 0;

        let extra = 0;
        if (i === 0) extra = bassShelf + autoBassExtra;
        else if (i === 1) extra = bassShelf * 0.8 + autoBassExtra * 0.75;
        else if (i === 2) extra = bassShelf * 0.35 + autoBassExtra * 0.3;
        else if (i === eqFilters.length - 3) extra = trebleShelf * 0.35;
        else if (i === eqFilters.length - 2) extra = trebleShelf * 0.8;
        else if (i === eqFilters.length - 1) extra = trebleShelf;

        const finalGain = Math.max(-18, Math.min(18, baseBand + acBand + extra));
        if (typeof audioCtx !== "undefined" && audioCtx) {
          filter.gain.setTargetAtTime(finalGain, audioCtx.currentTime, 0.02);
        } else {
          filter.gain.value = finalGain;
        }
      });
    }

    const compVal = Number(document.getElementById("compSlider")?.value ?? 4);
    if (typeof compressorNode !== "undefined" && compressorNode) {
      if (fxOn) {
        compressorNode.threshold.value = -10 - compVal * 2.2;
        compressorNode.ratio.value = 1.5 + compVal * 0.65;
      } else {
        compressorNode.threshold.value = -12;
        compressorNode.ratio.value = 1.2;
      }
    }

    const tempoVal = Number(document.getElementById("tempoSlider")?.value ?? 1.0);
    if (typeof audio !== "undefined" && audio) {
      audio.playbackRate = fxOn ? tempoVal : 1.0;
    }

    // Safety check: ensure no hidden extra volume boost is applied when boostSlider is at 100%
    const boostSlider = document.getElementById("boostSlider");
    if (boostSlider && typeof boostGain !== "undefined" && boostGain && typeof audioCtx !== "undefined" && audioCtx) {
      const bPct = Number(boostSlider.value || 100);
      boostGain.gain.setTargetAtTime(bPct / 100, audioCtx.currentTime, 0.02);
    }
  }

  function syncEqSlidersUI() {
    const s = getSafeState();
    if (!s) return;
    document.querySelectorAll("#eqBandsGrid input[type='range']").forEach(inp => {
      const idx = Number(inp.dataset.band);
      if (!Number.isNaN(idx)) inp.value = s.eqGains[idx] ?? 0;
    });
  }

  /* ==================== ROTARY KNOBS + CENTER LINKED BAR ==================== */
  function describeArc(cx, cy, radius, startAngle, endAngle) {
    if (Math.abs(endAngle - startAngle) < 0.5) return "";
    const startRad = ((startAngle - 90) * Math.PI) / 180;
    const endRad = ((endAngle - 90) * Math.PI) / 180;
    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy + radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy + radius * Math.sin(endRad);
    const sweepFlag = endAngle >= startAngle ? 1 : 0;
    const largeArcFlag = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} ${sweepFlag} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  function updateMasterLinkedBarUI() {
    const s = getSafeState();
    if (!s) return;
    const avgDb = Math.round((s.bassDb + s.trebleDb) / 2);
    const norm = (avgDb + 10) / 20;
    const thumb = document.getElementById("adLinkedBarThumb");
    const fill = document.getElementById("adLinkedBarFill");

    if (thumb) {
      const topPct = (1 - norm) * 82 + 9;
      thumb.style.top = `${topPct.toFixed(1)}%`;
      thumb.textContent = avgDb > 0 ? `+${avgDb}` : `${avgDb}`;
    }
    if (fill) {
      if (avgDb >= 0) {
        const hPct = (avgDb / 10) * 44;
        fill.style.top = `${(50 - hPct).toFixed(1)}%`;
        fill.style.height = `${hPct.toFixed(1)}%`;
      } else {
        const hPct = (Math.abs(avgDb) / 10) * 44;
        fill.style.top = "50%";
        fill.style.height = `${hPct.toFixed(1)}%`;
      }
    }
  }

  function updateRotaryKnobUI(type, dbValue, emitParticles = false) {
    const s = getSafeState();
    if (!s) return;
    const clamped = Math.max(-10, Math.min(10, Math.round(dbValue)));
    const angle = (clamped / 10) * 135;

    if (type === "bass") {
      s.bassDb = clamped;
      const dial = document.getElementById("bassDial");
      const arc = document.getElementById("bassArcPath");
      const lbl = document.getElementById("bassDbVal");
      if (dial) dial.style.transform = `rotate(${angle}deg)`;
      if (arc) arc.setAttribute("d", describeArc(70, 70, 56, 0, angle));
      if (lbl) lbl.textContent = `${clamped > 0 ? "+" : ""}${clamped} dB`;
      if (emitParticles && dial) {
        spawnKnobSparkAndSmoke(dial, angle, "#a855f7", "#e879f9");
      }
    } else {
      s.trebleDb = clamped;
      const dial = document.getElementById("trebleDial");
      const arc = document.getElementById("trebleArcPath");
      const lbl = document.getElementById("trebleDbVal");
      if (dial) dial.style.transform = `rotate(${angle}deg)`;
      if (arc) arc.setAttribute("d", describeArc(70, 70, 56, 0, angle));
      if (lbl) lbl.textContent = `${clamped > 0 ? "+" : ""}${clamped} dB`;
      if (emitParticles && dial) {
        spawnKnobSparkAndSmoke(dial, angle, "#00f5d4", "#38bdf8");
      }
    }

    updateMasterLinkedBarUI();
    applyEffectiveEqToAudio();
  }

  function bindRotaryKnob(unitId, type) {
    const unit = document.getElementById(unitId);
    if (!unit || unit.dataset.knobBound === "1") return;
    unit.dataset.knobBound = "1";

    let dragging = false;
    let startY = 0;
    let startVal = 0;

    const onStart = clientY => {
      const s = getSafeState();
      if (!s) return;
      if (typeof initAudioGraph === "function") initAudioGraph();
      dragging = true;
      startY = clientY;
      startVal = type === "bass" ? s.bassDb : s.trebleDb;
    };

    const onMove = clientY => {
      if (!dragging) return;
      const deltaY = startY - clientY;
      const nextVal = startVal + Math.round(deltaY / 7);
      updateRotaryKnobUI(type, nextVal, true);
    };

    const onEnd = () => {
      dragging = false;
    };

    unit.addEventListener("mousedown", e => {
      e.preventDefault();
      onStart(e.clientY);
    });
    window.addEventListener("mousemove", e => onMove(e.clientY));
    window.addEventListener("mouseup", onEnd);

    unit.addEventListener("touchstart", e => {
      if (e.touches[0]) onStart(e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchmove", e => {
      if (dragging && e.touches[0]) onMove(e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchend", onEnd);

    unit.addEventListener("dblclick", () => {
      updateRotaryKnobUI(type, 0, true);
    });
  }

  function setupCenterLinkedBassTrebleBar() {
    const vsep = document.querySelector("#eqTab .eq-knobs-vsep");
    if (!vsep || vsep.dataset.linkedBarBound === "1") return;
    vsep.dataset.linkedBarBound = "1";
    vsep.classList.add("ad-linked-bar");
    vsep.title = "Drag Up/Down: Move Bass & Treble Together (-10 dB to +10 dB)";

    vsep.innerHTML = `
      <div class="ad-linked-bar-track"></div>
      <div class="ad-linked-bar-fill" id="adLinkedBarFill"></div>
      <div class="ad-linked-bar-thumb" id="adLinkedBarThumb">0</div>
      <span class="ad-linked-bar-tag">LINKED</span>
    `;

    let dragging = false;

    const updateFromClientY = clientY => {
      const rect = vsep.getBoundingClientRect();
      const relY = Math.max(0, Math.min(rect.height, clientY - rect.top));
      const ratio = 1 - relY / rect.height;
      const targetDb = Math.round(ratio * 20 - 10);

      if (typeof initAudioGraph === "function") initAudioGraph();
      updateRotaryKnobUI("bass", targetDb, true);
      updateRotaryKnobUI("treble", targetDb, true);
    };

    vsep.addEventListener("mousedown", e => {
      e.preventDefault();
      dragging = true;
      const rect = vsep.getBoundingClientRect();
      spawnNeonSparks(rect.left + rect.width / 2, e.clientY, "#00f5d4", 12);
      updateFromClientY(e.clientY);
    });
    window.addEventListener("mousemove", e => {
      if (dragging) updateFromClientY(e.clientY);
    });
    window.addEventListener("mouseup", () => {
      dragging = false;
    });

    vsep.addEventListener("touchstart", e => {
      if (!e.touches[0]) return;
      dragging = true;
      const rect = vsep.getBoundingClientRect();
      spawnNeonSparks(rect.left + rect.width / 2, e.touches[0].clientY, "#00f5d4", 12);
      updateFromClientY(e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchmove", e => {
      if (dragging && e.touches[0]) updateFromClientY(e.touches[0].clientY);
    }, { passive: true });
    window.addEventListener("touchend", () => {
      dragging = false;
    });

    vsep.addEventListener("dblclick", () => {
      updateRotaryKnobUI("bass", 0, true);
      updateRotaryKnobUI("treble", 0, true);
    });

    updateMasterLinkedBarUI();
  }

  /* ==================== BIND ALL EQ BUTTONS, SLIDERS & SWITCHES ==================== */
  function attachButtonNeonSpark(el, color = "#00f5d4") {
    if (!el || el.dataset.sparkBound === "1") return;
    el.dataset.sparkBound = "1";

    const trigger = e => {
      const rect = el.getBoundingClientRect();
      const pt = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      const x = pt.clientX || rect.left + rect.width / 2;
      const y = pt.clientY || rect.top + rect.height / 2;
      spawnNeonSparks(x, y, color, 14);
      el.classList.add("eq-btn-spark-flash");
      setTimeout(() => el.classList.remove("eq-btn-spark-flash"), 180);
    };

    el.addEventListener("pointerdown", trigger);
    el.addEventListener("touchstart", trigger, { passive: true });
  }

  function bindAllEqControls() {
    removeLegacyWaveCanvasIfAny();
    const s = getSafeState();
    if (!s) return;

    injectEqInteractiveStyles();
    if (typeof initEqBandsGrid === "function") initEqBandsGrid();
    injectAutoBassBoostControl();
    setupCenterLinkedBassTrebleBar();
    ensureCoreBassSpeakers();

    const eqToggle = document.getElementById("eqMasterToggle");
    if (eqToggle && eqToggle.dataset.eqBound !== "1") {
      eqToggle.dataset.eqBound = "1";
      attachButtonNeonSpark(eqToggle.parentElement, "#a855f7");
      eqToggle.addEventListener("change", () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        applyEffectiveEqToAudio();
      });
    }

    const fxToggle = document.getElementById("fxMasterToggle");
    if (fxToggle && fxToggle.dataset.eqBound !== "1") {
      fxToggle.dataset.eqBound = "1";
      attachButtonNeonSpark(fxToggle.parentElement, "#00f5d4");
      fxToggle.addEventListener("change", () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        applyEffectiveEqToAudio();
      });
    }

    document.querySelectorAll(".eq-preset-btn").forEach(btn => {
      attachButtonNeonSpark(btn, "#a855f7");
      if (btn.dataset.eqBound === "1") return;
      btn.dataset.eqBound = "1";
      btn.addEventListener("click", e => {
        e.preventDefault();
        const currentBtn = e.currentTarget;
        if (typeof initAudioGraph === "function") initAudioGraph();
        document.querySelectorAll(".eq-preset-btn").forEach(b => b.classList.remove("active"));
        currentBtn.classList.add("active");
        const presetName = currentBtn.dataset.preset;
        const gains = LOCAL_EQ_PRESETS[presetName] || LOCAL_EQ_PRESETS.normal;
        s.eqGains = [...gains];
        syncEqSlidersUI();
        applyEffectiveEqToAudio();
      });
    });

    document.querySelectorAll("#eqBandsGrid input[type='range']").forEach(inp => {
      if (inp.dataset.eqBound === "1") return;
      inp.dataset.eqBound = "1";
      inp.addEventListener("input", () => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        const idx = Number(inp.dataset.band);
        s.eqGains[idx] = Number(inp.value);
        document.querySelectorAll(".eq-preset-btn").forEach(b => b.classList.remove("active"));
        applyEffectiveEqToAudio();
      });
      inp.addEventListener("pointerdown", e => {
        spawnNeonSparks(e.clientX, e.clientY, "#38bdf8", 8);
      });
    });

    const tempoSlider = document.getElementById("tempoSlider");
    if (tempoSlider && tempoSlider.dataset.eqBound !== "1") {
      tempoSlider.dataset.eqBound = "1";
      tempoSlider.addEventListener("input", e => {
        const val = Number(e.target.value);
        const lbl = document.getElementById("tempoVal");
        if (lbl) lbl.textContent = val.toFixed(2).replace(/\.00$/, ".0") + "x";
        applyEffectiveEqToAudio();
      });
    }

    const compSlider = document.getElementById("compSlider");
    if (compSlider && compSlider.dataset.eqBound !== "1") {
      compSlider.dataset.eqBound = "1";
      compSlider.addEventListener("input", e => {
        if (typeof initAudioGraph === "function") initAudioGraph();
        const val = Number(e.target.value);
        const lbl = document.getElementById("compVal");
        if (lbl) lbl.textContent = String(val);
        applyEffectiveEqToAudio();
      });
    }

    document.querySelectorAll("#acousticGrid .ac-btn, .acoustic-grid .ac-btn").forEach(btn => {
      attachButtonNeonSpark(btn, "#00f5d4");
      if (btn.dataset.eqBound === "1") return;
      btn.dataset.eqBound = "1";
      btn.addEventListener("click", e => {
        e.preventDefault();
        const currentBtn = e.currentTarget;
        const mode = currentBtn.dataset.ac;
        if (!mode) return;

        document.querySelectorAll("#acousticGrid .ac-btn, .acoustic-grid .ac-btn").forEach(b => {
          b.classList.remove("active");
        });
        currentBtn.classList.add("active");

        s.activeAcousticMode = mode;
        s.acousticGains = [...(LOCAL_ACOUSTIC_PRESETS[mode] || LOCAL_ACOUSTIC_PRESETS.pure)];

        if (typeof initAudioGraph === "function") {
          initAudioGraph();
          if (typeof audioCtx !== "undefined" && audioCtx && audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
        }
        applyEffectiveEqToAudio();
      });
    });

    bindRotaryKnob("bassKnobUnit", "bass");
    bindRotaryKnob("trebleKnobUnit", "treble");
    updateRotaryKnobUI("bass", s.bassDb, false);
    updateRotaryKnobUI("treble", s.trebleDb, false);
  }

  window.applyEffectiveEqToAudio = applyEffectiveEqToAudio;
  window.syncEqSlidersUI = syncEqSlidersUI;
  window.updateRotaryKnobUI = updateRotaryKnobUI;
  window.setAutoBassBoost = setAutoBassBoost;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(bindAllEqControls, 80));
  } else {
    setTimeout(bindAllEqControls, 80);
  }
})();
