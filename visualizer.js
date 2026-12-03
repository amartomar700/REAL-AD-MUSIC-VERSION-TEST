/**
 * AD Music PWA — 360° Circular Visualizer & Neon Dancer Engine (visualizer.js)
 * Handles:
 * 1. Centered 360° cyan-to-purple circular spectrum visualizer & static ring
 * 2. Beat-reactive glow pulse on the cover disc
 * 3. Tap-to-dance beat-reactive neon dancer inside the circle
 */

(function initAdVisualizerModule() {
  let visCanvas = null;
  let visCtx = null;
  let visAnimId = null;
  let visPhase = 0;

  let beatRingData = null;
  let beatRingLoopStarted = false;

  let dancerActive = false;
  let dancerAnimId = null;
  let dancerFreqData = null;
  let dancePhase = 0;

  function getSafeState() {
    return typeof state !== "undefined" && state ? state : {};
  }

  function injectVisualizerStyles() {
    if (document.getElementById("adVisualizerStyles")) return;
    const st = document.createElement("style");
    st.id = "adVisualizerStyles";
    st.textContent = `
      .beat-ring-active {
        box-shadow: 0 0 calc(22px + var(--beat-glow, 0px)) rgba(168, 85, 247, 0.85),
                    0 0 calc(38px + var(--beat-glow, 0px)) rgba(56, 189, 248, 0.55) !important;
        transform: scale(calc(1 + var(--beat-scale, 0)));
        transition: transform 0.06s ease-out, box-shadow 0.06s ease-out !important;
      }
      #adDancerOverlay {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) scale(0.7);
        width: 152px;
        height: 152px;
        border-radius: 50%;
        z-index: 5;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(circle at 50% 35%, rgba(28, 16, 56, 0.92), rgba(6, 12, 26, 0.96));
        border: 2px solid rgba(0, 245, 212, 0.65);
        box-shadow: inset 0 0 24px rgba(168, 85, 247, 0.55), 0 0 20px rgba(0, 245, 212, 0.45);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.25s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
        overflow: hidden;
      }
      #adDancerOverlay.active {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1);
      }
      .ad-dancer-floor {
        position: absolute;
        bottom: 16px;
        width: 84px;
        height: 16px;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, rgba(0, 245, 212, 0.65) 0%, rgba(168, 85, 247, 0.25) 55%, transparent 75%);
        filter: blur(2px);
      }
      .ad-dancer-note {
        position: absolute;
        font-size: 13px;
        font-weight: 800;
        color: #00f5d4;
        text-shadow: 0 0 8px #a855f7;
        animation: adNoteFloat 1.8s infinite ease-in-out;
        opacity: 0.85;
      }
      @keyframes adNoteFloat {
        0%, 100% { transform: translateY(0px) rotate(-8deg); opacity: 0.5; }
        50%      { transform: translateY(-9px) rotate(10deg); opacity: 1; }
      }
    `;
    document.head.appendChild(st);
  }

  /* ==================== 360° CIRCULAR VISUALIZER ==================== */
  function initCircularVisualizer() {
    injectVisualizerStyles();
    const coverImg = document.getElementById("playerCoverImg");
    const coverFb = document.getElementById("playerCoverFallback");
    if (!coverImg || !coverFb) return;

    const parent = coverImg.parentElement;
    if (!parent) return;

    parent.style.cssText = `
      position: relative;
      width: 260px;
      height: 260px;
      margin: 4px auto;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      overflow: visible !important;
    `;

    [coverImg, coverFb].forEach(el => {
      el.style.position = "absolute";
      el.style.top = "50%";
      el.style.left = "50%";
      el.style.transform = "translate(-50%, -50%)";
      el.style.width = "152px";
      el.style.height = "152px";
      el.style.borderRadius = "50%";
      el.style.objectFit = "cover";
      el.style.zIndex = "2";
      el.style.margin = "0";
      el.style.boxShadow = "0 0 24px rgba(0, 245, 212, 0.35), 0 0 36px rgba(168, 85, 247, 0.35)";
      el.style.border = "2.5px solid rgba(255, 255, 255, 0.22)";
    });

    coverImg.style.display = "none";
    coverFb.style.display = "flex";
    coverFb.style.alignItems = "center";
    coverFb.style.justifyContent = "center";

    if (!document.getElementById("visualizerRingCanvas")) {
      visCanvas = document.createElement("canvas");
      visCanvas.id = "visualizerRingCanvas";
      visCanvas.width = 290;
      visCanvas.height = 290;
      visCanvas.style.cssText = `
        position: absolute;
        width: 270px;
        height: 270px;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 1;
        pointer-events: none;
      `;
      parent.insertBefore(visCanvas, coverImg);
    } else {
      visCanvas = document.getElementById("visualizerRingCanvas");
    }

    visCtx = visCanvas.getContext("2d");
    drawStaticRing();
    setupCircleDancer();
    startBeatRingVisualizer();
  }

  function drawStaticRing() {
    if (!visCtx) return;
    const cx = 145, cy = 145, radius = 85;
    visCtx.clearRect(0, 0, 290, 290);

    const grad = visCtx.createLinearGradient(30, 145, 260, 145);
    grad.addColorStop(0, "#00f5d4");
    grad.addColorStop(0.5, "#38bdf8");
    grad.addColorStop(1, "#a855f7");

    visCtx.beginPath();
    visCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    visCtx.strokeStyle = grad;
    visCtx.lineWidth = 2.5;
    visCtx.stroke();
  }

  function startVisualizerLoop() {
    if (!visCtx) initCircularVisualizer();
    if (!visCtx) return;
    if (visAnimId) cancelAnimationFrame(visAnimId);

    const bars = 80;
    const hasAnalyser = typeof analyserNode !== "undefined" && analyserNode;
    const freqData = hasAnalyser ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    function renderFrame() {
      const s = getSafeState();
      if (!s.isPlaying) {
        drawStaticRing();
        visAnimId = null;
        return;
      }

      visCtx.clearRect(0, 0, 290, 290);
      const cx = 145, cy = 145, baseRadius = 85;
      visPhase += 0.085;

      if (!s.isRadioMode && hasAnalyser && freqData) {
        analyserNode.getByteFrequencyData(freqData);
      }

      const grad = visCtx.createLinearGradient(30, 145, 260, 145);
      grad.addColorStop(0, "#00f5d4");
      grad.addColorStop(0.45, "#22d3ee");
      grad.addColorStop(0.55, "#818cf8");
      grad.addColorStop(1, "#a855f7");

      visCtx.beginPath();
      visCtx.arc(cx, cy, baseRadius - 2, 0, Math.PI * 2);
      visCtx.strokeStyle = grad;
      visCtx.lineWidth = 2.5;
      visCtx.stroke();

      visCtx.lineCap = "round";
      visCtx.lineWidth = 2.6;
      visCtx.strokeStyle = grad;

      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const mirrorIdx = i < bars / 2 ? i : bars - i;
        let barHeight = 5;

        if (!s.isRadioMode && freqData) {
          const bin = Math.floor((mirrorIdx / (bars / 2)) * (freqData.length * 0.65));
          const val = freqData[bin] || 0;
          barHeight = 5 + (val / 255) * 40;
        } else {
          const beat = Math.pow(Math.sin(visPhase * 1.4) * 0.5 + 0.5, 2);
          const harmonic = Math.abs(Math.sin(mirrorIdx * 0.42 + visPhase)) * Math.abs(Math.cos(mirrorIdx * 0.25 - visPhase * 1.3));
          barHeight = 5 + (harmonic * 32) + (beat * 11);
        }

        const x1 = cx + Math.cos(angle) * (baseRadius + 2);
        const y1 = cy + Math.sin(angle) * (baseRadius + 2);
        const x2 = cx + Math.cos(angle) * (baseRadius + 2 + barHeight);
        const y2 = cy + Math.sin(angle) * (baseRadius + 2 + barHeight);

        visCtx.beginPath();
        visCtx.moveTo(x1, y1);
        visCtx.lineTo(x2, y2);
        visCtx.stroke();
      }

      visAnimId = requestAnimationFrame(renderFrame);
    }

    renderFrame();
  }

  /* ==================== BEAT RING PULSE ==================== */
  function startBeatRingVisualizer() {
    if (beatRingLoopStarted) return;
    beatRingLoopStarted = true;

    function animateRing() {
      requestAnimationFrame(animateRing);
      const s = getSafeState();
      const disc = document.getElementById("playerCoverImg")?.parentElement;
      if (!disc) return;

      const isPaused = typeof audio !== "undefined" && audio ? audio.paused : true;
      if (typeof analyserNode === "undefined" || !analyserNode || (isPaused && !s.isRadioMode)) {
        disc.classList.remove("beat-ring-active");
        return;
      }

      if (!beatRingData || beatRingData.length !== analyserNode.frequencyBinCount) {
        beatRingData = new Uint8Array(analyserNode.frequencyBinCount);
      }
      analyserNode.getByteFrequencyData(beatRingData);

      let lowSum = 0;
      for (let i = 1; i < 7; i++) lowSum += beatRingData[i] || 0;
      const avg = lowSum / 6;

      if (avg > 125) {
        const intensity = (avg - 125) / 130;
        disc.classList.add("beat-ring-active");
        disc.style.setProperty("--beat-glow", `${(intensity * 26).toFixed(1)}px`);
        disc.style.setProperty("--beat-scale", `${(intensity * 0.045).toFixed(3)}`);
      } else {
        disc.style.setProperty("--beat-glow", "0px");
        disc.style.setProperty("--beat-scale", "0");
      }
    }

    animateRing();
  }

  /* ==================== TAP-TO-DANCE NEON DANCER ==================== */
  function setupCircleDancer() {
    const coverImg = document.getElementById("playerCoverImg");
    const coverFb = document.getElementById("playerCoverFallback");
    if (!coverImg || !coverFb) return;

    const parent = coverImg.parentElement;
    if (!parent || document.getElementById("adDancerOverlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "adDancerOverlay";
    overlay.innerHTML = `
      <div class="ad-dancer-floor" id="adDancerFloor"></div>
      <span class="ad-dancer-note" style="top:24px;left:26px;">♪</span>
      <span class="ad-dancer-note" style="top:28px;right:24px;animation-delay:0.6s;color:#e879f9;">♫</span>

      <svg id="adDancerSvg" viewBox="0 0 120 120" width="118" height="118" style="z-index:2;overflow:visible;">
        <defs>
          <linearGradient id="neonManGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00f5d4"/>
            <stop offset="50%" stop-color="#38bdf8"/>
            <stop offset="100%" stop-color="#c084fc"/>
          </linearGradient>
          <filter id="neonManGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.2" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        <g id="dancerBodyGroup" filter="url(#neonManGlow)" stroke="url(#neonManGrad)" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <g id="dancerHead">
            <circle cx="60" cy="26" r="10.5" fill="rgba(0,245,212,0.18)"/>
            <path d="M 48 25 A 12 12 0 0 1 72 25" stroke="#f0abfc" stroke-width="3.2"/>
            <circle cx="48" cy="26" r="3" fill="#00f5d4" stroke="none"/>
            <circle cx="72" cy="26" r="3" fill="#00f5d4" stroke="none"/>
          </g>
          <path id="dancerTorso" d="M 60 38 L 60 66" stroke-width="6"/>
          <polyline id="dancerLeftArm" points="60,44 43,36 33,22"/>
          <polyline id="dancerRightArm" points="60,44 77,52 89,40"/>
          <polyline id="dancerLeftLeg" points="60,66 47,84 41,102"/>
          <polyline id="dancerRightLeg" points="60,66 74,83 81,101"/>
        </g>
      </svg>
    `;
    parent.appendChild(overlay);

    function handleCircleTap(e) {
      e.stopPropagation();
      dancerActive = !dancerActive;
      overlay.classList.toggle("active", dancerActive);
      if (dancerActive) {
        startDancerLoop();
      } else if (dancerAnimId) {
        cancelAnimationFrame(dancerAnimId);
        dancerAnimId = null;
      }
    }

    if (coverImg.dataset.dancerBound !== "1") {
      coverImg.dataset.dancerBound = "1";
      coverImg.style.cursor = "pointer";
      coverImg.addEventListener("click", handleCircleTap);
    }
    if (coverFb.dataset.dancerBound !== "1") {
      coverFb.dataset.dancerBound = "1";
      coverFb.style.cursor = "pointer";
      coverFb.addEventListener("click", handleCircleTap);
    }
  }

  function startDancerLoop() {
    if (dancerAnimId) cancelAnimationFrame(dancerAnimId);

    const bodyG = document.getElementById("dancerBodyGroup");
    const headG = document.getElementById("dancerHead");
    const leftArm = document.getElementById("dancerLeftArm");
    const rightArm = document.getElementById("dancerRightArm");
    const leftLeg = document.getElementById("dancerLeftLeg");
    const rightLeg = document.getElementById("dancerRightLeg");
    const floor = document.getElementById("adDancerFloor");

    function animateDance() {
      if (!dancerActive) return;
      dancerAnimId = requestAnimationFrame(animateDance);

      const s = getSafeState();
      const isPlayingNow = Boolean(s.isPlaying);
      let beatPower = 0;

      if (isPlayingNow && !s.isRadioMode && typeof analyserNode !== "undefined" && analyserNode) {
        if (!dancerFreqData || dancerFreqData.length !== analyserNode.frequencyBinCount) {
          dancerFreqData = new Uint8Array(analyserNode.frequencyBinCount);
        }
        analyserNode.getByteFrequencyData(dancerFreqData);
        let low = 0;
        for (let i = 1; i < 7; i++) low += dancerFreqData[i] || 0;
        beatPower = Math.max(0, (low / 6 - 95) / 145);
      } else if (isPlayingNow) {
        beatPower = 0.45 + Math.sin(dancePhase * 1.6) * 0.35;
      }

      const speed = isPlayingNow ? (0.11 + beatPower * 0.09) : 0.025;
      dancePhase += speed;

      const bounceY = isPlayingNow ? Math.abs(Math.sin(dancePhase)) * (5 + beatPower * 7) : Math.sin(dancePhase) * 1.5;
      const swayX = Math.sin(dancePhase * 0.5) * (isPlayingNow ? 4.5 : 1);
      const groove = Math.sin(dancePhase);
      const oppGroove = Math.cos(dancePhase);

      if (bodyG) bodyG.setAttribute("transform", `translate(${swayX.toFixed(1)}, ${(-bounceY).toFixed(1)})`);
      if (headG) headG.setAttribute("transform", `rotate(${(groove * (isPlayingNow ? 10 : 2)).toFixed(1)} 60 36)`);

      if (leftArm && rightArm) {
        const lElbowX = 42 + groove * 4;
        const lElbowY = 38 - oppGroove * 8 - beatPower * 6;
        const lHandX = 30 + oppGroove * 9;
        const lHandY = 20 + groove * 12 - beatPower * 10;
        leftArm.setAttribute("points", `60,44 ${lElbowX.toFixed(1)},${lElbowY.toFixed(1)} ${lHandX.toFixed(1)},${lHandY.toFixed(1)}`);

        const rElbowX = 78 + groove * 4;
        const rElbowY = 38 + oppGroove * 8 - beatPower * 6;
        const rHandX = 90 + oppGroove * 9;
        const rHandY = 22 - groove * 12 - beatPower * 10;
        rightArm.setAttribute("points", `60,44 ${rElbowX.toFixed(1)},${rElbowY.toFixed(1)} ${rHandX.toFixed(1)},${rHandY.toFixed(1)}`);
      }

      if (leftLeg && rightLeg) {
        const lKneeX = 46 - Math.abs(groove) * 5;
        const lKneeY = 83 + bounceY * 0.35;
        const lFootX = 39 - groove * 6;
        const lFootY = 102 - Math.max(0, groove) * (5 + beatPower * 6);
        leftLeg.setAttribute("points", `60,66 ${lKneeX.toFixed(1)},${lKneeY.toFixed(1)} ${lFootX.toFixed(1)},${lFootY.toFixed(1)}`);

        const rKneeX = 74 + Math.abs(oppGroove) * 5;
        const rKneeY = 83 + bounceY * 0.35;
        const rFootX = 81 - groove * 6;
        const rFootY = 102 - Math.max(0, -groove) * (5 + beatPower * 6);
        rightLeg.setAttribute("points", `60,66 ${rKneeX.toFixed(1)},${rKneeY.toFixed(1)} ${rFootX.toFixed(1)},${rFootY.toFixed(1)}`);
      }

      if (floor) {
        floor.style.transform = `scaleX(${(0.85 + beatPower * 0.35).toFixed(2)})`;
      }
    }

    animateDance();
  }

  window.initCircularVisualizer = initCircularVisualizer;
  window.drawStaticRing = drawStaticRing;
  window.startVisualizerLoop = startVisualizerLoop;
  window.startBeatRingVisualizer = startBeatRingVisualizer;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initCircularVisualizer, 100));
  } else {
    setTimeout(initCircularVisualizer, 100);
  }
})();
