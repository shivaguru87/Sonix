const REFERRAL_CODE = "shivaguru87";
const REFERRAL_LINK = `https://minepi.com/${REFERRAL_CODE}`;
const GRADS = [
  "linear-gradient(135deg,#00f0ff,#1d4ed8)",
  "linear-gradient(135deg,#8b5cf6,#ec4899)",
  "linear-gradient(135deg,#0ea5e9,#10b981)",
  "linear-gradient(135deg,#f59e0b,#8b5cf6)"
];

const audioEl = new Audio();

const state = {
  isPro: false,
  section: "all",
  chartSort: "listens",
  currentTrackId: null,
  playing: false,
  favorites: [],
  playlists: [{ name: "My Picks", tracks: [] }],
  licenses: [],
  tracks: []
};

const fmtDur = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, "0")}`;
const shortId = () => "L" + Math.random().toString(36).slice(2, 9).toUpperCase();

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
}

function openModal(title, html) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalOverlay").classList.remove("hidden");
}
document.getElementById("modalClose").onclick = () => document.getElementById("modalOverlay").classList.add("hidden");

audioEl.addEventListener("timeupdate", () => {
  const t = state.tracks.find(x => x.id === state.currentTrackId);
  if (!t || !audioEl.duration) return;
  const maxSec = state.isPro ? audioEl.duration : Math.min(30, audioEl.duration);
  document.getElementById("mpBar").style.width = `${Math.min(100, (audioEl.currentTime / maxSec) * 100)}%`;
  if (!state.isPro && audioEl.currentTime >= 30) {
    audioEl.pause();
    state.playing = false;
    document.getElementById("mpPlayBtn").textContent = "▶";
  }
});
audioEl.addEventListener("ended", () => {
  state.playing = false;
  document.getElementById("mpPlayBtn").textContent = "▶";
});

function playTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !t.audio_url) return;
  if (state.currentTrackId !== id) {
    audioEl.src = t.audio_url;
    state.currentTrackId = id;
    t.listens = (t.listens || 0) + 1;
  }
  audioEl.play().then(() => {
    state.playing = true;
    document.getElementById("mpTitle").textContent = t.title;
    document.getElementById("mpMeta").textContent = `${t.id} • ${t.category} • ${state.isPro ? "Full Track" : "30s Preview"}`;
    document.getElementById("mpPlayBtn").textContent = "⏸";
  }).catch(err => {
    openModal("Audio Playback Error", `<p>${err.message}</p>`);
  });
  renderAll();
}

function toggleFavorite(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
    t.favorites = Math.max(0, (t.favorites || 0) - 1);
  } else {
    state.favorites.push(id);
    t.favorites = (t.favorites || 0) + 1;
  }
  renderAll();
}

function likeTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (t) { t.likes = (t.likes || 0) + 1; renderAll(); }
}

function saveToPlaylist(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !state.playlists.length) return;
  if (!state.playlists[0].tracks.includes(id)) {
    state.playlists[0].tracks.push(id);
    t.saves = (t.saves || 0) + 1;
  }
  openModal("Saved to Playlist", `Added <strong>${t.title}</strong> to <strong>${state.playlists[0].name}</strong>.`);
  renderAll();
}

function shareTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const url = `${window.location.origin}/?track=${t.id}`;
  const msg = `Listen to "${t.title}" on Sonnix — AI Music & Commercial Beats on Pi Network!\n\nPlay preview or get a commercial license: ${url}\n\nNew to Pi Network? Create your free Pi Web3 account with my referral code ${REFERRAL_CODE} to start mining and get a mining rate boost:\n${REFERRAL_LINK}`;
  openModal("Share Track + Referral", `<div class="code-box">${msg.replace(/\n/g, "<br>")}</div><button class="btn-primary" onclick="navigator.clipboard.writeText(\`${msg}\`)">Copy Share Message</button>`);
}

function licenseTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const code = shortId();
  const memo = `SNX|${t.id.replace("SNX-", "")}|${code}`;
  const txid = "pi_demo_tx_" + Math.random().toString(16).slice(2, 12);
  t.downloads = (t.downloads || 0) + 1;
  state.licenses.unshift({ code, trackId: t.id, title: t.title, pricePi: t.download_price_pi, memo, txid, hash: t.master_hash });
  openModal("Commercial License Issued (Demo)", `
    <p><strong>${t.title}</strong> (${t.id}) — Non-Exclusive Commercial License</p>
    <div class="code-box">License Code: ${code}<br>Pi Wallet Memo: ${memo}<br>Amount: ${t.download_price_pi} Pi<br>Tx ID: ${txid}<br>Master Hash: ${t.master_hash}</div>
  `);
  renderAll();
}

async function deleteTrack(id) {
  if (!confirm(`Delete ${id} permanently from Neon and Blob storage?`)) return;
  const res = await fetch(`/api/tracks?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  const data = await res.json();
  if (!res.ok) return openModal("Delete Failed", data.error || "Could not delete track.");
  state.tracks = state.tracks.filter(t => t.id !== id);
  if (state.currentTrackId === id) { audioEl.pause(); state.playing = false; state.currentTrackId = null; }
  renderAll();
}

