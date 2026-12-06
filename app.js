function getRadioLogoCandidates(station) {
  const slug = String(station.name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return [
    station.logo,
    station.coverUrl,
    station.artwork,
    station.thumb,
    station.id ? `./radio-thumbs/${station.id}.png` : "",
    station.id ? `./thumb/${station.id}.png` : "",
    slug ? `./radio-thumbs/${slug}.png` : "",
    slug ? `./thumb/${slug}.png` : "",
    "./radio-thumbs/logo.png",
    "./thumb/logo.png",
    "./logo.png"
  ].filter((v, i, arr) => typeof v === "string" && v.trim() && arr.indexOf(v) === i);
}

function attachSafeStationLogo(imgEl, station) {
  const candidates = getRadioLogoCandidates(station);
  let idx = 0;
  const tryNext = () => {
    if (idx < candidates.length) {
      imgEl.src = candidates[idx++];
    } else {
      imgEl.onerror = null;
      imgEl.style.display = "none";
      const badge = document.createElement("div");
      badge.className = "item-thumb item-thumb-badge";
      badge.textContent = (station.name || "FM")
        .split(/\s+/)
        .slice(0, 2)
        .map(w => w[0] || "")
        .join("")
        .toUpperCase();
      imgEl.parentNode?.insertBefore(badge, imgEl);
    }
  };
  imgEl.onerror = tryNext;
  tryNext();
}
