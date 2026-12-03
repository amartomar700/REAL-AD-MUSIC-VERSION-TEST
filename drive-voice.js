/**
 * AD Music PWA — Car / Drive Mode & Wake-Word ("AD") Voice Engine (drive-voice.js)
 * Handles:
 * 1. Fullscreen Car / Drive Mode overlay with large touch controls
 * 2. Instant Music <-> Live Radio switching inside Drive Mode
 * 3. Wake-word ("AD") voice recognition with phonetic song matching & speech feedback
 */

(function initAdDriveVoiceModule() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;
  let wakeModeEnabled = false;
  let isAwakeForCommand = false;
  let awakeTimeout = null;
  let restartTimer = null;
  let commandExecuted = false;
  let savedVolumeBeforeCommand = null;

  const WAKE_REGEX = /\b(ad|a\s*d|adi|ed|ady|hey\s*ad|ok\s*ad|hello\s*ad)\b/i;

  const PHONETIC_FIXES = {
    "gender": "genda",
    "ganda": "genda",
    "phul": "phool",
    "fool": "phool",
    "basta": "badshah",
    "badsah": "badshah",
    "badsha": "badshah",
    "ghana": "gaana",
    "gan": "gaana",
    "gana": "gaana",
    "arjit": "arijit",
    "harjit": "arijit",
    "dil jeet": "diljit",
    "seedhu": "sidhu",
    "hani": "honey",
    "marati": "marathi",
    "panjabi": "punjabi",
    "bajana": "bajao",
    "chala": "chalu",
    "roko": "pause",
    "agla": "next",
    "pichla": "prev",
    "pichhla": "prev"
  };

  function getSafeState() {
    return typeof state !== "undefined" && state ? state : {};
  }

  function injectDriveVoiceStyles() {
    if (document.getElementById("adDriveVoiceStyles")) return;
    const st = document.createElement("style");
    st.id = "adDriveVoiceStyles";
    st.textContent = `
      #adDriveOverlay {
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
      #adDriveOverlay.open {
        display: flex;
      }
      .ad-drive-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .ad-drive-badge {
        padding: 7px 13px;
        border-radius: 999px;
        background: rgba(6, 182, 212, 0.18);
        border: 1px solid rgba(56, 189, 248, 0.5);
        color: #7dd3fc;
        font-size: 12.5px;
        font-weight: 700;
      }
      .ad-drive-exit {
        padding: 9px 16px;
        border-radius: 12px;
        border: 1px solid rgba(244, 63, 94, 0.6);
        background: rgba(244, 63, 94, 0.22);
        color: #fecdd3;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .ad-drive-switch {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 14px;
      }
      .ad-drive-src-btn {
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
      .ad-drive-src-btn.active {
        background: linear-gradient(135deg, #9333ea, #06b6d4);
        color: #fff;
        border-color: #f3e8ff;
        box-shadow: 0 0 18px rgba(168, 85, 247, 0.65);
      }
      .ad-drive-track-box {
        text-align: center;
        padding: 12px 10px;
      }
      .ad-drive-title {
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
      .ad-drive-sub {
        font-size: 15px;
        color: #38bdf8;
        font-weight: 600;
      }
      .ad-drive-grid {
        display: grid;
        grid-template-columns: 1fr 1.25fr 1fr;
        gap: 14px;
        align-items: center;
        margin: 8px 0;
      }
      .ad-drive-big-btn {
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
      .ad-drive-big-btn:active {
        transform: scale(0.95);
      }
      .ad-drive-big-btn span {
        font-size: 12px;
        color: #d8b4fe;
      }
      .ad-drive-big-btn.play-main {
        height: 112px;
        background: linear-gradient(135deg, #9333ea, #0284c7);
        border-color: #f3e8ff;
        box-shadow: 0 0 28px rgba(168, 85, 247, 0.65);
        font-size: 34px;
      }
    `;
    document.head.appendChild(st);
  }

  /* ==================== TEXT NORMALIZATION & PHONETIC SONG MATCHER ==================== */
  function normalizeVoiceText(str) {
    let s = String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    Object.keys(PHONETIC_FIXES).forEach(wrong => {
      s = s.replace(new RegExp(`\\b${wrong}\\b`, "g"), PHONETIC_FIXES[wrong]);
    });
    return s;
  }

  function getPhoneticKey(str) {
    return normalizeVoiceText(str)
      .replace(/ph/g, "f")
      .replace(/bh/g, "b")
      .replace(/sh/g, "s")
      .replace(/th/g, "t")
      .replace(/dh/g, "d")
      .replace(/gh/g, "g")
      .replace(/kh/g, "k")
      .replace(/z/g, "j")
      .replace(/v/g, "w")
      .replace(/[aeiouy]/g, "")
      .replace(/(.)\1+/g, "$1")
      .trim();
  }

  function calcSimilarity(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const m = a.length;
    const n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost
        );
      }
    }
    return 1 - dp[m][n] / Math.max(m, n);
  }

  function findBestSongMatch(rawQuery) {
    const s = getSafeState();
    const cleanQ = normalizeVoiceText(rawQuery);
    const phonQ = getPhoneticKey(rawQuery);
    const pool = Array.isArray(s.allSongs) && s.allSongs.length
      ? s.allSongs
      : (Array.isArray(s.songs) ? s.songs : []);

    if (!cleanQ || cleanQ.length < 2 || !pool.length) return null;

    let bestSong = null;
    let bestScore = 0;

    pool.forEach(song => {
      const title = normalizeVoiceText(song.title);
      const artist = normalizeVoiceText(song.artist);
      const album = normalizeVoiceText(song.album);
      const full = `${title} ${artist} ${album}`.trim();

      let score = 0;
      if (title.includes(cleanQ) || artist.includes(cleanQ)) {
        score = 0.96;
      } else {
        const qWords = cleanQ.split(" ");
        const tWords = full.split(" ");
        let wordSum = 0;

        qWords.forEach(qw => {
          const pQw = getPhoneticKey(qw);
          let maxW = 0;
          tWords.forEach(tw => {
            const sim = calcSimilarity(qw, tw);
            const pSim = pQw && getPhoneticKey(tw) ? calcSimilarity(pQw, getPhoneticKey(tw)) : 0;
            maxW = Math.max(maxW, sim, pSim * 0.94);
          });
          wordSum += maxW;
        });

        const avgWordSim = wordSum / qWords.length;
        const wholePhonSim = calcSimilarity(phonQ, getPhoneticKey(title));
        score = Math.max(avgWordSim, wholePhonSim * 0.92);
      }

      if (score > bestScore) {
        bestScore = score;
        bestSong = song;
      }
    });

    return bestScore >= 0.54 ? { song: bestSong, score: bestScore } : null;
  }

  /* ==================== AUDIO CHIME, SPEECH FEEDBACK & VOLUME DIPPING ==================== */
  function playWakeChime() {
    try {
      const ctx = typeof audioCtx !== "undefined" && audioCtx
        ? audioCtx
        : new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.09);
      g.gain.setValueAtTime(0.15, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {}
  }

  function speakVoiceReply(text) {
    if (!("speechSynthesis" in window) || !text) return;
    setTimeout(() => {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "en-IN";
        utter.rate = 1.08;
        utter.volume = 1.0;
        window.speechSynthesis.speak(utter);
      } catch (_) {}
    }, 180);
  }

  function dipPlaybackVolume() {
    const volSlider = document.getElementById("volSlider");
    if (savedVolumeBeforeCommand === null) {
      savedVolumeBeforeCommand = Number(volSlider?.value ?? 25);
    }
    const dipRatio = Math.min(savedVolumeBeforeCommand, 8) / 100;
    if (typeof applyGainValue === "function") {
      applyGainValue(dipRatio, true);
    } else if (typeof radioAudio !== "undefined" && radioAudio) {
      radioAudio.volume = dipRatio;
    }
  }

  function restorePlaybackVolume() {
    const targetPct = savedVolumeBeforeCommand !== null
      ? savedVolumeBeforeCommand
      : Number(document.getElementById("volSlider")?.value ?? 25);
    savedVolumeBeforeCommand = null;
    const ratio = Math.max(0, Math.min(1, targetPct / 100));

    if (typeof audioCtx !== "undefined" && audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    if (typeof applyGainValue === "function") {
      applyGainValue(ratio, true);
    } else if (typeof radioAudio !== "undefined" && radioAudio) {
      radioAudio.volume = ratio;
    }
  }

  /* ==================== DRIVE OVERLAY UI & MODE SWITCHING ==================== */
  function syncDriveOverlayUI() {
    const s = getSafeState();
    const titleEl = document.getElementById("adDriveTitle");
    const subEl = document.getElementById("adDriveSub");
    const mBtn = document.getElementById("adDriveMusicBtn");
    const rBtn = document.getElementById("adDriveRadioBtn");

    if (mBtn) mBtn.classList.toggle("active", !s.isRadioMode);
    if (rBtn) rBtn.classList.toggle("active", Boolean(s.isRadioMode));
    if (!titleEl || !subEl) return;

    if (s.isRadioMode) {
      const list = typeof getVisibleRadios === "function" ? getVisibleRadios() : [];
      const rad = list[s.radioIndex];
      titleEl.textContent = rad ? rad.name : "Live FM Radio";
      subEl.textContent = `📻 ${rad?.genre || "Live FM Stream"}`;
    } else {
      const song = Array.isArray(s.songs) ? s.songs[s.currentIndex] : null;
      const alb = typeof cleanAlbumName === "function" ? cleanAlbumName(song?.album) : (song?.album || "");
      titleEl.textContent = song ? song.title : "No Track Selected";
      subEl.textContent = song ? `🎵 ${alb} • ${song.language || ""}` : "Music Mode";
    }
  }

  function setDriveVoiceStatus(msg, mode = "off") {
    const statusEl = document.getElementById("adDriveVoiceStatus");
    const btnEl = document.getElementById("adDriveVoiceBtn");
    if (statusEl) statusEl.textContent = msg;
    if (!btnEl) return;

    if (mode === "awake") {
      btnEl.style.background = "linear-gradient(135deg, #10b981, #06b6d4)";
      btnEl.style.boxShadow = "0 0 28px rgba(16, 185, 129, 0.9)";
      btnEl.textContent = "🟢 AD Listening... Speak Command!";
    } else if (mode === "standby") {
      btnEl.style.background = "linear-gradient(135deg, rgba(147,51,234,0.45), rgba(6,182,212,0.35))";
      btnEl.style.boxShadow = "0 0 16px rgba(168, 85, 247, 0.55)";
      btnEl.textContent = '👂 Wake Word "AD" ON (Tap to Stop)';
    } else {
      btnEl.style.background = "linear-gradient(135deg, rgba(6,182,212,0.28), rgba(147,51,234,0.28))";
      btnEl.style.boxShadow = "0 0 12px rgba(56,189,248,0.25)";
      btnEl.textContent = '🎙️ Enable Wake Word "AD"';
    }
  }

  function enterAwakeCommandState() {
    isAwakeForCommand = true;
    commandExecuted = false;
    playWakeChime();
    dipPlaybackVolume();
    setDriveVoiceStatus("🟢 AD Active! Say Song Name, Next, Marathi, DJ, Radio...", "awake");

    clearTimeout(awakeTimeout);
    awakeTimeout = setTimeout(() => {
      if (isAwakeForCommand) {
        returnToStandbyState('Say "AD" anytime to give a command');
      }
    }, 6000);
  }

  function returnToStandbyState(statusMsg = '👂 Standby — Say "AD" to command') {
    isAwakeForCommand = false;
    clearTimeout(awakeTimeout);
    restorePlaybackVolume();
    if (wakeModeEnabled) {
      setDriveVoiceStatus(statusMsg, "standby");
    } else {
      setDriveVoiceStatus('Tap button & say "AD" before any command', "off");
    }
  }

  function playMatchedSong(song) {
    const s = getSafeState();
    if (!Array.isArray(s.songs) || typeof playSongAtIndex !== "function") return;
    let idx = s.songs.findIndex(item => item.id === song.id);
    if (idx === -1) {
      s.songs.unshift(song);
      idx = 0;
    }
    playSongAtIndex(idx);
    setTimeout(() => {
      const titleEl = document.getElementById("adDriveTitle");
      if (titleEl) titleEl.textContent = song.title;
      syncDriveOverlayUI();
    }, 150);
  }

  function playCategoryMix(filterFn) {
    const s = getSafeState();
    if (typeof playSongAtIndex !== "function") return false;
    const pool = Array.isArray(s.allSongs) && s.allSongs.length
      ? s.allSongs
      : (Array.isArray(s.songs) ? s.songs : []);
    const matched = pool.filter(filterFn);
    if (!matched.length) return false;

    s.songs = matched;
    const pickIdx = Math.floor(Math.random() * matched.length);
    playSongAtIndex(pickIdx);
    setTimeout(() => {
      const titleEl = document.getElementById("adDriveTitle");
      if (titleEl) titleEl.textContent = matched[pickIdx].title;
      syncDriveOverlayUI();
    }, 150);
    return true;
  }

  function executeVoiceCommand(cmdAlternatives, isFinal) {
    if (commandExecuted) return;
    const s = getSafeState();
    const rawFirst = cmdAlternatives[0] || "";
    const joinedNorm = cmdAlternatives.map(normalizeVoiceText);
    let replyText = null;
    let statusBanner = "";

    if (joinedNorm.some(c => c.includes("radio") || c.includes("fm"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → 📻 Live Radio";
      document.getElementById("adDriveRadioBtn")?.click();
      replyText = "Live Radio";
    } else if (joinedNorm.some(c => c === "music" || c === "song" || c === "gaana" || c === "music mode")) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → 🎵 Music Mode";
      document.getElementById("adDriveMusicBtn")?.click();
      replyText = "Music mode";
    } else if (joinedNorm.some(c => c.includes("next") || c.includes("change"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → ⏭ Next Song";
      document.getElementById("adDriveNextBtn")?.click();
      replyText = "Next song";
    } else if (joinedNorm.some(c => c.includes("prev") || c.includes("back"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → ⏮ Previous Song";
      document.getElementById("adDrivePrevBtn")?.click();
      replyText = "Previous song";
    } else if (joinedNorm.some(c => c === "pause" || c === "stop" || c === "band" || c === "band karo")) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → ⏸ Paused";
      const isPlayingNow = s.isRadioMode
        ? (typeof radioAudio !== "undefined" && !radioAudio.paused)
        : (typeof audio !== "undefined" && !audio.paused);
      if (isPlayingNow) document.getElementById("adDrivePlayBtn")?.click();
      replyText = "Paused";
    } else if (joinedNorm.some(c => c === "play" || c === "chalu" || c === "chalu karo" || c === "start")) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → ▶ Playing";
      const isPausedNow = s.isRadioMode
        ? (typeof radioAudio !== "undefined" && radioAudio.paused)
        : (typeof audio !== "undefined" && audio.paused);
      if (isPausedNow) document.getElementById("adDrivePlayBtn")?.click();
      replyText = "Playing";
    } else if (joinedNorm.some(c => c.includes("marathi")) && playCategoryMix(item => (item.language || "").toLowerCase().includes("marathi"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → 🎶 Marathi Songs";
      replyText = "Playing Marathi songs";
    } else if (joinedNorm.some(c => c.includes("punjabi")) && playCategoryMix(item => (item.language || "").toLowerCase().includes("punjabi"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → 🎶 Punjabi Songs";
      replyText = "Playing Punjabi songs";
    } else if (joinedNorm.some(c => c.includes("dj") || c.includes("remix")) && playCategoryMix(item => (item.category || "").toLowerCase().includes("dj"))) {
      commandExecuted = true;
      statusBanner = "🗣️ AD → 🎶 DJ Mix";
      replyText = "Playing DJ mix";
    } else {
      let bestOverall = null;
      cmdAlternatives.forEach(alt => {
        const stripped = alt.replace(/^(play|bajao|gaana|gana|song)\s+/i, "").trim();
        const match = findBestSongMatch(stripped || alt);
        if (match && (!bestOverall || match.score > bestOverall.score)) {
          bestOverall = match;
        }
      });

      if (bestOverall && bestOverall.song && (isFinal || bestOverall.score >= 0.78)) {
        commandExecuted = true;
        statusBanner = `🗣️ AD → 🎵 ${bestOverall.song.title}`;
        playMatchedSong(bestOverall.song);
        replyText = `Playing ${bestOverall.song.title}`;
      }
    }

    if (commandExecuted) {
      returnToStandbyState(statusBanner);
      if (replyText) speakVoiceReply(replyText);
    } else if (isFinal && rawFirst) {
      returnToStandbyState(`🗣️ Aapne bola: "${rawFirst}" (Say "AD" again)`);
      speakVoiceReply(`You said ${rawFirst}, not found`);
    } else if (rawFirst) {
      setDriveVoiceStatus(`🟢 AD Heard: "${rawFirst}"...`, "awake");
    }
  }

  function handleSpeechResults(alternatives, isFinal) {
    let wakeDetected = false;
    const strippedCommands = [];

    alternatives.forEach(alt => {
      if (WAKE_REGEX.test(alt)) {
        wakeDetected = true;
        const afterWake = alt
          .replace(/^.*?\b(hey\s*ad|ok\s*ad|hello\s*ad|ad|a\s*d|adi|ed|ady)\b[\s,:-]*/i, "")
          .trim();
        if (afterWake) strippedCommands.push(afterWake);
      }
    });

    if (!isAwakeForCommand) {
      if (wakeDetected) {
        enterAwakeCommandState();
        if (strippedCommands.length) {
          executeVoiceCommand(strippedCommands, isFinal);
        }
      }
      return;
    }

    const cmdsToUse = strippedCommands.length ? strippedCommands : alternatives;
    if (cmdsToUse.every(c => WAKE_REGEX.test(c) && c.trim().length <= 4)) return;
    executeVoiceCommand(cmdsToUse, isFinal);
  }

  function safeStartSpeechRecognition() {
    if (!wakeModeEnabled || !recognition) return;
    clearTimeout(restartTimer);
    try {
      recognition.start();
    } catch (_) {}
  }

  function startWakeWordListener() {
    if (!SpeechRec) {
      setDriveVoiceStatus("⚠️ Voice not supported in this browser", "off");
      return;
    }

    if ("speechSynthesis" in window) {
      try {
        const unlock = new SpeechSynthesisUtterance("");
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch (_) {}
    }

    if (!recognition) {
      recognition = new SpeechRec();
      recognition.lang = "en-IN";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;

      recognition.onresult = e => {
        const res = e.results?.[0];
        if (!res) return;
        const alts = [];
        for (let i = 0; i < res.length; i++) {
          if (res[i]?.transcript) alts.push(res[i].transcript);
        }
        if (alts.length) handleSpeechResults(alts, res.isFinal);
      };

      recognition.onerror = e => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          wakeModeEnabled = false;
          returnToStandbyState("❌ Mic permission blocked");
          return;
        }
        if (wakeModeEnabled) restartTimer = setTimeout(safeStartSpeechRecognition, 350);
      };

      recognition.onend = () => {
        if (wakeModeEnabled) restartTimer = setTimeout(safeStartSpeechRecognition, 220);
      };
    }

    wakeModeEnabled = true;
    isAwakeForCommand = false;
    setDriveVoiceStatus('👂 Standby — Say "AD" to activate command', "standby");
    safeStartSpeechRecognition();
  }

  function stopWakeWordListener() {
    wakeModeEnabled = false;
    clearTimeout(restartTimer);
    if (recognition) {
      try {
        recognition.abort();
      } catch (_) {}
    }
    returnToStandbyState('Tap button & say "AD" before any command');
  }

  function buildDriveOverlay() {
    if (document.getElementById("adDriveOverlay")) return;

    const ov = document.createElement("div");
    ov.id = "adDriveOverlay";
    ov.innerHTML = `
      <div>
        <div class="ad-drive-top">
          <div class="ad-drive-badge">🚗 CAR / DRIVE MODE</div>
          <button type="button" class="ad-drive-exit" id="adDriveExitBtn">✕ Exit</button>
        </div>
        <div class="ad-drive-switch">
          <button type="button" class="ad-drive-src-btn" id="adDriveMusicBtn">🎵 Music</button>
          <button type="button" class="ad-drive-src-btn" id="adDriveRadioBtn">📻 Live Radio</button>
        </div>
      </div>

      <div class="ad-drive-track-box">
        <div class="ad-drive-title" id="adDriveTitle">AD Music Player</div>
        <div class="ad-drive-sub" id="adDriveSub">Ready to Drive</div>
      </div>

      <div class="ad-drive-grid">
        <button type="button" class="ad-drive-big-btn" id="adDrivePrevBtn">⏮<span>PREV</span></button>
        <button type="button" class="ad-drive-big-btn play-main" id="adDrivePlayBtn">⏯<span>PLAY / PAUSE</span></button>
        <button type="button" class="ad-drive-big-btn" id="adDriveNextBtn">⏭<span>NEXT</span></button>
      </div>

      <div id="adDriveVoiceBar" style="text-align:center;">
        <button type="button" id="adDriveVoiceBtn" style="width:100%;max-width:320px;padding:15px 24px;border-radius:18px;border:1px solid rgba(56,189,248,0.6);background:linear-gradient(135deg,rgba(6,182,212,0.28),rgba(147,51,234,0.28));color:#fff;font-size:15px;font-weight:800;cursor:pointer;">
          🎙️ Enable Wake Word "AD"
        </button>
        <div id="adDriveVoiceStatus" style="font-size:12px;color:#7dd3fc;margin-top:8px;">
          Tap once, then say "AD" → "Next / Genda Phool / Radio"
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    document.getElementById("adDriveExitBtn").onclick = () => {
      stopWakeWordListener();
      ov.classList.remove("open");
    };

    document.getElementById("adDriveMusicBtn").onclick = () => {
      const s = getSafeState();
      if (s.isRadioMode) {
        const reactor = document.getElementById("modeReactorToggle");
        if (reactor) {
          reactor.checked = false;
          reactor.dispatchEvent(new Event("change"));
        } else if (typeof playSongAtIndex === "function" && Array.isArray(s.songs) && s.songs.length) {
          playSongAtIndex(s.lastSongIndex >= 0 ? s.lastSongIndex : 0);
        }
      }
      setTimeout(syncDriveOverlayUI, 150);
    };

    document.getElementById("adDriveRadioBtn").onclick = () => {
      const s = getSafeState();
      if (!s.isRadioMode) {
        const reactor = document.getElementById("modeReactorToggle");
        if (reactor) {
          reactor.checked = true;
          reactor.dispatchEvent(new Event("change"));
        } else if (typeof playRadioAtIndex === "function") {
          playRadioAtIndex(s.radioIndex >= 0 ? s.radioIndex : 0);
        }
      }
      setTimeout(syncDriveOverlayUI, 150);
    };

    document.getElementById("adDrivePrevBtn").onclick = () => {
      document.getElementById("prevBtn")?.click();
      setTimeout(syncDriveOverlayUI, 150);
    };

    document.getElementById("adDriveNextBtn").onclick = () => {
      document.getElementById("nextBtn")?.click();
      setTimeout(syncDriveOverlayUI, 150);
    };

    document.getElementById("adDrivePlayBtn").onclick = () => {
      document.getElementById("playPauseBtn")?.click();
      setTimeout(syncDriveOverlayUI, 150);
    };

    document.getElementById("adDriveVoiceBtn").onclick = () => {
      if (wakeModeEnabled) stopWakeWordListener();
      else startWakeWordListener();
    };
  }

  function openDriveMode() {
    injectDriveVoiceStyles();
    buildDriveOverlay();
    syncDriveOverlayUI();
    document.getElementById("adDriveOverlay")?.classList.add("open");
  }

  function bindDriveModeTriggers() {
    document.addEventListener("click", e => {
      if (e.target.closest("#eqOpenDriveModeBtn, #launchDriveModeBtn")) {
        openDriveMode();
      }
    });

    if (typeof audio !== "undefined" && audio && audio.dataset.driveSyncBound !== "1") {
      audio.dataset.driveSyncBound = "1";
      audio.addEventListener("play", syncDriveOverlayUI);
    }
    if (typeof radioAudio !== "undefined" && radioAudio && radioAudio.dataset.driveSyncBound !== "1") {
      radioAudio.dataset.driveSyncBound = "1";
      radioAudio.addEventListener("play", syncDriveOverlayUI);
    }
  }

  window.openDriveMode = openDriveMode;
  window.syncDriveOverlayUI = syncDriveOverlayUI;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      injectDriveVoiceStyles();
      buildDriveOverlay();
      bindDriveModeTriggers();
    });
  } else {
    injectDriveVoiceStyles();
    buildDriveOverlay();
    bindDriveModeTriggers();
  }
})();