function trackCardHTML(t, idx) {
  const fav = state.favorites.includes(t.id);
  const grad = GRADS[idx % GRADS.length];
  return `
    <div class="glass-card track-card">
      <div class="track-cover" style="background:${grad}">
        <span class="stamp-pill">${t.id} • Verified AI</span>
        <span>${fmtDur(t.duration_sec)}</span>
      </div>
      <div class="track-title">${t.title}</div>
      <div class="track-meta">${t.category} • ${t.mood} • ${t.bpm} BPM • ${t.has_vocals ? "Vocals" : "Instrumental"}</div>
      <div class="track-metrics">
        <span>▶ ${t.listens || 0}</span>
        <span>👍 ${t.likes || 0}</span>
        <span>♥ ${t.favorites || 0}</span>
        <span>＋ ${t.saves || 0}</span>
        <span>⬇ ${t.downloads || 0}</span>
      </div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button>
        <button class="btn-outline-sm" onclick="likeTrack('${t.id}')">Like</button>
        <button class="btn-outline-sm" onclick="toggleFavorite('${t.id}')">${fav ? "♥ Saved" : "♡ Fav"}</button>
        <button class="btn-outline-sm" onclick="saveToPlaylist('${t.id}')">+ List</button>
        <button class="btn-outline-sm" onclick="shareTrack('${t.id}')">Share</button>
        <button class="btn-outline-sm" onclick="licenseTrack('${t.id}')">${Number(t.download_price_pi)} Pi</button>
      </div>
    </div>`;
}

async function loadTracks() {
  try {
    const res = await fetch("/api/tracks");
    const data = await res.json();
    state.tracks = data.tracks || [];
  } catch (err) {
    console.error("Failed to load tracks:", err);
  }
  renderAll();
}

function renderAll() {
  const homeFiltered = state.section === "all" ? state.tracks : state.tracks.filter(t => t.primary_section === state.section);
  document.getElementById("homeTracks").innerHTML = homeFiltered.length
    ? homeFiltered.map((t, i) => trackCardHTML(t, i)).join("")
    : `<p class="muted">No tracks uploaded yet. Go to <strong>Founder Admin</strong> to upload <code>SNX-001</code>.</p>`;

  const q = document.getElementById("searchInput").value.toLowerCase();
  const fv = document.getElementById("filterVocals").value;
  const fm = document.getElementById("filterMood").value;
  const fd = document.getElementById("filterDuration").value;
  const ft = document.getElementById("filterTempo").value;
  const explored = state.tracks.filter(t => {
    if (q && !`${t.title} ${t.category} ${t.mood}`.toLowerCase().includes(q)) return false;
    if (fv === "vocals" && !t.has_vocals) return false;
    if (fv === "instrumental" && t.has_vocals) return false;
    if (fm !== "all" && t.mood !== fm) return false;
    if (fd === "short" && t.duration_sec >= 60) return false;
    if (fd === "medium" && (t.duration_sec < 60 || t.duration_sec > 180)) return false;
    if (fd === "long" && t.duration_sec <= 180) return false;
    if (ft === "slow" && t.bpm >= 95) return false;
    if (ft === "mid" && (t.bpm < 95 || t.bpm > 120)) return false;
    if (ft === "fast" && t.bpm <= 120) return false;
    return true;
  });
  document.getElementById("exploreTracks").innerHTML = explored.map((t, i) => trackCardHTML(t, i)).join("") || `<p class="muted">No tracks match those filters.</p>`;

  const ranked = [...state.tracks].sort((a, b) => (b[state.chartSort] || 0) - (a[state.chartSort] || 0));
  document.getElementById("leaderboardList").innerHTML = ranked.map((t, i) => `
    <div class="glass-card lb-row">
      <div><strong>#${i + 1} ${t.title}</strong> <span class="muted">• ${t.id} • ${t.category}</span></div>
      <div class="track-metrics"><span>${state.chartSort}: <strong>${t[state.chartSort] || 0}</strong></span><button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button></div>
    </div>`).join("") || `<p class="muted">No tracks yet.</p>`;

  document.getElementById("adminTracksList").innerHTML = state.tracks.map(t => `
    <div class="glass-card lb-row">
      <div><strong>${t.id} — ${t.title}</strong> <span class="muted">• ${fmtDur(t.duration_sec)} • ${t.download_price_pi} Pi</span></div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button>
        <button class="btn-outline-sm" style="border-color:#ef4444;color:#f87171" onclick="deleteTrack('${t.id}')">Delete</button>
      </div>
    </div>`).join("") || `<p class="muted">No tracks in Neon yet.</p>`;

  document.getElementById("favoritesList").innerHTML = state.tracks.filter(t => state.favorites.includes(t.id)).map((t, i) => trackCardHTML(t, i)).join("") || `<p class="muted">No favorites yet.</p>`;
  document.getElementById("playlistsContainer").innerHTML = state.playlists.map(p => `<div class="glass-card"><strong>${p.name}</strong><p class="muted">${p.tracks.length} tracks</p></div>`).join("");
  document.getElementById("licensesList").innerHTML = state.licenses.map(l => `<div class="glass-card"><strong>${l.title}</strong> — <code>${l.code}</code> • Memo: <code>${l.memo}</code> • ${l.pricePi} Pi</div>`).join("") || `<p class="muted">No commercial licenses purchased yet.</p>`;
  document.getElementById("profileStats").innerHTML = `<span>${state.favorites.length} Favorites</span><span>${state.playlists.length} Playlists</span><span>${state.licenses.length} Licenses</span>`;
  document.getElementById("userStatus").textContent = state.isPro ? "Demo User • PRO" : "Demo User";
  document.getElementById("toggleProBtn").textContent = state.isPro ? "Disable Pro" : "Enable Pro (Demo)";
}

