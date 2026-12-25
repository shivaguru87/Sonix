const REFERRAL_CODE = "shivaguru87";
const REFERRAL_LINK = `https://minepi.com/${REFERRAL_CODE}`;
const GRADS = [
  "linear-gradient(135deg,#00f0ff,#1d4ed8)",
  "linear-gradient(135deg,#8b5cf6,#ec4899)",
  "linear-gradient(135deg,#0ea5e9,#10b981)",
  "linear-gradient(135deg,#f59e0b,#8b5cf6)"
];

const LANG_CARDS = [
  "Instrumental", "English", "Tamil", "Hindi", "Punjabi",
  "Spanish", "Arabic", "French", "Japanese", "Korean"
];

const audioEl = new Audio();

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const state = {
  isPro: false,
  founderKey: sessionStorage.getItem("sonnix_founder_key") || "",
  section: "all",
  chartSort: "listens",
  langOffset: 0,
  currentTrackId: null,
  playing: false,
  editingCoverTrackId: null,
  favorites: loadLocal("sonnix_favorites", []),
  playlists: loadLocal("sonnix_playlists", [{ name: "My Picks", tracks: [] }]),
  licenses: loadLocal("sonnix_licenses", []),
  tracks: []
};

function saveLocal() {
  localStorage.setItem("sonnix_favorites", JSON.stringify(state.favorites));
  localStorage.setItem("sonnix_playlists", JSON.stringify(state.playlists));
  localStorage.setItem("sonnix_licenses", JSON.stringify(state.licenses));
}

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

function switchView(viewName) {
  document.querySelectorAll(".nav-btn, .view").forEach(el => el.classList.remove("active"));
  const navBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
  const viewEl = document.getElementById("view-" + viewName);
  if (navBtn) navBtn.classList.add("active");
  if (viewEl) viewEl.classList.add("active");
  closeDrawer();
}

// Persist engagement atomically to Neon
async function persistEngage(trackId, action, license = null) {
  try {
    const res = await fetch("/api/engage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ track_id: trackId, action, license })
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.track) {
      const idx = state.tracks.findIndex(t => t.id === trackId);
      if (idx !== -1) state.tracks[idx] = data.track;
      renderAll();
    }
  } catch (err) {
    console.warn("Engage sync failed:", err.message);
  }
}

// Hamburger drawer
const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("sidebarBackdrop");
function closeDrawer() { sidebar.classList.remove("open"); backdrop.classList.add("hidden"); }
document.getElementById("menuToggle").onclick = () => { sidebar.classList.add("open"); backdrop.classList.remove("hidden"); };
document.getElementById("menuClose").onclick = closeDrawer;
backdrop.onclick = closeDrawer;

// Founder Mode UI sync
function syncFounderUI() {
  const unlocked = Boolean(state.founderKey);
  document.getElementById("adminNavBtn").classList.toggle("hidden", !unlocked);
  document.getElementById("founderLoginBtn").classList.toggle("hidden", unlocked);
  document.getElementById("founderLogoutBtn").classList.toggle("hidden", !unlocked);
}

document.getElementById("founderLoginBtn").onclick = async () => {
  const key = prompt("Enter Founder Admin Key:");
  if (!key) return;
  const res = await fetch("/api/tracks?verify=1", { headers: { "x-founder-key": key } });
  if (!res.ok) return openModal("Access Denied", "Incorrect Founder Admin key.");
  state.founderKey = key;
  sessionStorage.setItem("sonnix_founder_key", key);
  syncFounderUI();
  switchView("admin");
};

document.getElementById("founderLogoutBtn").onclick = () => {
  state.founderKey = "";
  sessionStorage.removeItem("sonnix_founder_key");
  syncFounderUI();
  switchView("home");
};

