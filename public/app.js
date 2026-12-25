const REFERRAL_CODE = "shivaguru87";
const REFERRAL_LINK = `https://minepi.com/${REFERRAL_CODE}`;

const state = {
  isPro: false,
  section: "all",
  chartSort: "listens",
  currentTrackId: null,
  playing: false,
  progress: 0,
  timer: null,
  audioCtx: null,
  osc: null,
  favorites: ["SNX-001"],
  playlists: [{ name: "YouTube BGM Picks", tracks: ["SNX-002"] }],
  licenses: [],
  tracks: [
    {
      id: "SNX-001", title: "Neon Horizon", section: "listen", category: "Electronic",
      mood: "Energetic", vocals: false, bpm: 124, durationSec: 192, pricePi: 0.1,
      listens: 1240, likes: 312, favorites: 185, saves: 140, downloads: 29,
      grad: "linear-gradient(135deg,#00f0ff,#1d4ed8)", hash: "9f4a2c8e7b1d45a0"
    },
    {
      id: "SNX-002", title: "Creator Pulse (Vlog Bed)", section: "work", category: "YouTube",
      mood: "Inspiring", vocals: false, bpm: 108, durationSec: 148, pricePi: 0.15,
      listens: 980, likes: 245, favorites: 162, saves: 210, downloads: 44,
      grad: "linear-gradient(135deg,#8b5cf6,#ec4899)", hash: "3c8e1a9d5f2b7712"
    },
    {
      id: "SNX-003", title: "Midnight Cafe Lo-Fi", section: "work", category: "Cafe & Retail",
      mood: "Calm", vocals: false, bpm: 84, durationSec: 215, pricePi: 0.1,
      listens: 845, likes: 298, favorites: 221, saves: 175, downloads: 38,
      grad: "linear-gradient(135deg,#0ea5e9,#10b981)", hash: "7a1d4f0c9e8b2201"
    },
    {
      id: "SNX-004", title: "Short Hook Drop", section: "work", category: "Shorts & Reels",
      mood: "Energetic", vocals: true, bpm: 132, durationSec: 45, pricePi: 0.2,
      listens: 1510, likes: 410, favorites: 260, saves: 305, downloads: 61,
      grad: "linear-gradient(135deg,#f59e0b,#8b5cf6)", hash: "5e9b2a1c4d8f3309"
    }
  ]
};

const fmtDur = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const shortId = () => "L" + Math.random().toString(36).slice(2, 9).toUpperCase();

async function sha256Short(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
}

function openModal(title, html) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalOverlay").classList.remove("hidden");
}
document.getElementById("modalClose").onclick = () => document.getElementById("modalOverlay").classList.add("hidden");

function stopSynth() {
  clearInterval(state.timer);
  if (state.osc) { try { state.osc.stop(); } catch {} state.osc = null; }
  state.playing = false;
  document.getElementById("mpPlayBtn").textContent = "▶";
}

function playTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  stopSynth();
  state.currentTrackId = id;
  state.playing = true;
  state.progress = 0;
  t.listens++;

  document.getElementById("mpTitle").textContent = t.title;
  document.getElementById("mpMeta").textContent = `${t.category} • ${t.bpm} BPM • ${state.isPro ? "Full Track" : "30s Preview"}`;
  document.getElementById("mpPlayBtn").textContent = "⏸";

  // Demo soft synth tone so Play works immediately with zero external audio files
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (AudioCtx) {
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = 180 + (t.bpm % 100) * 2;
    gain.gain.value = 0.025;
    osc.connect(gain); gain.connect(state.audioCtx.destination);
    osc.start(); state.osc = osc;
  }

  const maxSec = state.isPro ? Math.min(t.durationSec, 60) : 30;
  state.timer = setInterval(() => {
    state.progress += 1;
    document.getElementById("mpBar").style.width = `${Math.min(100, (state.progress / maxSec) * 100)}%`;
    if (state.progress >= maxSec) stopSynth();
  }, 1000);
  renderAll();
}

function toggleFavorite(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
    t.favorites = Math.max(0, t.favorites - 1);
  } else {
    state.favorites.push(id);
    t.favorites++;
  }
  renderAll();
}

function likeTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (t) { t.likes++; renderAll(); }
}

function saveToPlaylist(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !state.playlists.length) return;
  if (!state.playlists[0].tracks.includes(id)) {
    state.playlists[0].tracks.push(id);
    t.saves++;
  }
  openModal("Saved to Playlist", `Added <strong>${t.title}</strong> to <strong>${state.playlists[0].name}</strong>.`);
  renderAll();
}