// Auto-detect duration when founder picks an MP3 file
document.getElementById("admFile").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const tmp = new Audio(URL.createObjectURL(file));
  tmp.addEventListener("loadedmetadata", () => {
    if (tmp.duration && Number.isFinite(tmp.duration)) {
      document.getElementById("admDuration").value = Math.round(tmp.duration);
    }
  });
});

// Upload MP3 -> Blob -> Save to Neon
document.getElementById("adminForm").onsubmit = async e => {
  e.preventDefault();
  const btn = document.getElementById("admSubmitBtn");
  const out = document.getElementById("adminHashOut");
  const file = document.getElementById("admFile").files[0];
  if (!file) return;

  btn.disabled = true;
  btn.textContent = "Uploading MP3...";
  out.textContent = "Calculating SHA-256 hash & uploading to Vercel Blob...";

  try {
    const hash = await sha256File(file);
    const upRes = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      body: file
    });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || "Audio upload failed");

    const saveRes = await fetch("/api/tracks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: document.getElementById("admTitle").value.trim(),
        primary_section: document.getElementById("admSection").value,
        category: document.getElementById("admCategory").value.trim(),
        mood: document.getElementById("admMood").value,
        bpm: Number(document.getElementById("admBpm").value),
        duration_sec: Number(document.getElementById("admDuration").value) || 0,
        download_price_pi: Math.max(0.1, Number(document.getElementById("admPrice").value)),
        has_vocals: document.getElementById("admVocals").checked,
        audio_url: upData.url,
        master_hash: hash
      })
    });
    const saveData = await saveRes.json();
    if (!saveRes.ok) throw new Error(saveData.error || "Saving to Neon failed");

    out.textContent = `Published ${saveData.track.id} (${saveData.track.title}) • SHA-256: ${hash}`;
    e.target.reset();
    await loadTracks();
  } catch (err) {
    out.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "Upload & Publish Track";
  }
};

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
  if (state.playing) { audioEl.pause(); state.playing = false; document.getElementById("mpPlayBtn").textContent = "▶"; }
  else if (state.currentTrackId) playTrack(state.currentTrackId);
  else if (state.tracks.length) playTrack(state.tracks[0].id);
};
document.getElementById("mpShareBtn").onclick = () => state.tracks.length && shareTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("mpLicenseBtn").onclick = () => state.tracks.length && licenseTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("toggleProBtn").onclick = () => { state.isPro = !state.isPro; renderAll(); };
document.getElementById("subscribeBtn").onclick = () => { state.isPro = true; renderAll(); openModal("Sonnix Pro Activated (Demo)", "Unlimited full-length streaming unlocked for this session."); };
document.getElementById("createPlaylistBtn").onclick = () => {
  const name = prompt("Playlist name:");
  if (name) { state.playlists.push({ name, tracks: [] }); renderAll(); }
};
document.getElementById("shareProfileBtn").onclick = () => state.tracks.length && shareTrack(state.tracks[0].id);
document.getElementById("verifyBtn").onclick = () => {
  const q = document.getElementById("verifyInput").value.trim().toUpperCase();
  const out = document.getElementById("verifyResult");
  const track = state.tracks.find(t => t.id === q);
  const lic = state.licenses.find(l => l.code === q);
  out.classList.remove("hidden");
  if (lic) out.innerHTML = `<strong>✔ Verified Commercial License</strong><br>Track: ${lic.title} (${lic.trackId})<br>Memo: <code>${lic.memo}</code><br>Tx ID: <code>${lic.txid}</code>`;
  else if (track) out.innerHTML = `<strong>✔ Verified Founder-Stamped AI Track</strong><br>${track.title} (${track.id})<br>Master Hash: <code>${track.master_hash}</code>`;
  else out.innerHTML = `<strong>No match found.</strong>`;
};

loadTracks();