// Audio player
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
    persistEngage(id, "listen");
  }
  audioEl.play().then(() => {
    state.playing = true;
    document.getElementById("mpTitle").textContent = t.title;
    document.getElementById("mpMeta").textContent = `${t.id} • ${t.language || "Instrumental"} • ${state.isPro ? "Full Track" : "30s Preview"}`;
    document.getElementById("mpPlayBtn").textContent = "⏸";
  }).catch(err => openModal("Audio Playback Error", `<p>${err.message}</p>`));
  renderAll();
}

function toggleFavorite(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
    t.favorites = Math.max(0, (t.favorites || 0) - 1);
    persistEngage(id, "favorite_dec");
  } else {
    state.favorites.push(id);
    t.favorites = (t.favorites || 0) + 1;
    persistEngage(id, "favorite_inc");
  }
  saveLocal();
  renderAll();
}

function likeTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  t.likes = (t.likes || 0) + 1;
  persistEngage(id, "like");
  renderAll();
}

function saveToPlaylist(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !state.playlists.length) return;
  if (!state.playlists[0].tracks.includes(id)) {
    state.playlists[0].tracks.push(id);
    t.saves = (t.saves || 0) + 1;
    persistEngage(id, "save");
    saveLocal();
  }
  openModal("Saved to Playlist", `Added <strong>${t.title}</strong> to <strong>${state.playlists[0].name}</strong>.`);
  renderAll();
}

function shareTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const url = `${window.location.origin}/?track=${t.id}`;
  const msg = `Listen to "${t.title}" on Sonnix — AI Music & Commercial Beats on Pi Network!\n\nPlay preview or get a commercial license: ${url}\n\nNew to Pi Network? Create your free Pi Web3 account with my referral code ${REFERRAL_CODE}:\n${REFERRAL_LINK}`;
  openModal("Share Track + Referral", `<div class="code-box">${msg.replace(/\n/g, "<br>")}</div><button class="btn-primary" onclick="navigator.clipboard.writeText(\`${msg}\`)">Copy Share Message</button>`);
}

function licenseTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const code = shortId();
  const memo = `SNX|${t.id.replace("SNX-", "")}|${code}`;
  const txid = "pi_demo_tx_" + Math.random().toString(16).slice(2, 12);
  const lic = { code, trackId: t.id, title: t.title, pricePi: t.download_price_pi, memo, txid, hash: t.master_hash };
  t.downloads = (t.downloads || 0) + 1;
  state.licenses.unshift(lic);
  saveLocal();
  persistEngage(id, "download", lic);
  openModal("Commercial License Issued (Demo)", `<p><strong>${t.title}</strong> (${t.id})</p><div class="code-box">License Code: ${code}<br>Pi Wallet Memo: ${memo}<br>Amount: ${t.download_price_pi} Pi<br>Tx ID: ${txid}</div>`);
  renderAll();
}