function shareTrack(id) {
  const t = state.tracks.find(x => x.id === id) || state.tracks[0];
  const url = `${window.location.origin}/?track=${t.id}`;
  const msg = `Listen to "${t.title}" on Sonix — AI Music & Commercial Beats on Pi Network!\n\nPlay preview or get a commercial license: ${url}\n\nNew to Pi Network? Create your free Pi Web3 account with my referral code ${REFERRAL_CODE} to start mining and get a mining rate boost:\n${REFERRAL_LINK}`;
  openModal("Share Track + Referral", `<div class="code-box">${msg.replace(/\n/g, "<br>")}</div><button class="btn-primary" onclick="navigator.clipboard.writeText(\`${msg}\`)">Copy Share Message</button>`);
}

function licenseTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const code = shortId();
  const memo = `SNX|${t.id.replace("SNX-", "")}|${code}`;
  const txid = "pi_demo_tx_" + Math.random().toString(16).slice(2, 12);
  t.downloads++;
  const lic = { code, trackId: t.id, title: t.title, pricePi: t.pricePi, memo, txid, hash: t.hash, date: new Date().toLocaleDateString() };
  state.licenses.unshift(lic);
  openModal("Commercial License Issued (Demo)", `
    <p><strong>${t.title}</strong> (${t.id}) — Non-Exclusive Commercial License</p>
    <div class="code-box">License Code: ${code}<br>Pi Wallet Memo: ${memo}<br>Amount: ${t.pricePi} Pi<br>Tx ID: ${txid}<br>Master Hash: ${t.hash}</div>
    <p class="muted">In production, the memo above is engraved permanently on the Pi Blockchain via Pi SDK checkout.</p>
  `);
  renderAll();
}

function trackCardHTML(t) {
  const fav = state.favorites.includes(t.id);
  return `
    <div class="glass-card track-card">
      <div class="track-cover" style="background:${t.grad}">
        <span class="stamp-pill">Verified AI • Founder Stamp</span>
        <span>${fmtDur(t.durationSec)}</span>
      </div>
      <div class="track-title">${t.title}</div>
      <div class="track-meta">${t.category} • ${t.mood} • ${t.bpm} BPM • ${t.vocals ? "Vocals" : "Instrumental"}</div>
      <div class="track-metrics">
        <span>▶ ${t.listens}</span>
        <span>👍 ${t.likes}</span>
        <span>♥ ${t.favorites}</span>
        <span>＋ ${t.saves}</span>
        <span>⬇ ${t.downloads}</span>
      </div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button>
        <button class="btn-outline-sm" onclick="likeTrack('${t.id}')">Like</button>
        <button class="btn-outline-sm" onclick="toggleFavorite('${t.id}')">${fav ? "♥ Saved" : "♡ Fav"}</button>
        <button class="btn-outline-sm" onclick="saveToPlaylist('${t.id}')">+ List</button>
        <button class="btn-outline-sm" onclick="shareTrack('${t.id}')">Share</button>
        <button class="btn-outline-sm" onclick="licenseTrack('${t.id}')">${t.pricePi} Pi</button>
      </div>
    </div>`;
}

function renderAll() {
  const homeFiltered = state.section === "all" ? state.tracks : state.tracks.filter(t => t.section === state.section);
  document.getElementById("homeTracks").innerHTML = homeFiltered.map(trackCardHTML).join("");

  const q = document.getElementById("searchInput").value.toLowerCase();
  const fv = document.getElementById("filterVocals").value;
  const fm = document.getElementById("filterMood").value;
  const fd = document.getElementById("filterDuration").value;
  const ft = document.getElementById("filterTempo").value;
  const explored = state.tracks.filter(t => {
    if (q && !`${t.title} ${t.category} ${t.mood}`.toLowerCase().includes(q)) return false;
    if (fv === "vocals" && !t.vocals) return false;
    if (fv === "instrumental" && t.vocals) return false;
    if (fm !== "all" && t.mood !== fm) return false;
    if (fd === "short" && t.durationSec >= 60) return false;
    if (fd === "medium" && (t.durationSec < 60 || t.durationSec > 180)) return false;
    if (fd === "long" && t.durationSec <= 180) return false;
    if (ft === "slow" && t.bpm >= 95) return false;
    if (ft === "mid" && (t.bpm < 95 || t.bpm > 120)) return false;
    if (ft === "fast" && t.bpm <= 120) return false;
    return true;
  });
  document.getElementById("exploreTracks").innerHTML = explored.map(trackCardHTML).join("") || `<p class="muted">No tracks match those filters.</p>`;

  const ranked = [...state.tracks].sort((a, b) => b[state.chartSort] - a[state.chartSort]);
  document.getElementById("leaderboardList").innerHTML = ranked.map((t, i) => `
    <div class="glass-card lb-row">
      <div><strong>#${i + 1} ${t.title}</strong> <span class="muted">• ${t.category}</span></div>
      <div class="track-metrics"><span>${state.chartSort}: <strong>${t[state.chartSort]}</strong></span><button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button></div>
    </div>`).join("");

  document.getElementById("favoritesList").innerHTML = state.tracks.filter(t => state.favorites.includes(t.id)).map(trackCardHTML).join("") || `<p class="muted">No favorites yet.</p>`;
  document.getElementById("playlistsContainer").innerHTML = state.playlists.map(p => `<div class="glass-card"><strong>${p.name}</strong><p class="muted">${p.tracks.length} tracks</p></div>`).join("");
  document.getElementById("licensesList").innerHTML = state.licenses.map(l => `<div class="glass-card"><strong>${l.title}</strong> — <code>${l.code}</code> • Memo: <code>${l.memo}</code> • ${l.pricePi} Pi</div>`).join("") || `<p class="muted">No commercial licenses purchased yet.</p>`;

  document.getElementById("profileStats").innerHTML = `<span>${state.favorites.length} Favorites</span><span>${state.playlists.length} Playlists</span><span>${state.licenses.length} Licenses</span>`;
  document.getElementById("userStatus").textContent = state.isPro ? "Demo User • PRO" : "Demo User";
  document.getElementById("toggleProBtn").textContent = state.isPro ? "Disable Pro" : "Enable Pro (Demo)";
}

