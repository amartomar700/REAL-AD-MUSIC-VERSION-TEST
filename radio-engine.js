/**
 * AD Music PWA — Radio Engine (radio-engine.js)
 * Handles:
 * 1. Default 36 Radio Stations with ./radio-thumbs/... paths
 * 2. Favorite radio stations pinned to top + search & hide/restore controls
 * 3. Radio stream playback, status badges & auto-skip on stream failure
 * 4. Strict mode isolation via stopRadioEngine()
 */

const DEFAULT_RADIOS = [
  { id: "rad_1", name: "Radio City Hindi", lang: "Hindi", genre: "Bollywood • 96 Kbps", thumb: "./radio-thumbs/rad_1.webp", streamUrl: "https://stream.zeno.fm/9phrkb1e3v8uv", info: "Rag Rag Mein Daude City • Mumbai • Non-stop Bollywood & RJ shows.", active: true },
  { id: "rad_2", name: "Radio Mirchi 98.3 FM", lang: "Hindi", genre: "98.3 FM • Bollywood Hits", thumb: "./radio-thumbs/rad_2.webp", streamUrl: "https://stream.zeno.fm/wgaznsmt92quv", info: "Mirchi It's Hot! • Mumbai • Mirchi Top 20 & Bollywood chartbusters.", active: true },
  { id: "rad_3", name: "Ishq FM", lang: "Hindi", genre: "104.8 FM • Romantic Bollywood", thumb: "./radio-thumbs/rad_3.webp", streamUrl: "https://drive.uber.radio/uber/bollywoodlove/icecast.audio", info: "Mumbai • Pure Bollywood romantic & love songs 24/7.", active: true },
  { id: "rad_4", name: "AIR FM Rainbow Delhi", lang: "Hindi", genre: "107.1 FM • Pop & Classics", thumb: "./radio-thumbs/rad_4.webp", streamUrl: "https://radioindia.net/in/fmrainbowdelhi/icecast.audio", info: "Musically Yours • New Delhi • Akashvani Hindi, English & regional hits.", active: true },
  { id: "rad_5", name: "AIR FM Gold Delhi", lang: "Hindi", genre: "100.1 FM • Retro & News", thumb: "./radio-thumbs/rad_5.webp", streamUrl: "https://new.radiosolo.ru/in/fmgolddelhi/icecast.audio", info: "Khara Sona • New Delhi • Old Bollywood classics & hourly news.", active: true },
  { id: "rad_6", name: "90s Bollywood Retro", lang: "Hindi", genre: "Web Radio • 90s Evergreen", thumb: "./radio-thumbs/rad_6.jpg", streamUrl: "https://stream.zeno.fm/f3wvbbqmdg8uv", info: "Golden Era 90s • Handpicked melodic Bollywood tracks from the 1990s.", active: true },
  { id: "rad_7", name: "Red FM 93.5", lang: "Hindi", genre: "93.5 FM • 64 Kbps", thumb: "./radio-thumbs/rad_7.webp", streamUrl: "https://stream.zeno.fm/0r0xa792kwzuv", info: "Bajaate Raho! • New Delhi • Superhits Bollywood, rock & dance.", active: true },
  { id: "rad_8", name: "Bangla Live FM", lang: "Bengali", genre: "Web Radio • Bengali Hits", thumb: "./radio-thumbs/rad_8.jpg", streamUrl: "https://stream.zeno.fm/dbstwo3dvhhtv", info: "Kolkata & Global • Non-stop Bengali modern hits & evergreen melodies.", active: true },
  { id: "rad_9", name: "Radio City Tamil", lang: "South", genre: "Web Radio • Tamil 64 Kbps", thumb: "./radio-thumbs/rad_9.webp", streamUrl: "https://radios.crabdance.com:8002/5", info: "Planet Radio City • Chennai • Kollywood chartbusters & Tamil hits.", active: true },
  { id: "rad_10", name: "Suryan FM 93.5", lang: "South", genre: "93.5 FM • Tamil & Folk", thumb: "./radio-thumbs/rad_10.webp", streamUrl: "https://radios.crabdance.com:8002/2", info: "Sun Group's top Tamil & pop hits from Chennai.", active: true },
  { id: "rad_11", name: "94.3 Club FM", lang: "South", genre: "94.3 FM • Malayalam", thumb: "./radio-thumbs/rad_11.webp", streamUrl: "https://strw3.openstream.co/1452", info: "Kerala's No.1 FM • Award-winning Malayalam pop & club hits.", active: true },
  { id: "rad_12", name: "Mohammed Rafi Radio", lang: "Hindi", genre: "Web Radio • Retro Legend", thumb: "./radio-thumbs/rad_12.webp", streamUrl: "https://stream.zeno.fm/2xx62x8ztm0uv", info: "Golden Voice Tribute • 24/7 timeless classics of Mohammed Rafi.", active: true },
  { id: "rad_13", name: "Kishore Kumar Radio", lang: "Hindi", genre: "Web Radio • Retro Legend", thumb: "./radio-thumbs/rad_13.webp", streamUrl: "https://stream.zeno.fm/0ghtfp8ztm0uv", info: "Evergreen Maestro • Non-stop romantic & soulful hits of Kishore Da.", active: true },
  { id: "rad_14", name: "Radio Lata Mangeshkar", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_14.png", streamUrl: "https://stream.zeno.fm/87xam8pf7tzuv", info: "Nightingale of India • Hindi & Marathi classics of Lata Didi.", active: true },
  { id: "rad_15", name: "Hits Of Bollywood", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_15.webp", streamUrl: "https://stream.zeno.fm/a2gyqzwpwfeuv", info: "India • 24/7 curated mix of popular Hindi cinema songs.", active: true },
  { id: "rad_16", name: "New Hits of Bollywood", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_16.jpg", streamUrl: "https://stream.zeno.fm/rqqps6cbe3quv", info: "Fresh Bollywood releases & latest chart-toppers.", active: true },
  { id: "rad_17", name: "Radio Hungama Evergreen Bollywood", lang: "Hindi", genre: "Web Radio • 96 Kbps", thumb: "./radio-thumbs/rad_17.webp", streamUrl: "https://server.mixify.in:8010/radio.mp3", info: "Hungama Mumbai • Soulful evergreen Hindi hits.", active: true },
  { id: "rad_18", name: "Non Stop Hindi Radio", lang: "Hindi", genre: "Web Radio • 64 Kbps", thumb: "./radio-thumbs/rad_18.png", streamUrl: "https://s5.voscast.com:8217/stream", info: "India • Back-to-back Bollywood hits.", active: true },
  { id: "rad_19", name: "Radio Hungama 90s Once Again", lang: "Hindi", genre: "Web Radio • 96 Kbps", thumb: "./radio-thumbs/rad_19.webp", streamUrl: "https://stream.zeno.fm/rm4i9pdex3cuv", info: "Hungama Mumbai • Relive 90s Bollywood romance & beats.", active: true },
  { id: "rad_20", name: "Radio Retro Bollywood", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_20.webp", streamUrl: "https://stream.zeno.fm/g372rxef798uv", info: "Heart-touching 80s, 90s & 2000s Bollywood hits.", active: true },
  { id: "rad_21", name: "Bollywood Radio and Beyond", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_21.webp", streamUrl: "https://s6.yesstreaming.net/proxy/john1237?mp=/live", info: "Classic Indian Hindi hits blended with English favorites.", active: true },
  { id: "rad_22", name: "Hindi Desi Bollywood Evergreen Hits", lang: "Hindi", genre: "Web Radio • Desi Classics", thumb: "./radio-thumbs/rad_22.webp", streamUrl: "https://cast2.asurahosting.com/proxy/hindides/stream", info: "Channel 1 • Non-stop desi Bollywood oldies.", active: true },
  { id: "rad_23", name: "Hindi Desi Bollywood Evergreen Hits - Ch 2", lang: "Hindi", genre: "Web Radio • Desi Classics", thumb: "./radio-thumbs/rad_23.jpg", streamUrl: "https://eu1.reliastream.com/proxy/hindi?mp=/stream", info: "Channel 2 • Alternate stream of timeless Hindi cinema.", active: true },
  { id: "rad_24", name: "Telugu NRI Radio", lang: "South", genre: "Web Radio • Tollywood", thumb: "./radio-thumbs/rad_24.jpg", streamUrl: "https://cast5.asurahosting.com:2199/proxy/telugunr?mp=/stream", info: "Global Telugu • Tollywood superhits & melodies.", active: true },
  { id: "rad_25", name: "Kiss FM", lang: "English", genre: "Web Radio • English & Pop", thumb: "./radio-thumbs/rad_25.jpg", streamUrl: "https://srv02.onlineradio.voaplus.com/kissfm", info: "International Pop • Top English chart hits & dance.", active: true },
  { id: "rad_26", name: "Gold FM Live", lang: "English", genre: "93.0 FM • 96 Kbps", thumb: "./radio-thumbs/rad_26.png", streamUrl: "https://radio.lotustechnologieslk.net:2020/stream/goldfmgarden", info: "Colombo • Classic English retro & disco hits.", active: true },
  { id: "rad_27", name: "Radio Namkin", lang: "Hindi", genre: "Web Radio • 128 Kbps", thumb: "./radio-thumbs/rad_27.jpg", streamUrl: "https://stream-19.zeno.fm/84h7fsbaqv5tv", info: "Mumbai • Crisp collection of classic Bollywood melodies.", active: true },
  { id: "rad_28", name: "Radio Olive Retro", lang: "Hindi", genre: "106.3 FM • Bollywood Retro", thumb: "./radio-thumbs/rad_28.jpg", streamUrl: "https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_OLIVE_RETRO_S03AAC.aac", info: "Doha, Qatar • 24/7 evergreen retro Hindi tracks.", active: true },
  { id: "rad_29", name: "Hindvani", lang: "Hindi", genre: "91.5 FM • Hindi & Community", thumb: "./radio-thumbs/rad_29.jpg", streamUrl: "https://edge.iono.fm/xice/129_medium.aac", info: "South Africa • Bollywood music & Indian community radio.", active: true },
  { id: "rad_30", name: "Radio Beat Retro", lang: "South", genre: "Web Radio • Tamil Retro", thumb: "./radio-thumbs/rad_30.jpg", streamUrl: "https://listen.openstream.co/4732/audio", info: "Tamil Classics • Golden era Tamil cinema melodies.", active: true },
  { id: "rad_31", name: "Mirchi SA", lang: "Hindi", genre: "Web Radio • Bollywood & Pop", thumb: "./radio-thumbs/rad_31.jpg", streamUrl: "https://vm65162.streamerr.co/listen/mirchi/radio.mp3", info: "South Africa • Trending Bollywood hits & global beats.", active: true },
  { id: "rad_32", name: "Megazone South", lang: "South", genre: "Web Radio • Bollywood & Tamil", thumb: "./radio-thumbs/rad_32.jpg", streamUrl: "https://vm65162.streamerr.co/listen/megazone_south/radio.mp3", info: "High-energy Indian music, Tamil & Bollywood pop.", active: true },
  { id: "rad_33", name: "CINA Radio 1650 AM", lang: "Punjabi", genre: "88.9 FM / 1650 AM • Punjabi & Hindi", thumb: "./radio-thumbs/rad_33.jpg", streamUrl: "https://ice8.securenetsystems.net/CINA", info: "Mississauga, Canada • Punjabi, Hindi & Bengali hits.", active: true },
  { id: "rad_34", name: "Janvani 90.8 FM", lang: "South", genre: "90.8 FM • Malayalam Community", thumb: "./radio-thumbs/rad_34.png", streamUrl: "https://radiosavre.com:8060/radio.mp3", info: "Kerala • Malayalam community programs & Indian music.", active: true },
  { id: "rad_35", name: "Humm FM", lang: "Hindi", genre: "104.2 FM / 702 AM • Bollywood", thumb: "./radio-thumbs/rad_35.jpg", streamUrl: "https://digitalstreams.mediaworks.nz/humm_net_icy", info: "Auckland, NZ • Non-stop Bollywood hits.", active: true },
  { id: "rad_36", name: "Ente Radio", lang: "South", genre: "91.2 FM • Malayalam Community", thumb: "./radio-thumbs/rad_36.jpg", streamUrl: "https://cast1.my-control-panel.com/proxy/enteradio/stream", info: "Kerala • Local Malayalam music & community broadcasts.", active: true }
];

(function initAdRadioEngine() {
  function ensureRadioState() {
    if (typeof state === "undefined" || !state) return null;
    if (!Array.isArray(state.radios) || !state.radios.length) state.radios = [...DEFAULT_RADIOS];
    if (!(state.hiddenRadios instanceof Set)) {
      state.hiddenRadios = new Set(JSON.parse(localStorage.getItem("admusic_hidden_radios") || "[]"));
    }
    if (!(state.favoriteRadios instanceof Set)) {
      state.favoriteRadios = new Set(JSON.parse(localStorage.getItem("admusic_fav_radios") || "[]"));
    }
    if (typeof state.radioIndex !== "number") state.radioIndex = -1;
    if (typeof state.radioSkipCount !== "number") state.radioSkipCount = 0;
    return state;
  }

  function stopRadioEngine() {
    clearTimeout(window._radioLoadTimer);
    if (typeof radioAudio !== "undefined" && radioAudio) {
      try {
        radioAudio.pause();
        radioAudio.removeAttribute("src");
        radioAudio.load();
      } catch (_) {}
    }
    const s = ensureRadioState();
    if (s) {
      s.isRadioMode = false;
      s.radioIndex = -1;
    }
  }

  function setRadioStatusBadge(status, subText = "") {
    const artistEl = document.getElementById("playerArtist");
    if (!artistEl) return;

    if (status === "LIVE") {
      artistEl.innerHTML = `<span class="ad-status-dot ad-dot-live"></span><strong style="color:#4ade80;">LIVE FM</strong> • ${subText}`;
    } else if (status === "CONNECTING") {
      artistEl.innerHTML = `<span class="ad-status-dot ad-dot-connecting"></span><strong style="color:#facc15;">CONNECTING</strong> • ${subText}`;
    } else if (status === "OFFLINE") {
      artistEl.innerHTML = `<span class="ad-status-dot ad-dot-offline"></span><strong style="color:#f87171;">OFFLINE</strong> • ${subText}`;
    }
  }

  function syncModeSwitchUI(isRadio) {
    const toggle = document.getElementById("modeReactorToggle");
    const lblMusic = document.getElementById("modeLblMusic");
    const lblRadio = document.getElementById("modeLblRadio");
    if (toggle) toggle.checked = !!isRadio;
    if (lblMusic) lblMusic.classList.toggle("active", !isRadio);
    if (lblRadio) {
      lblRadio.classList.toggle("active", !!isRadio);
      lblRadio.classList.toggle("radio-on", !!isRadio);
    }
  }

  function getVisibleRadios() {
    const s = ensureRadioState();
    const base = s && s.radios.length ? s.radios : DEFAULT_RADIOS;
    const hidden = s ? s.hiddenRadios : new Set();
    const favs = s ? s.favoriteRadios : new Set();

    const visible = base.filter(r => !hidden.has(r.id || r.name));
    const favFirst = [];
    const rest = [];

    visible.forEach(r => {
      const key = r.id || r.name;
      if (favs.has(key)) favFirst.push(r);
      else rest.push(r);
    });

    return [...favFirst, ...rest];
  }

  function toggleFavoriteRadio(radKey) {
    const s = ensureRadioState();
    if (!s || !radKey) return;

    const currentList = getVisibleRadios();
    const activeRad = s.isRadioMode && s.radioIndex >= 0 ? currentList[s.radioIndex] : null;
    const activeKey = activeRad ? (activeRad.id || activeRad.name) : "";

    if (s.favoriteRadios.has(radKey)) s.favoriteRadios.delete(radKey);
    else s.favoriteRadios.add(radKey);

    localStorage.setItem("admusic_fav_radios", JSON.stringify([...s.favoriteRadios]));

    if (activeKey) {
      const updatedList = getVisibleRadios();
      const newIdx = updatedList.findIndex(r => (r.id || r.name) === activeKey);
      if (newIdx !== -1) s.radioIndex = newIdx;
    }

    if (typeof syncPlayerModeControls === "function") syncPlayerModeControls(Boolean(s.isRadioMode));
    renderRadioList();
  }

  function hideRadioStation(e, radId) {
    if (e && typeof e.stopPropagation === "function") e.stopPropagation();
    const s = ensureRadioState();
    if (!s || !radId) return;

    s.hiddenRadios.add(radId);
    localStorage.setItem("admusic_hidden_radios", JSON.stringify([...s.hiddenRadios]));

    const activeList = getVisibleRadios();
    if (s.isRadioMode) {
      const currentRad = activeList[s.radioIndex];
      if (!currentRad || (currentRad.id || currentRad.name) === radId) {
        if (activeList.length > 0) playRadioAtIndex(0);
        else {
          stopRadioEngine();
          if (typeof hardStopRadio === "function") hardStopRadio();
          s.isRadioMode = false;
          if (typeof syncPlayerModeControls === "function") syncPlayerModeControls(false);
          if (typeof setPlayingState === "function") setPlayingState(false);
        }
      }
    }

    renderRadioList();
  }

  function restoreHiddenRadios() {
    const s = ensureRadioState();
    if (!s) return;
    s.hiddenRadios.clear();
    localStorage.removeItem("admusic_hidden_radios");
    renderRadioList();
  }

  function renderRadioList() {
    const s = ensureRadioState();
    const box = document.getElementById("radioListContainer");
    if (!box || !s) return;

    const q = (document.getElementById("radioSearchInput")?.value || "").toLowerCase().trim();
    const list = getVisibleRadios();

    const countBadge = document.getElementById("radioCountBadge");
    if (countBadge) countBadge.textContent = `${list.length} Stations`;

    box.innerHTML = "";
    list.forEach((rad, idx) => {
      if (
        q &&
        !(rad.name || "").toLowerCase().includes(q) &&
        !(rad.genre || "").toLowerCase().includes(q) &&
        !(rad.info || "").toLowerCase().includes(q)
      ) {
        return;
      }

      const isActive = Boolean(s.isRadioMode && s.radioIndex === idx);
      const radKey = rad.id || rad.name;
      const isLiked = s.favoriteRadios.has(radKey);
      const thumb = (rad.thumb || rad.logoUrl || `./radio-thumbs/${rad.id}.webp`).trim();
      const isPaused = typeof radioAudio !== "undefined" ? radioAudio.paused : true;

      const row = document.createElement("div");
      row.className = "track-item" + (isActive ? " now-active" : "");
      row.style.cssText = `
        display:flex; justify-content:space-between; align-items:center; gap:12px;
        padding:10px 14px; border-radius:14px; cursor:pointer;
        background:${isActive ? "rgba(168,85,247,0.18)" : isLiked ? "rgba(244,63,94,0.08)" : "rgba(255,255,255,0.04)"};
        border:1px solid ${isActive ? "#a855f7" : isLiked ? "rgba(244,63,94,0.35)" : "rgba(255,255,255,0.08)"};
      `;

      const thumbHTML = `<img src="${thumb}" alt="${rad.name}" style="width:44px; height:44px; border-radius:10px; object-fit:cover; flex-shrink:0; background:#1e293b;" onerror="this.outerHTML='<div style=\\'width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#7c3aed,#0d9488);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;\\'>📻</div>';" />`;

      row.innerHTML = `
        ${thumbHTML}
        <div class="item-info" style="flex:1; min-width:0;">
          <div class="item-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${rad.name}</div>
          <div class="item-sub">${rad.genre || "Live FM"}</div>
        </div>
        <div class="item-actions" style="display:flex; align-items:center; gap:6px;">
          <button type="button" class="mini-btn fav-rad-btn" title="Like Station" style="color:${isLiked ? "#f43f5e" : "#94a3b8"};">${isLiked ? "♥" : "♡"}</button>
          <button type="button" class="mini-btn play-rad-btn" title="Play">${isActive && !isPaused ? "❚❚" : "▶"}</button>
          <button type="button" class="mini-btn hide-rad-btn" title="Hide Station" style="color:#f87171;">✕</button>
        </div>
      `;

      row.onclick = () => playRadioAtIndex(idx);
      row.querySelector(".fav-rad-btn").onclick = e => {
        e.stopPropagation();
        toggleFavoriteRadio(radKey);
      };
      row.querySelector(".hide-rad-btn").onclick = e => hideRadioStation(e, radKey);
      box.appendChild(row);
    });

    if (s.hiddenRadios.size > 0) {
      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "mini-btn";
      restoreBtn.style.cssText = "width:100%; margin-top:10px; padding:10px; border-radius:12px; color:#38bdf8; border:1px dashed rgba(56,189,248,0.4);";
      restoreBtn.textContent = `↺ Restore ${s.hiddenRadios.size} Hidden Station(s)`;
      restoreBtn.onclick = restoreHiddenRadios;
      box.appendChild(restoreBtn);
    }
  }

  async function playRadioAtIndex(idx, isAutoSkip = false) {
    const s = ensureRadioState();
    const list = getVisibleRadios();
    if (!s || !list.length || typeof radioAudio === "undefined") return;

    if (typeof window.haltAllPlaybackModes === "function") {
      window.haltAllPlaybackModes("radio");
    }
    if (window.AD_STATE) {
      window.AD_STATE.mode = "radio";
      window.AD_STATE.currentTrack = null;
      window.AD_STATE.currentPodcast = null;
      window.AD_STATE.currentBook = null;
    }

    s.playToken = (s.playToken || 0) + 1;
    const token = s.playToken;
    if (!isAutoSkip) s.radioSkipCount = 0;

    const safeIdx = ((idx % list.length) + list.length) % list.length;
    const rad = list[safeIdx];
    const stream = rad.streamUrl || rad.url;

    if (typeof hardStopMusic === "function") hardStopMusic();
    clearTimeout(window._radioLoadTimer);

    s.isRadioMode = true;
    s.radioIndex = safeIdx;
    s.currentIndex = -1;
    s.silenceCounter = 0;

    syncModeSwitchUI(true);
    if (typeof syncPlayerModeControls === "function") syncPlayerModeControls(true);

    const titleEl = document.getElementById("playerTitle");
    if (titleEl) titleEl.textContent = rad.name;
    setRadioStatusBadge("CONNECTING", rad.genre || "Radio");

    let infoBanner = document.getElementById("radioInfoBanner");
    const artistEl = document.getElementById("playerArtist");
    if (!infoBanner && artistEl) {
      infoBanner = document.createElement("div");
      infoBanner.id = "radioInfoBanner";
      infoBanner.style.cssText = `
        margin: 8px auto 2px; max-width: 92%; padding: 6px 12px;
        border-radius: 10px; font-size: 11.5px; line-height: 1.4;
        color: #cbd5e1; background: rgba(168, 85, 247, 0.12);
        border: 1px solid rgba(168, 85, 247, 0.28); text-align: center;
      `;
      artistEl.insertAdjacentElement("afterend", infoBanner);
    }
    if (infoBanner) {
      infoBanner.textContent = rad.info || `${rad.genre || "Live FM"} • Streaming Live`;
      infoBanner.style.display = "block";
    }

    const thumb = (rad.thumb || rad.logoUrl || `./radio-thumbs/${rad.id}.webp`).trim();
    if (typeof updateCoverDisplay === "function") {
      updateCoverDisplay({
        title: rad.name,
        coverUrl: thumb,
        fallbackList: ["./logo.png"]
      });
    }

    radioAudio.volume = typeof getCurrentVolumeRatio === "function" ? getCurrentVolumeRatio() : 0.25;
    radioAudio.src = stream;

    if (typeof renderLibrary === "function") renderLibrary();
    renderRadioList();
    if (typeof switchTab === "function") switchTab("playerTab");

    window._radioLoadTimer = setTimeout(() => {
      if (token === s.playToken && s.isRadioMode && s.radioIndex === safeIdx && radioAudio.paused) {
        triggerNextRadioAutoSkip(rad.name, safeIdx);
      }
    }, 6000);

    try {
      await radioAudio.play();
      if (token !== s.playToken || !s.isRadioMode) {
        stopRadioEngine();
        if (typeof hardStopRadio === "function") hardStopRadio();
        return;
      }
      clearTimeout(window._radioLoadTimer);
      s.radioSkipCount = 0;
      setRadioStatusBadge("LIVE", rad.genre || "Radio");
      if (typeof setPlayingState === "function") setPlayingState(true);
    } catch (_) {
      if (token === s.playToken && s.isRadioMode) {
        clearTimeout(window._radioLoadTimer);
        if (typeof setPlayingState === "function") setPlayingState(false);
        triggerNextRadioAutoSkip(rad.name, safeIdx);
      }
    }
  }

  function triggerNextRadioAutoSkip(failedName, failedIdx) {
    const s = ensureRadioState();
    if (!s || !s.isRadioMode) return;
    const list = getVisibleRadios();
    s.radioSkipCount = (s.radioSkipCount || 0) + 1;

    if (s.radioSkipCount >= list.length) {
      s.radioSkipCount = 0;
      if (typeof setPlayingState === "function") setPlayingState(false);
      setRadioStatusBadge("OFFLINE", "Check Internet Connection");
      return;
    }

    setRadioStatusBadge("OFFLINE", `${failedName} • Skipping next...`);
    playRadioAtIndex(failedIdx + 1, true);
  }

  function bindRadioEvents() {
    const radioSearch = document.getElementById("radioSearchInput");
    if (radioSearch && radioSearch.dataset.radioBound !== "1") {
      radioSearch.dataset.radioBound = "1";
      radioSearch.oninput = renderRadioList;
    }

    if (typeof radioAudio !== "undefined" && radioAudio && radioAudio.dataset.radioBound !== "1") {
      radioAudio.dataset.radioBound = "1";

      radioAudio.onerror = () => {
        const s = ensureRadioState();
        if (s && s.isRadioMode && s.radioIndex >= 0) {
          clearTimeout(window._radioLoadTimer);
          const list = getVisibleRadios();
          const rad = list[s.radioIndex];
          triggerNextRadioAutoSkip(rad ? rad.name : "Station", s.radioIndex);
        }
      };

      radioAudio.onplaying = () => {
        const s = ensureRadioState();
        clearTimeout(window._radioLoadTimer);
        if (s) s.radioSkipCount = 0;
        if (s && s.isRadioMode && s.radioIndex >= 0) {
          const list = getVisibleRadios();
          const rad = list[s.radioIndex];
          if (rad) setRadioStatusBadge("LIVE", rad.genre || "Radio");
          if (typeof setPlayingState === "function") setPlayingState(true);
        }
      };
    }
  }

  window.DEFAULT_RADIOS = DEFAULT_RADIOS;
  window.stopRadioEngine = stopRadioEngine;
  window.setRadioStatusBadge = setRadioStatusBadge;
  window.syncModeSwitchUI = syncModeSwitchUI;
  window.getVisibleRadios = getVisibleRadios;
  window.toggleFavoriteRadio = toggleFavoriteRadio;
  window.hideRadioStation = hideRadioStation;
  window.restoreHiddenRadios = restoreHiddenRadios;
  window.renderRadioList = renderRadioList;
  window.playRadioAtIndex = playRadioAtIndex;
  window.triggerNextRadioAutoSkip = triggerNextRadioAutoSkip;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      bindRadioEvents();
      renderRadioList();
    });
  } else {
    bindRadioEvents();
    renderRadioList();
  }
})();