async function deleteTrack(id) {
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  if (!confirm(`Delete ${id} permanently from Neon and Blob storage?`)) return;
  const res = await fetch(`/api/tracks?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "x-founder-key": state.founderKey }
  });
  const data = await res.json();
  if (!res.ok) return openModal("Delete Failed", data.error || "Could not delete track.");
  state.tracks = state.tracks.filter(t => t.id !== id);
  if (state.currentTrackId === id) { audioEl.pause(); state.playing = false; state.currentTrackId = null; }
  renderAll();
}

// Hidden file input to attach/replace cover art on any existing track
let rowCoverInput = document.getElementById("rowCoverInput");
if (!rowCoverInput) {
  rowCoverInput = document.createElement("input");
  rowCoverInput.type = "file";
  rowCoverInput.accept = "image/*";
  rowCoverInput.id = "rowCoverInput";
  rowCoverInput.className = "hidden";
  document.body.appendChild(rowCoverInput);
}

function editTrackCover(id) {
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  state.editingCoverTrackId = id;
  rowCoverInput.value = "";
  rowCoverInput.click();
}

rowCoverInput.addEventListener("change", async e => {
  const file = e.target.files[0];
  const id = state.editingCoverTrackId;
  if (!file || !id) return;

  const out = document.getElementById("adminHashOut");
  if (out) out.textContent = `Uploading cover for ${id}...`;

  try {
    const upRes = await fetch(`/api/upload?filename=${encodeURIComponent("cover-" + id + "-" + file.name)}`, {
      method: "POST",
      headers: { "x-founder-key": state.founderKey },
      body: file
    });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || "Cover upload failed");

    const patchRes = await fetch("/api/tracks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey },
      body: JSON.stringify({ id, cover_url: upData.url })
    });
    const patchData = await patchRes.json();
    if (!patchRes.ok) throw new Error(patchData.error || "Saving cover failed");

    if (out) out.textContent = `Updated cover art for ${id}.`;
    await loadTracks();
  } catch (err) {
    if (out) out.textContent = `Cover Error: ${err.message}`;
  } finally {
    state.editingCoverTrackId = null;
  }
});

function selectLanguageCard(lang) {
  const fl = document.getElementById("filterLanguage");
  const ft = document.getElementById("filterType");
  if (fl) fl.value = lang;
  if (ft) ft.value = "all";
  switchView("explore");
  renderAll();
}

function selectBgmCard() {
  const fl = document.getElementById("filterLanguage");
  const ft = document.getElementById("filterType");
  if (fl) fl.value = "all";
  if (ft) ft.value = "bgm";
  switchView("explore");
  renderAll();
}

function renderCategoryCarousel() {
  const wrap = document.getElementById("homeCategoryCards");
  if (!wrap) return;
  const visible = LANG_CARDS.slice(state.langOffset, state.langOffset + 4);
  const label = document.getElementById("langPageLabel");
  if (label) label.textContent = `${state.langOffset + 1}–${state.langOffset + visible.length} of ${LANG_CARDS.length}`;

  const langHTML = visible.map((lang, i) => {
    const count = state.tracks.filter(t => (t.language || "Instrumental") === lang).length;
    return `
      <div class="glass-card category-card" onclick="selectLanguageCard('${lang}')">
        <div class="track-cover" style="height:82px;background:${GRADS[(state.langOffset + i) % GRADS.length]}">
          <span class="stamp-pill">${lang}</span>
          <span>${count}</span>
        </div>
        <div class="track-title" style="margin-top:8px">${lang} Music</div>
        <div class="track-meta">Tap to browse ${lang}</div>
      </div>`;
  }).join("");

  const bgmCount = state.tracks.filter(t => t.track_type === "bgm").length;
  const bgmHTML = `
    <div class="glass-card category-card" onclick="selectBgmCard()">
      <div class="track-cover" style="height:82px;background:linear-gradient(135deg,#0f172a,#00f0ff)">
        <span class="stamp-pill">BGM</span>
        <span>${bgmCount}</span>
      </div>
      <div class="track-title" style="margin-top:8px">BGM & Scores</div>
      <div class="track-meta">Background music</div>
    </div>`;

  wrap.innerHTML = langHTML + bgmHTML;
}

function trackCardHTML(t, idx) {
  const fav = state.favorites.includes(t.id);
  const grad = GRADS[idx % GRADS.length];
  const typeLabel = t.track_type === "beat_sample" ? "Beat" : (t.track_type === "bgm" ? "BGM" : "Song");
  const coverHTML = t.cover_url
    ? `<div style="position:relative">
         <img src="${t.cover_url}" class="cover-img" alt="${t.title}" />
         <div style="position:absolute;bottom:8px;left:8px;right:8px;display:flex;justify-content:space-between;font-size:0.72rem;font-weight:700">
           <span class="stamp-pill">${t.id} • ${typeLabel}</span>
           <span class="stamp-pill">${fmtDur(t.duration_sec)}</span>
         </div>
       </div>`
    : `<div class="track-cover" style="background:${grad}">
         <span class="stamp-pill">${t.id} • ${typeLabel}</span>
         <span>${fmtDur(t.duration_sec)}</span>
       </div>`;

  return `
    <div class="glass-card track-card">
      ${coverHTML}
      <div class="track-title">${t.title}</div>
      <div class="track-meta">${t.category} • ${t.language || "Instrumental"} • ${t.mood} • ${t.bpm} BPM</div>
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
  renderCategoryCarousel();

  const homeFiltered = state.section === "all" ? state.tracks : state.tracks.filter(t => t.primary_section === state.section);
  document.getElementById("homeTracks").innerHTML = homeFiltered.length
    ? homeFiltered.map((t, i) => trackCardHTML(t, i)).join("")
    : `<p class="muted">No tracks uploaded yet.</p>`;

  const q = document.getElementById("searchInput").value.toLowerCase();
  const fType = document.getElementById("filterType")?.value || "all";
  const fCat = document.getElementById("filterCategory")?.value || "all";
  const fl = document.getElementById("filterLanguage").value;
  const fv = document.getElementById("filterVocals").value;
  const fm = document.getElementById("filterMood").value;
  const fd = document.getElementById("filterDuration").value;
  const ft = document.getElementById("filterTempo").value;
  const explored = state.tracks.filter(t => {
    const lang = t.language || "Instrumental";
    const tType = t.track_type || "song";
    if (q && !`${t.title} ${t.category} ${t.mood} ${lang} ${tType}`.toLowerCase().includes(q)) return false;
    if (fType !== "all" && tType !== fType) return false;
    if (fCat !== "all" && (t.category || "") !== fCat) return false;
    if (fl !== "all" && lang !== fl) return false;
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
      <div><strong>#${i + 1} ${t.title}</strong> <span class="muted">• ${t.id} • ${t.language || "Instrumental"}</span></div>
      <div class="track-metrics"><span>${state.chartSort}: <strong>${t[state.chartSort] || 0}</strong></span><button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button></div>
    </div>`).join("") || `<p class="muted">No tracks yet.</p>`;

  document.getElementById("adminTracksList").innerHTML = state.tracks.map(t => `
    <div class="glass-card lb-row">
      <div><strong>${t.id} — ${t.title}</strong> <span class="muted">• ${t.language || "Instrumental"} • ${t.cover_url ? "Cover ✓" : "No cover"} • ${fmtDur(t.duration_sec)} • ${t.download_price_pi} Pi</span></div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playTrack('${t.id}')">Play</button>
        <button class="btn-outline-sm" onclick="editTrackCover('${t.id}')">${t.cover_url ? "Change Cover" : "+ Cover"}</button>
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

// Carousel buttons
document.getElementById("langPrevBtn")?.addEventListener("click", () => {
  state.langOffset = Math.max(0, state.langOffset - 4);
  renderCategoryCarousel();
});
document.getElementById("langNextBtn")?.addEventListener("click", () => {
  state.langOffset = Math.min(LANG_CARDS.length - 4, state.langOffset + 4);
  renderCategoryCarousel();
});

// Custom language toggle
document.getElementById("admLanguage").addEventListener("change", e => {
  document.getElementById("admCustomLanguage").classList.toggle("hidden", e.target.value !== "__custom__");
});

// Auto-detect duration when founder picks MP3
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

// Upload MP3 (+ optional Cover) -> Blob -> Neon (Founder-Key Protected)
document.getElementById("adminForm").onsubmit = async e => {
  e.preventDefault();
  if (!state.founderKey) return openModal("Access Denied", "Please sign in with Founder Login first.");

  const btn = document.getElementById("admSubmitBtn");
  const out = document.getElementById("adminHashOut");
  const file = document.getElementById("admFile").files[0];
  const coverFile = document.getElementById("admCover")?.files?.[0] || null;
  if (!file) return;

  const langSel = document.getElementById("admLanguage").value;
  const language = langSel === "__custom__"
    ? (document.getElementById("admCustomLanguage").value.trim() || "Other")
    : langSel;

  btn.disabled = true;
  btn.textContent = "Uploading...";
  out.textContent = "Calculating SHA-256 hash & uploading to Vercel Blob...";

  try {
    const hash = await sha256File(file);
    const upRes = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, {
      method: "POST",
      headers: { "x-founder-key": state.founderKey },
      body: file
    });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || "Audio upload failed");

    let coverUrl = null;
    if (coverFile) {
      out.textContent = "Uploading optional cover art...";
      const covRes = await fetch(`/api/upload?filename=${encodeURIComponent("cover-" + coverFile.name)}`, {
        method: "POST",
        headers: { "x-founder-key": state.founderKey },
        body: coverFile
      });
      const covData = await covRes.json();
      if (!covRes.ok) throw new Error(covData.error || "Cover upload failed");
      coverUrl = covData.url;
    }

    const saveRes = await fetch("/api/tracks", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey },
      body: JSON.stringify({
        title: document.getElementById("admTitle").value.trim(),
        track_type: document.getElementById("admType")?.value || "song",
        primary_section: document.getElementById("admSection").value,
        category: document.getElementById("admCategory").value.trim(),
        language,
        mood: document.getElementById("admMood").value,
        bpm: Number(document.getElementById("admBpm").value),
        duration_sec: Number(document.getElementById("admDuration").value) || 0,
        download_price_pi: Math.max(0.1, Number(document.getElementById("admPrice").value)),
        has_vocals: document.getElementById("admVocals").checked,
        audio_url: upData.url,
        cover_url: coverUrl,
        master_hash: hash
      })
    });
    const saveData = await saveRes.json();
    if (!saveRes.ok) throw new Error(saveData.error || "Saving to Neon failed");

    out.textContent = `Published ${saveData.track.id} (${saveData.track.title}) • ${language} • SHA-256: ${hash}`;
    e.target.reset();
    document.getElementById("admCustomLanguage").classList.add("hidden");
    await loadTracks();
  } catch (err) {
    out.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = "Upload & Publish Track";
  }
};