// Navigation & Events
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".nav-btn, .view").forEach(el => el.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById("view-" + btn.dataset.view).classList.add("active");
  };
});
document.querySelectorAll(".hero .pill").forEach(p => {
  p.onclick = () => {
    document.querySelectorAll(".hero .pill").forEach(x => x.classList.remove("active"));
    p.classList.add("active"); state.section = p.dataset.section; renderAll();
  };
});
document.querySelectorAll("#chartTabs .pill").forEach(p => {
  p.onclick = () => {
    document.querySelectorAll("#chartTabs .pill").forEach(x => x.classList.remove("active"));
    p.classList.add("active"); state.chartSort = p.dataset.sort; renderAll();
  };
});
["searchInput", "filterVocals", "filterMood", "filterDuration", "filterTempo"].forEach(id => {
  document.getElementById(id).oninput = renderAll;
});
document.getElementById("mpPlayBtn").onclick = () => {
  if (state.playing) stopSynth();
  else playTrack(state.currentTrackId || state.tracks[0].id);
};
document.getElementById("mpShareBtn").onclick = () => shareTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("mpLicenseBtn").onclick = () => licenseTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("toggleProBtn").onclick = () => { state.isPro = !state.isPro; renderAll(); };
document.getElementById("subscribeBtn").onclick = () => { state.isPro = true; renderAll(); openModal("Sonix Pro Activated (Demo)", "Unlimited full-length streaming unlocked for this session."); };
document.getElementById("createPlaylistBtn").onclick = () => {
  const name = prompt("Playlist name:");
  if (name) { state.playlists.push({ name, tracks: [] }); renderAll(); }
};
document.getElementById("shareProfileBtn").onclick = () => shareTrack(state.tracks[0].id);
document.getElementById("verifyBtn").onclick = () => {
  const q = document.getElementById("verifyInput").value.trim().toUpperCase();
  const out = document.getElementById("verifyResult");
  const track = state.tracks.find(t => t.id === q);
  const lic = state.licenses.find(l => l.code === q);
  out.classList.remove("hidden");
  if (lic) out.innerHTML = `<strong>✔ Verified Commercial License</strong><br>Track: ${lic.title} (${lic.trackId})<br>Memo: <code>${lic.memo}</code><br>Tx ID: <code>${lic.txid}</code>`;
  else if (track) out.innerHTML = `<strong>✔ Verified Founder-Stamped AI Track</strong><br>${track.title} (${track.id})<br>Master Hash: <code>${track.hash}</code>`;
  else out.innerHTML = `<strong>No match found.</strong> Try <code>SNX-001</code> or a purchased License Code.`;
};
document.getElementById("adminForm").onsubmit = async e => {
  e.preventDefault();
  const title = document.getElementById("admTitle").value;
  const hash = await sha256Short(title + Date.now());
  const id = "SNX-" + String(state.tracks.length + 1).padStart(3, "0");
  state.tracks.unshift({
    id, title, section: document.getElementById("admSection").value,
    category: document.getElementById("admCategory").value, mood: document.getElementById("admMood").value,
    vocals: document.getElementById("admVocals").checked, bpm: Number(document.getElementById("admBpm").value),
    durationSec: 180, pricePi: Math.max(0.1, Number(document.getElementById("admPrice").value)),
    listens: 0, likes: 0, favorites: 0, saves: 0, downloads: 0,
    grad: "linear-gradient(135deg,#00f0ff,#8b5cf6)", hash
  });
  document.getElementById("adminHashOut").textContent = `Published ${id} with SHA-256 stamp: ${hash}`;
  e.target.reset();
  renderAll();
};

renderAll();