// Navigation & Filters
document.querySelectorAll(".nav-btn").forEach(btn => {
  btn.onclick = () => {
    if (btn.dataset.view === "admin" && !state.founderKey) {
      return openModal("Access Denied", "Founder Login required.");
    }
    switchView(btn.dataset.view);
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
document.getElementById("searchInput").addEventListener("input", renderAll);
["filterType", "filterCategory", "filterLanguage", "filterVocals", "filterMood", "filterDuration", "filterTempo"].forEach(id => {
  document.getElementById(id)?.addEventListener("change", renderAll);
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
  if (name) { state.playlists.push({ name, tracks: [] }); saveLocal(); renderAll(); }
};
document.getElementById("shareProfileBtn").onclick = () => state.tracks.length && shareTrack(state.tracks[0].id);
document.getElementById("verifyBtn").onclick = () => {
  const q = document.getElementById("verifyInput").value.trim().toUpperCase();
  const out = document.getElementById("verifyResult");
  const track = state.tracks.find(t => t.id === q);
  const lic = state.licenses.find(l => l.code === q);
  out.classList.remove("hidden");
  if (lic) out.innerHTML = `<strong>✔ Verified Commercial License</strong><br>Track: ${lic.title} (${lic.trackId})<br>Memo: <code>${lic.memo}</code><br>Tx ID: <code>${lic.txid}</code>`;
  else if (track) out.innerHTML = `<strong>✔ Verified Founder-Stamped AI Track</strong><br>${track.title} (${track.id}) • ${track.language || "Instrumental"}<br>Master Hash: <code>${track.master_hash}</code>`;
  else out.innerHTML = `<strong>No match found.</strong>`;
};

syncFounderUI();
loadTracks();
