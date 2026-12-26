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

const LOOP_MODES = ["off", "all", "one"];
const audioEl = new Audio();
audioEl.preload = "metadata";

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const sessionId = (() => {
  let id = sessionStorage.getItem("sonnix_session_id");
  if (!id) {
    id = "snx_" + Math.random().toString(36).slice(2, 12);
    sessionStorage.setItem("sonnix_session_id", id);
  }
  return id;
})();

const state = {
  isPro: localStorage.getItem("sonnix_demo_pro") === "true",
  founderKey: sessionStorage.getItem("sonnix_founder_key") || "",
  section: "all",
  chartSort: "listens",
  langOffset: 0,
  currentTrackId: localStorage.getItem("sonnix_last_track") || null,
  playing: false,
  loopMode: localStorage.getItem("sonnix_loop_mode") || "all",
  shuffle: localStorage.getItem("sonnix_shuffle") === "true",
  volume: Number(localStorage.getItem("sonnix_volume") ?? 0.9),
  muted: false,
  queueIds: loadLocal("sonnix_queue_ids", []),
  queueLabel: localStorage.getItem("sonnix_queue_label") || "All Tracks",
  listenCountedForTrack: null,
  listenTimerSec: 0,
  editingCoverTrackId: null,
  favorites: loadLocal("sonnix_favorites", []),
  playlists: loadLocal("sonnix_playlists", [{ id: "pl_my_picks", name: "My Picks", tracks: [] }]),
  licenses: loadLocal("sonnix_licenses", []),
  tracks: [],
  liveCount: 142,
  liveRegions: "India, USA, Nigeria, Philippines"
};

audioEl.volume = state.volume;

function hasProAccess() {
  return Boolean(state.isPro);
}

function setDemoPro(enabled) {
  state.isPro = Boolean(enabled);
  localStorage.setItem("sonnix_demo_pro", state.isPro ? "true" : "false");
  renderAll();
  syncPlayerUI();
}

function saveLocal() {
  localStorage.setItem("sonnix_favorites", JSON.stringify(state.favorites));
  localStorage.setItem("sonnix_playlists", JSON.stringify(state.playlists));
  localStorage.setItem("sonnix_licenses", JSON.stringify(state.licenses));
  localStorage.setItem("sonnix_queue_ids", JSON.stringify(state.queueIds));
  localStorage.setItem("sonnix_queue_label", state.queueLabel);
  localStorage.setItem("sonnix_loop_mode", state.loopMode);
  localStorage.setItem("sonnix_shuffle", state.shuffle ? "true" : "false");
  localStorage.setItem("sonnix_volume", String(state.volume));
  if (state.currentTrackId) localStorage.setItem("sonnix_last_track", state.currentTrackId);
}

function normalizePlaylists() {
  if (!Array.isArray(state.playlists) || !state.playlists.length) {
    state.playlists = [{ id: "pl_my_picks", name: "My Picks", tracks: [] }];
  }
  state.playlists = state.playlists.map((pl, i) => ({
    id: pl.id || `pl_${i}_${Date.now()}`,
    name: String(pl.name || `Playlist ${i + 1}`),
    tracks: Array.isArray(pl.tracks) ? [...new Set(pl.tracks)] : []
  }));
}
normalizePlaylists();

const fmtDur = s => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, "0")}`;
const shortId = () => "L" + Math.random().toString(36).slice(2, 9).toUpperCase();
const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function showToast(msg) {
  const wrap = document.getElementById("snxToastWrap");
  if (!wrap) return;
  const el = document.createElement("div");
  el.className = "snx-toast";
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
}

function openModal(title, html, wide = false) {
  const card = document.querySelector("#modalOverlay .modal-card");
  if (card) card.classList.toggle("wide", wide);
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  const overlay = document.getElementById("modalOverlay");
  overlay.classList.remove("hidden");
  overlay.classList.add("snx-modal-backdrop");
}
function closeModal() {
  const overlay = document.getElementById("modalOverlay");
  overlay.classList.add("hidden");
}
document.getElementById("modalClose").onclick = closeModal;
document.getElementById("modalOverlay").addEventListener("click", e => {
  if (e.target.id === "modalOverlay") closeModal();
});

function snxConfirm({ title = "Confirm", message = "", okText = "Confirm", inputPlaceholder = "", defaultValue = "" }) {
  return new Promise(resolve => {
    const backdrop = document.getElementById("snxActionBackdrop");
    const titleEl = document.getElementById("snxActionTitle");
    const bodyEl = document.getElementById("snxActionBody");
    const okBtn = document.getElementById("snxActionOk");
    const cancelBtn = document.getElementById("snxActionCancel");
    const closeBtn = document.getElementById("snxActionClose");

    titleEl.textContent = title;
    bodyEl.innerHTML = `
      ${message ? `<p class="muted" style="margin-bottom:10px">${message}</p>` : ""}
      ${inputPlaceholder ? `<input id="snxActionInput" class="snx-input" placeholder="${escHtml(inputPlaceholder)}" value="${escHtml(defaultValue)}" />` : ""}
    `;
    okBtn.textContent = okText;
    backdrop.classList.remove("hidden");

    const inputEl = document.getElementById("snxActionInput");
    if (inputEl) setTimeout(() => inputEl.focus(), 30);

    const finish = val => {
      backdrop.classList.add("hidden");
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      closeBtn.onclick = null;
      resolve(val);
    };

    okBtn.onclick = () => finish(inputPlaceholder ? (inputEl?.value.trim() || null) : true);
    cancelBtn.onclick = () => finish(inputPlaceholder ? null : false);
    closeBtn.onclick = () => finish(inputPlaceholder ? null : false);
  });
}

function switchView(viewName) {
  document.querySelectorAll(".nav-btn, .view").forEach(el => el.classList.remove("active"));
  const navBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
  const viewEl = document.getElementById("view-" + viewName);
  if (navBtn) navBtn.classList.add("active");
  if (viewEl) viewEl.classList.add("active");
  closeDrawer();
}

// Atomic engagement sync to Neon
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
  const key = await snxConfirm({
    title: "Founder Login",
    message: "Enter your Founder Admin Key to unlock database controls.",
    okText: "Unlock",
    inputPlaceholder: "Founder Admin Key"
  });
  if (!key) return;
  const res = await fetch("/api/tracks?verify=1", { headers: { "x-founder-key": key } });
  if (!res.ok) return openModal("Access Denied", "Incorrect Founder Admin key.");
  state.founderKey = key;
  sessionStorage.setItem("sonnix_founder_key", key);
  syncFounderUI();
  switchView("admin");
  showToast("Founder Mode unlocked");
};

document.getElementById("founderLogoutBtn").onclick = () => {
  state.founderKey = "";
  sessionStorage.removeItem("sonnix_founder_key");
  syncFounderUI();
  switchView("home");
  showToast("Founder Mode locked");
};

// ===== Queue & Spotify-Style Player =====
function setQueue(trackIds, label = "Queue", startTrackId = null) {
  const validIds = trackIds.filter(id => state.tracks.some(t => t.id === id));
  state.queueIds = validIds.length ? validIds : state.tracks.map(t => t.id);
  state.queueLabel = label;
  saveLocal();
  if (startTrackId) playTrack(startTrackId, state.queueIds, label);
  renderQueueDrawer();
}

function getCurrentTrack() {
  return state.tracks.find(t => t.id === state.currentTrackId) || null;
}

function updateMediaSession(t) {
  if (!("mediaSession" in navigator) || !t) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: `${t.id} • ${t.language || "Instrumental"}`,
    album: `Sonnix • ${t.category || "AI Music"}`,
    artwork: t.cover_url ? [{ src: t.cover_url, sizes: "512x512", type: "image/jpeg" }] : []
  });
  navigator.mediaSession.setActionHandler("play", () => playTrack(t.id));
  navigator.mediaSession.setActionHandler("pause", () => pausePlayback());
  navigator.mediaSession.setActionHandler("previoustrack", () => prevTrack());
  navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack(true));
}

function pausePlayback() {
  audioEl.pause();
  state.playing = false;
  syncPlayerUI();
  renderQueueDrawer();
}

function playTrack(id, queueIds = null, queueLabel = null) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !t.audio_url) return showToast("Audio file missing for this track");

  if (Array.isArray(queueIds) && queueIds.length) {
    state.queueIds = [...new Set(queueIds)];
  } else if (!state.queueIds.includes(id)) {
    state.queueIds = state.tracks.map(x => x.id);
  }
  if (queueLabel) state.queueLabel = queueLabel;

  const changedTrack = state.currentTrackId !== id;
  if (changedTrack) {
    audioEl.src = t.audio_url;
    state.currentTrackId = id;
    state.listenCountedForTrack = null;
    state.listenTimerSec = 0;
    saveLocal();
  }

  audioEl.play().then(() => {
    state.playing = true;
    updateMediaSession(t);
    sendHeartbeat();
    syncPlayerUI();
    renderQueueDrawer();
    renderAll();
  }).catch(err => openModal("Audio Playback Error", `<p>${escHtml(err.message)}</p>`));
}

function nextTrack(autoAdvance = false) {
  if (!state.tracks.length) return;
  const queue = state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id);
  if (state.loopMode === "one" && autoAdvance && state.currentTrackId) {
    audioEl.currentTime = 0;
    audioEl.play().catch(() => {});
    return;
  }
  if (state.shuffle && queue.length > 1) {
    const candidates = queue.filter(id => id !== state.currentTrackId);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    return playTrack(pick);
  }
  const idx = queue.indexOf(state.currentTrackId);
  const nextIdx = idx + 1;
  if (nextIdx < queue.length) {
    playTrack(queue[nextIdx]);
  } else if (state.loopMode === "all") {
    playTrack(queue[0]);
  } else {
    pausePlayback();
  }
}

function prevTrack() {
  if (audioEl.currentTime > 4) {
    audioEl.currentTime = 0;
    return;
  }
  const queue = state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id);
  const idx = queue.indexOf(state.currentTrackId);
  const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
  if (queue[prevIdx]) playTrack(queue[prevIdx]);
}

function cycleLoopMode() {
  const i = LOOP_MODES.indexOf(state.loopMode);
  state.loopMode = LOOP_MODES[(i + 1) % LOOP_MODES.length];
  saveLocal();
  syncPlayerUI();
  showToast(`Loop: ${state.loopMode.toUpperCase()}`);
}

function toggleShuffle() {
  state.shuffle = !state.shuffle;
  saveLocal();
  syncPlayerUI();
  showToast(state.shuffle ? "Shuffle ON" : "Shuffle OFF");
}

function setVolume(val) {
  state.volume = Math.max(0, Math.min(1, Number(val)));
  state.muted = state.volume === 0;
  audioEl.volume = state.volume;
  audioEl.muted = state.muted;
  saveLocal();
  syncPlayerUI();
}

function toggleMute() {
  state.muted = !state.muted;
  audioEl.muted = state.muted;
  syncPlayerUI();
}

function openFullPlayer() {
  if (!getCurrentTrack() && state.tracks.length) {
    state.currentTrackId = state.tracks[0].id;
    audioEl.src = state.tracks[0].audio_url || "";
  }
  document.getElementById("snxFullPlayer")?.classList.remove("hidden");
  syncPlayerUI();
  renderQueueDrawer();
}

function closeFullPlayer() {
  document.getElementById("snxFullPlayer")?.classList.add("hidden");
}

function renderQueueDrawer() {
  const listEl = document.getElementById("fpQueueList");
  const countEl = document.getElementById("fpQueueCount");
  if (!listEl) return;
  const queue = (state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id))
    .map(id => state.tracks.find(t => t.id === id))
    .filter(Boolean);

  if (countEl) countEl.textContent = `${queue.length} tracks`;
  listEl.innerHTML = queue.map((t, i) => `
    <div class="snx-song-row ${t.id === state.currentTrackId ? "playing" : ""}">
      <div style="min-width:0;flex:1;cursor:pointer" onclick="playTrack('${t.id}')">
        <div><strong>${i + 1}. ${escHtml(t.title)}</strong></div>
        <div class="muted" style="font-size:0.78rem">${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")} • ${fmtDur(t.duration_sec)}</div>
      </div>
      <button class="btn-outline-sm" onclick="openPlaylistPicker('${t.id}')">+ List</button>
    </div>
  `).join("") || `<p class="muted">Queue is empty.</p>`;
}

function syncPlayerUI() {
  const t = getCurrentTrack();
  const pro = hasProAccess();
  const title = t ? t.title : "Select a track";
  const meta = t
    ? `${t.id} • ${t.language || "Instrumental"} • ${pro ? "Full Track" : "30s Preview"}`
    : "Ready to play";

  const mpTitle = document.getElementById("mpTitle");
  const mpMeta = document.getElementById("mpMeta");
  const mpPlay = document.getElementById("mpPlayBtn");
  const mpCover = document.querySelector(".mini-player .mp-cover");
  if (mpTitle) mpTitle.textContent = title;
  if (mpMeta) mpMeta.textContent = meta;
  if (mpPlay) mpPlay.textContent = state.playing ? "⏸" : "▶";
  if (mpCover) {
    mpCover.innerHTML = t?.cover_url
      ? `<img src="${escHtml(t.cover_url)}" alt="${escHtml(t.title)}" style="width:100%;height:100%;object-fit:cover;border-radius:10px" />`
      : "♪";
  }

  const fp = document.getElementById("snxFullPlayer");
  if (fp) {
    document.getElementById("fpTitle").textContent = title;
    document.getElementById("fpMeta").textContent = meta;
    document.getElementById("fpContextLabel").textContent = state.queueLabel || "Queue";
    document.getElementById("fpPlayBtn").textContent = state.playing ? "⏸" : "▶";
    document.getElementById("fpShuffleBtn").classList.toggle("active", state.shuffle);
    const loopBtn = document.getElementById("fpLoopBtn");
    loopBtn.classList.toggle("active", state.loopMode !== "off");
    loopBtn.textContent = state.loopMode === "one" ? "🔂" : "🔁";
    document.getElementById("fpMuteBtn").textContent = state.muted || state.volume === 0 ? "🔇" : "🔊";
    document.getElementById("fpVolume").value = String(state.muted ? 0 : state.volume);
    const fpArt = document.getElementById("fpArt");
    if (t?.cover_url) {
      fpArt.src = t.cover_url;
      fpArt.style.opacity = "1";
    } else {
      fpArt.removeAttribute("src");
      fpArt.style.opacity = "0.25";
    }
  }
}

let lastTimeUpdateTick = 0;
audioEl.addEventListener("timeupdate", () => {
  const t = getCurrentTrack();
  if (!t || !audioEl.duration) return;
  const pro = hasProAccess();
  const maxSec = pro ? audioEl.duration : Math.min(30, audioEl.duration);
  const pct = Math.min(100, (audioEl.currentTime / maxSec) * 100);
  document.getElementById("mpBar").style.width = `${pct}%`;

  const fpSeek = document.getElementById("fpSeek");
  if (fpSeek && !fpSeek.matches(":active")) {
    fpSeek.value = String((audioEl.currentTime / audioEl.duration) * 100);
  }
  document.getElementById("fpCurrentTime").textContent = fmtDur(audioEl.currentTime);
  document.getElementById("fpTotalTime").textContent = fmtDur(maxSec);

  const now = Date.now();
  if (state.playing && now - lastTimeUpdateTick >= 1000) {
    lastTimeUpdateTick = now;
    state.listenTimerSec += 1;
    if (state.listenTimerSec >= 10 && state.listenCountedForTrack !== t.id) {
      state.listenCountedForTrack = t.id;
      t.listens = (t.listens || 0) + 1;
      persistEngage(t.id, "listen");
    }
  }

  if (!pro && audioEl.currentTime >= 30) {
    pausePlayback();
    showToast("30s preview ended — activate Pro or open in Pi Browser");
  }
});

audioEl.addEventListener("ended", () => nextTrack(true));

document.getElementById("fpCloseBtn")?.addEventListener("click", closeFullPlayer);
document.getElementById("fpPlayBtn")?.addEventListener("click", () => {
  if (state.playing) pausePlayback();
  else if (state.currentTrackId) playTrack(state.currentTrackId);
  else if (state.tracks.length) playTrack(state.tracks[0].id);
});
document.getElementById("fpNextBtn")?.addEventListener("click", () => nextTrack(false));
document.getElementById("fpPrevBtn")?.addEventListener("click", prevTrack);
document.getElementById("fpLoopBtn")?.addEventListener("click", cycleLoopMode);
document.getElementById("fpShuffleBtn")?.addEventListener("click", toggleShuffle);
document.getElementById("fpMuteBtn")?.addEventListener("click", toggleMute);
document.getElementById("fpVolume")?.addEventListener("input", e => setVolume(e.target.value));
document.getElementById("fpSeek")?.addEventListener("input", e => {
  if (!audioEl.duration) return;
  const targetSec = (Number(e.target.value) / 100) * audioEl.duration;
  audioEl.currentTime = hasProAccess() ? targetSec : Math.min(30, targetSec);
});
document.getElementById("fpAddPlaylistBtn")?.addEventListener("click", () => {
  const id = state.currentTrackId || state.tracks[0]?.id;
  if (id) openPlaylistPicker(id);
});

// Click miniplayer (outside buttons) to open fullscreen Spotify-style player
document.querySelector(".mini-player")?.addEventListener("click", e => {
  if (e.target.closest("button")) return;
  openFullPlayer();
});

// ===== Real-Time Live Listening & Analytics =====
async function sendHeartbeat() {
  try {
    const res = await fetch("/api/analytics/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        track_id: state.playing ? state.currentTrackId : null,
        is_playing: state.playing
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.live_count === "number") state.liveCount = data.live_count;
      if (data.regions) state.liveRegions = data.regions;
      syncLiveTopbar();
    }
  } catch {
    // Fallback if heartbeat endpoint is not yet deployed
  }
}

async function refreshRealtimeAnalytics() {
  try {
    const res = await fetch("/api/analytics/summary");
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.live_count === "number") state.liveCount = data.live_count;
    if (data.regions) state.liveRegions = data.regions;
    if (Array.isArray(data.tracks)) {
      data.tracks.forEach(remote => {
        const local = state.tracks.find(t => t.id === remote.id);
        if (local) {
          local.listens = remote.listens ?? local.listens;
          local.likes = remote.likes ?? local.likes;
          local.favorites = remote.favorites ?? local.favorites;
          local.saves = remote.saves ?? local.saves;
          local.downloads = remote.downloads ?? local.downloads;
        }
      });
      renderAll();
    }
    syncLiveTopbar();
  } catch {
    // Keep current metrics
  }
}

function syncLiveTopbar() {
  const lc = document.getElementById("liveCount");
  const lr = document.getElementById("liveRegions");
  if (lc) lc.textContent = String(state.liveCount);
  if (lr) lr.textContent = state.liveRegions;
}

setInterval(() => { if (state.playing) sendHeartbeat(); }, 20000);
setInterval(refreshRealtimeAnalytics, 12000);

// ===== Playlists, Picker Card & Global Song Search =====
function addTrackToPlaylistId(trackId, playlistId) {
  const t = state.tracks.find(x => x.id === trackId);
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!t || !pl) return false;
  if (!pl.tracks.includes(trackId)) {
    pl.tracks.push(trackId);
    t.saves = (t.saves || 0) + 1;
    persistEngage(trackId, "save");
    saveLocal();
    showToast(`Added "${t.title}" to ${pl.name}`);
    renderAll();
    return true;
  }
  showToast(`Already in ${pl.name}`);
  return false;
}

function removeTrackFromPlaylistId(trackId, playlistId) {
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl) return;
  pl.tracks = pl.tracks.filter(id => id !== trackId);
  saveLocal();
  renderAll();
}

function openPlaylistPicker(trackId) {
  const t = state.tracks.find(x => x.id === trackId);
  if (!t) return;
  normalizePlaylists();

  const renderRows = () => {
    const listEl = document.getElementById("snxPickerList");
    if (!listEl) return;
    listEl.innerHTML = state.playlists.map(pl => {
      const exists = pl.tracks.includes(trackId);
      return `
        <div class="snx-pl-row">
          <div>
            <strong>${escHtml(pl.name)}</strong>
            <div class="muted" style="font-size:0.78rem">${pl.tracks.length} tracks</div>
          </div>
          <button class="${exists ? "btn-outline-sm" : "btn-primary btn-sm"}" onclick="toggleTrackInPicker('${escHtml(trackId)}','${escHtml(pl.id)}')">
            ${exists ? "✓ Added" : "+ Add"}
          </button>
        </div>
      `;
    }).join("");
  };

  window.toggleTrackInPicker = (tId, plId) => {
    const pl = state.playlists.find(p => p.id === plId);
    if (!pl) return;
    if (pl.tracks.includes(tId)) {
      removeTrackFromPlaylistId(tId, plId);
      showToast(`Removed from ${pl.name}`);
    } else {
      addTrackToPlaylistId(tId, plId);
    }
    renderRows();
  };

  window.createPlaylistInlineFromPicker = tId => {
    const input = document.getElementById("snxInlinePlName");
    const name = input?.value.trim();
    if (!name) return showToast("Enter a playlist name");
    const newPl = { id: "pl_" + Date.now(), name, tracks: [tId] };
    state.playlists.push(newPl);
    const tr = state.tracks.find(x => x.id === tId);
    if (tr) {
      tr.saves = (tr.saves || 0) + 1;
      persistEngage(tId, "save");
    }
    saveLocal();
    renderAll();
    showToast(`Created "${name}" & added track`);
    renderRows();
  };

  openModal(`Save "${t.title}" to Playlist`, `
    <div id="snxPickerList" class="snx-pl-list"></div>
    <div class="snx-pl-create-inline">
      <input id="snxInlinePlName" class="snx-input" style="margin-bottom:0" placeholder="New playlist name..." />
      <button class="btn-primary btn-sm" onclick="createPlaylistInlineFromPicker('${escHtml(trackId)}')">+ Create</button>
    </div>
  `);
  renderRows();
}

function openPlaylistManager(playlistId = null) {
  normalizePlaylists();
  let activePl = playlistId
    ? state.playlists.find(p => p.id === playlistId)
    : null;

  const renderManager = () => {
    const body = document.getElementById("modalBody");
    if (!body) return;
    const q = (document.getElementById("snxPlSearchInput")?.value || "").toLowerCase();
    const matches = state.tracks.filter(t =>
      `${t.title} ${t.id} ${t.language || ""} ${t.category || ""} ${t.mood || ""}`.toLowerCase().includes(q)
    );

    body.innerHTML = `
      <input id="snxPlNameInput" class="snx-input" placeholder="Playlist name (e.g. Tamil Mass, Kids Bedtime)" value="${escHtml(activePl?.name || "")}" />
      <div class="muted" style="font-size:0.82rem;margin-bottom:6px">
        Selected songs (${activePl ? activePl.tracks.length : 0}) — search across All, Languages, Categories & Explore:
      </div>
      <input id="snxPlSearchInput" class="snx-input" placeholder="Search all songs by title, SNX ID, language, category..." value="${escHtml(q)}" />
      <div id="snxPlSearchResults" class="snx-search-results">
        ${matches.map(t => {
          const inPl = activePl ? activePl.tracks.includes(t.id) : false;
          return `
            <div class="snx-song-row">
              <div style="min-width:0;flex:1">
                <strong>${escHtml(t.title)}</strong>
                <div class="muted" style="font-size:0.76rem">${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")} • ${escHtml(t.category || "")}</div>
              </div>
              <button class="${inPl ? "btn-outline-sm" : "btn-primary btn-sm"}" onclick="toggleManagerTrack('${escHtml(t.id)}')">
                ${inPl ? "Remove" : "+ Add"}
              </button>
            </div>
          `;
        }).join("") || `<p class="muted">No matching songs.</p>`}
      </div>
      <div class="snx-modal-actions">
        <button class="btn-primary" onclick="savePlaylistFromManager()">Save Playlist</button>
      </div>
    `;

    document.getElementById("snxPlSearchInput").oninput = e => {
      const curName = document.getElementById("snxPlNameInput")?.value ?? (activePl?.name || "");
      if (activePl) activePl.name = curName;
      const val = e.target.value;
      renderManager();
      const reInput = document.getElementById("snxPlSearchInput");
      if (reInput) { reInput.focus(); reInput.setSelectionRange(val.length, val.length); }
    };
  };

  if (!activePl) {
    activePl = { id: "pl_" + Date.now(), name: "", tracks: [] };
  }

  window.toggleManagerTrack = trackId => {
    const nameInput = document.getElementById("snxPlNameInput")?.value.trim();
    if (nameInput) activePl.name = nameInput;
    if (activePl.tracks.includes(trackId)) {
      activePl.tracks = activePl.tracks.filter(id => id !== trackId);
    } else {
      activePl.tracks.push(trackId);
    }
    renderManager();
  };

  window.savePlaylistFromManager = () => {
    const name = (document.getElementById("snxPlNameInput")?.value || "").trim() || "Untitled Playlist";
    activePl.name = name;
    const idx = state.playlists.findIndex(p => p.id === activePl.id);
    if (idx === -1) state.playlists.push(activePl);
    else state.playlists[idx] = activePl;
    saveLocal();
    renderAll();
    closeModal();
    showToast(`Saved playlist "${name}"`);
  };

  openModal(playlistId ? "Edit Playlist" : "Create Playlist", "", true);
  renderManager();
}

function playPlaylist(playlistId) {
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl || !pl.tracks.length) return showToast("Playlist is empty");
  setQueue(pl.tracks, `Playlist: ${pl.name}`, pl.tracks[0]);
}

function toggleFavorite(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
    t.favorites = Math.max(0, (t.favorites || 0) - 1);
    persistEngage(id, "favorite_dec");
    showToast("Removed from Favorites");
  } else {
    state.favorites.push(id);
    t.favorites = (t.favorites || 0) + 1;
    persistEngage(id, "favorite_inc");
    showToast("Saved to Favorites");
  }
  saveLocal();
  renderAll();
}

function likeTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  t.likes = (t.likes || 0) + 1;
  persistEngage(id, "like");
  showToast(`Liked "${t.title}"`);
  renderAll();
}

function shareTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const url = `${window.location.origin}/?track=${t.id}`;
  const msg = `Listen to "${t.title}" on Sonnix — AI Music & Commercial Beats on Pi Network!\n\nPlay preview or get a commercial license: ${url}\n\nNew to Pi Network? Create your free Pi Web3 account with my referral code ${REFERRAL_CODE}:\n${REFERRAL_LINK}`;
  openModal("Share Track + Referral", `
    <div class="code-box">${escHtml(msg).replace(/\n/g, "<br>")}</div>
    <button class="btn-primary" id="copyShareBtn">Copy Share Message</button>
  `);
  document.getElementById("copyShareBtn").onclick = () => {
    navigator.clipboard?.writeText(msg);
    showToast("Copied share message");
  };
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
  openModal("Commercial License Issued (Demo)", `
    <p><strong>${escHtml(t.title)}</strong> (${escHtml(t.id)})</p>
    <div class="code-box">License Code: ${code}<br>Pi Wallet Memo: ${memo}<br>Amount: ${t.download_price_pi} Pi<br>Tx ID: ${txid}</div>
  `);
  renderAll();
}

async function deleteTrack(id) {
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  const ok = await snxConfirm({
    title: "Delete Track",
    message: `Delete <strong>${escHtml(id)}</strong> permanently from Neon and Blob storage?`,
    okText: "Delete"
  });
  if (!ok) return;
  const res = await fetch(`/api/tracks?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "x-founder-key": state.founderKey }
  });
  const data = await res.json();
  if (!res.ok) return openModal("Delete Failed", escHtml(data.error || "Could not delete track."));
  state.tracks = state.tracks.filter(t => t.id !== id);
  if (state.currentTrackId === id) { pausePlayback(); state.currentTrackId = null; }
  showToast(`Deleted ${id}`);
  renderAll();
}

// ===== Founder Admin Edit Track Modal (Keeps SNX-### ID Intact) =====
function openEditTrackModal(id) {
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;

  openModal(`Edit Track — ${t.id}`, `
    <form id="editTrackForm" class="admin-form" style="max-width:100%">
      <input type="text" id="edTitle" value="${escHtml(t.title)}" placeholder="Track Title" required />
      <select id="edType">
        <option value="song" ${t.track_type === "song" ? "selected" : ""}>Song</option>
        <option value="beat_sample" ${t.track_type === "beat_sample" ? "selected" : ""}>Beat Sample</option>
        <option value="bgm" ${t.track_type === "bgm" ? "selected" : ""}>BGM / Score</option>
      </select>
      <select id="edSection">
        <option value="listen" ${t.primary_section === "listen" ? "selected" : ""}>Listen (Everyday)</option>
        <option value="work" ${t.primary_section === "work" ? "selected" : ""}>For Work & Industries</option>
      </select>
      <input type="text" id="edCategory" value="${escHtml(t.category || "")}" placeholder="Category" required />
      <input type="text" id="edLanguage" value="${escHtml(t.language || "Instrumental")}" placeholder="Language" required />
      <select id="edMood">
        ${["Calm", "Energetic", "Inspiring", "Dark"].map(m => `<option value="${m}" ${t.mood === m ? "selected" : ""}>${m}</option>`).join("")}
      </select>
      <input type="number" id="edBpm" value="${Number(t.bpm || 110)}" placeholder="BPM" required />
      <input type="number" id="edDuration" value="${Number(t.duration_sec || 0)}" placeholder="Duration (sec)" min="1" />
      <input type="number" id="edPrice" value="${Number(t.download_price_pi || 0.1)}" step="0.05" min="0.1" required />
      <label class="checkbox-row"><input type="checkbox" id="edVocals" ${t.has_vocals ? "checked" : ""} /> Contains Vocals</label>
      <label class="muted">Replace Cover Art (optional):</label>
      <input type="file" id="edCoverFile" accept="image/*" />
      <label class="muted">Replace Audio File (optional, MP3/WAV):</label>
      <input type="file" id="edAudioFile" accept="audio/*" />
      <div class="snx-modal-actions">
        <button type="submit" id="edSaveBtn" class="btn-primary">Save Changes (${escHtml(t.id)})</button>
      </div>
      <div id="edStatus" class="muted"></div>
    </form>
  `, true);

  document.getElementById("editTrackForm").onsubmit = async e => {
    e.preventDefault();
    const saveBtn = document.getElementById("edSaveBtn");
    const statusEl = document.getElementById("edStatus");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    try {
      let coverUrl = t.cover_url || null;
      let audioUrl = t.audio_url || null;
      let masterHash = t.master_hash || null;

      const coverFile = document.getElementById("edCoverFile").files[0];
      if (coverFile) {
        statusEl.textContent = "Uploading new cover...";
        const up = await fetch(`/api/upload?filename=${encodeURIComponent("cover-" + id + "-" + coverFile.name)}`, {
          method: "POST",
          headers: { "x-founder-key": state.founderKey },
          body: coverFile
        });
        const upData = await up.json();
        if (!up.ok) throw new Error(upData.error || "Cover upload failed");
        coverUrl = upData.url;
      }

      const audioFile = document.getElementById("edAudioFile").files[0];
      if (audioFile) {
        statusEl.textContent = "Hashing & uploading new audio...";
        masterHash = await sha256File(audioFile);
        const up = await fetch(`/api/upload?filename=${encodeURIComponent(audioFile.name)}`, {
          method: "POST",
          headers: { "x-founder-key": state.founderKey },
          body: audioFile
        });
        const upData = await up.json();
        if (!up.ok) throw new Error(upData.error || "Audio upload failed");
        audioUrl = upData.url;
      }

      const payload = {
        id: t.id,
        title: document.getElementById("edTitle").value.trim(),
        track_type: document.getElementById("edType").value,
        primary_section: document.getElementById("edSection").value,
        category: document.getElementById("edCategory").value.trim(),
        language: document.getElementById("edLanguage").value.trim() || "Instrumental",
        mood: document.getElementById("edMood").value,
        bpm: Number(document.getElementById("edBpm").value),
        duration_sec: Number(document.getElementById("edDuration").value) || t.duration_sec || 0,
        download_price_pi: Math.max(0.1, Number(document.getElementById("edPrice").value)),
        has_vocals: document.getElementById("edVocals").checked,
        cover_url: coverUrl,
        audio_url: audioUrl,
        master_hash: masterHash
      };

      const res = await fetch("/api/tracks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");

      await loadTracks();
      if (state.currentTrackId === t.id && audioUrl) {
        audioEl.src = audioUrl;
      }
      closeModal();
      showToast(`Updated ${t.id}`);
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
      saveBtn.disabled = false;
      saveBtn.textContent = `Save Changes (${t.id})`;
    }
  };
}

// Hidden file input for quick cover swap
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
    showToast(`Cover updated for ${id}`);
  } catch (err) {
    if (out) out.textContent = `Cover Error: ${err.message}`;
  } finally {
    state.editingCoverTrackId = null;
  }
});

// ===== Browse & Rendering =====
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

function getFilteredExploreTracks() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const fType = document.getElementById("filterType")?.value || "all";
  const fCat = document.getElementById("filterCategory")?.value || "all";
  const fl = document.getElementById("filterLanguage").value;
  const fv = document.getElementById("filterVocals").value;
  const fm = document.getElementById("filterMood").value;
  const fd = document.getElementById("filterDuration").value;
  const ft = document.getElementById("filterTempo").value;
  return state.tracks.filter(t => {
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
}

function trackCardHTML(t, idx, queueIds = null, queueLabel = "Catalog") {
  const fav = state.favorites.includes(t.id);
  const grad = GRADS[idx % GRADS.length];
  const typeLabel = t.track_type === "beat_sample" ? "Beat" : (t.track_type === "bgm" ? "BGM" : "Song");
  const qAttr = queueIds ? encodeURIComponent(JSON.stringify(queueIds)) : "";
  const coverHTML = t.cover_url
    ? `<div style="position:relative">
         <img src="${escHtml(t.cover_url)}" class="cover-img" alt="${escHtml(t.title)}" />
         <div style="position:absolute;bottom:8px;left:8px;right:8px;display:flex;justify-content:space-between;font-size:0.72rem;font-weight:700">
           <span class="stamp-pill">${escHtml(t.id)} • ${typeLabel}</span>
           <span class="stamp-pill">${fmtDur(t.duration_sec)}</span>
         </div>
       </div>`
    : `<div class="track-cover" style="background:${grad}">
         <span class="stamp-pill">${escHtml(t.id)} • ${typeLabel}</span>
         <span>${fmtDur(t.duration_sec)}</span>
       </div>`;

  return `
    <div class="glass-card track-card ${t.id === state.currentTrackId ? "playing" : ""}">
      ${coverHTML}
      <div class="track-title">${escHtml(t.title)}</div>
      <div class="track-meta">${escHtml(t.category)} • ${escHtml(t.language || "Instrumental")} • ${escHtml(t.mood)} • ${t.bpm} BPM</div>
      <div class="track-metrics">
        <span>▶ ${t.listens || 0}</span>
        <span>👍 ${t.likes || 0}</span>
        <span>♥ ${t.favorites || 0}</span>
        <span>＋ ${t.saves || 0}</span>
        <span>⬇ ${t.downloads || 0}</span>
      </div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playFromContext('${escHtml(t.id)}','${qAttr}','${escHtml(queueLabel)}')">Play</button>
        <button class="btn-outline-sm" onclick="likeTrack('${escHtml(t.id)}')">Like</button>
        <button class="btn-outline-sm" onclick="toggleFavorite('${escHtml(t.id)}')">${fav ? "♥ Saved" : "♡ Fav"}</button>
        <button class="btn-outline-sm" onclick="openPlaylistPicker('${escHtml(t.id)}')">+ List</button>
        <button class="btn-outline-sm" onclick="shareTrack('${escHtml(t.id)}')">Share</button>
        <button class="btn-outline-sm" onclick="licenseTrack('${escHtml(t.id)}')">${Number(t.download_price_pi)} Pi</button>
      </div>
    </div>`;
}

window.playFromContext = (id, encodedQueue, label) => {
  let queue = null;
  try { queue = encodedQueue ? JSON.parse(decodeURIComponent(encodedQueue)) : null; } catch {}
  playTrack(id, queue, label);
};

async function loadTracks() {
  try {
    const res = await fetch("/api/tracks");
    const data = await res.json();
    state.tracks = data.tracks || [];
    if (!state.queueIds.length && state.tracks.length) {
      state.queueIds = state.tracks.map(t => t.id);
    }
    if (state.currentTrackId) {
      const cur = getCurrentTrack();
      if (cur?.audio_url && !audioEl.src) audioEl.src = cur.audio_url;
    }
  } catch (err) {
    console.error("Failed to load tracks:", err);
  }
  renderAll();
  syncPlayerUI();
  renderQueueDrawer();
}

function renderAll() {
  renderCategoryCarousel();
  syncLiveTopbar();

  const homeLabel = state.section === "all" ? "Home • All Tracks" : `Home • ${state.section}`;
  const homeFiltered = state.section === "all" ? state.tracks : state.tracks.filter(t => t.primary_section === state.section);
  const homeIds = homeFiltered.map(t => t.id);
  document.getElementById("homeTracks").innerHTML = homeFiltered.length
    ? homeFiltered.map((t, i) => trackCardHTML(t, i, homeIds, homeLabel)).join("")
    : `<p class="muted">No tracks uploaded yet.</p>`;

  const explored = getFilteredExploreTracks();
  const exploreIds = explored.map(t => t.id);
  const flVal = document.getElementById("filterLanguage").value;
  const exploreLabel = flVal !== "all" ? `Explore • ${flVal}` : "Explore Catalog";
  document.getElementById("exploreTracks").innerHTML = explored.map((t, i) => trackCardHTML(t, i, exploreIds, exploreLabel)).join("") || `<p class="muted">No tracks match those filters.</p>`;

  const ranked = [...state.tracks].sort((a, b) => (b[state.chartSort] || 0) - (a[state.chartSort] || 0));
  const rankedIds = ranked.map(t => t.id);
  document.getElementById("leaderboardList").innerHTML = ranked.map((t, i) => `
    <div class="glass-card lb-row">
      <div><strong>#${i + 1} ${escHtml(t.title)}</strong> <span class="muted">• ${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")}</span></div>
      <div class="track-metrics">
        <span>${state.chartSort}: <strong>${t[state.chartSort] || 0}</strong></span>
        <button class="btn-primary btn-sm" onclick="playFromContext('${escHtml(t.id)}','${encodeURIComponent(JSON.stringify(rankedIds))}','Charts • ${state.chartSort}')">Play</button>
      </div>
    </div>`).join("") || `<p class="muted">No tracks yet.</p>`;

  document.getElementById("adminTracksList").innerHTML = state.tracks.map(t => `
    <div class="glass-card lb-row">
      <div><strong>${escHtml(t.id)} — ${escHtml(t.title)}</strong> <span class="muted">• ${escHtml(t.language || "Instrumental")} • ${t.cover_url ? "Cover ✓" : "No cover"} • ${fmtDur(t.duration_sec)} • ${t.download_price_pi} Pi</span></div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playTrack('${escHtml(t.id)}')">Play</button>
        <button class="btn-outline-sm" onclick="openEditTrackModal('${escHtml(t.id)}')">Edit</button>
        <button class="btn-outline-sm" onclick="editTrackCover('${escHtml(t.id)}')">${t.cover_url ? "Change Cover" : "+ Cover"}</button>
        <button class="btn-outline-sm" style="border-color:#ef4444;color:#f87171" onclick="deleteTrack('${escHtml(t.id)}')">Delete</button>
      </div>
    </div>`).join("") || `<p class="muted">No tracks in Neon yet.</p>`;

  const favTracks = state.tracks.filter(t => state.favorites.includes(t.id));
  const favIds = favTracks.map(t => t.id);
  document.getElementById("favoritesList").innerHTML = favTracks.map((t, i) => trackCardHTML(t, i, favIds, "Favorites")).join("") || `<p class="muted">No favorites yet.</p>`;

  document.getElementById("playlistsContainer").innerHTML = state.playlists.map(pl => `
    <div class="glass-card">
      <strong>${escHtml(pl.name)}</strong>
      <p class="muted">${pl.tracks.length} tracks</p>
      <div class="track-actions mt-1">
        <button class="btn-primary btn-sm" onclick="playPlaylist('${escHtml(pl.id)}')">Play All</button>
        <button class="btn-outline-sm" onclick="openPlaylistManager('${escHtml(pl.id)}')">Edit / Add Songs</button>
      </div>
    </div>`).join("");

  document.getElementById("licensesList").innerHTML = state.licenses.map(l => `<div class="glass-card"><strong>${escHtml(l.title)}</strong> — <code>${l.code}</code> • Memo: <code>${l.memo}</code> • ${l.pricePi} Pi</div>`).join("") || `<p class="muted">No commercial licenses purchased yet.</p>`;
  document.getElementById("profileStats").innerHTML = `<span>${state.favorites.length} Favorites</span><span>${state.playlists.length} Playlists</span><span>${state.licenses.length} Licenses</span>`;
  document.getElementById("userStatus").textContent = hasProAccess() ? "Demo User • PRO" : "Demo User";
  document.getElementById("toggleProBtn").textContent = hasProAccess() ? "Pro Active (Demo)" : "Enable Pro (Demo)";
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
    showToast(`Published ${saveData.track.id}`);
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
  if (state.playing) pausePlayback();
  else if (state.currentTrackId) playTrack(state.currentTrackId);
  else if (state.tracks.length) playTrack(state.tracks[0].id);
};
document.getElementById("mpShareBtn").onclick = () => state.tracks.length && shareTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("mpLicenseBtn").onclick = () => state.tracks.length && licenseTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("toggleProBtn").onclick = () => {
  setDemoPro(!state.isPro);
  showToast(state.isPro ? "Demo Pro enabled permanently" : "Demo Pro turned off");
};
document.getElementById("subscribeBtn").onclick = () => {
  setDemoPro(true);
  openModal("Sonnix Pro Activated (Demo)", "Unlimited full-length streaming is now saved permanently in this browser.");
};
document.getElementById("createPlaylistBtn").onclick = () => openPlaylistManager(null);
document.getElementById("shareProfileBtn").onclick = () => state.tracks.length && shareTrack(state.tracks[0].id);
document.getElementById("verifyBtn").onclick = () => {
  const q = document.getElementById("verifyInput").value.trim().toUpperCase();
  const out = document.getElementById("verifyResult");
  const track = state.tracks.find(t => t.id === q);
  const lic = state.licenses.find(l => l.code === q);
  out.classList.remove("hidden");
  if (lic) out.innerHTML = `<strong>✔ Verified Commercial License</strong><br>Track: ${escHtml(lic.title)} (${escHtml(lic.trackId)})<br>Memo: <code>${escHtml(lic.memo)}</code><br>Tx ID: <code>${escHtml(lic.txid)}</code>`;
  else if (track) out.innerHTML = `<strong>✔ Verified Founder-Stamped AI Track</strong><br>${escHtml(track.title)} (${escHtml(track.id)}) • ${escHtml(track.language || "Instrumental")}<br>Master Hash: <code>${escHtml(track.master_hash)}</code>`;
  else out.innerHTML = `<strong>No match found.</strong>`;
};

syncFounderUI();
syncPlayerUI();
loadTracks().then(() => {
  sendHeartbeat();
  refreshRealtimeAnalytics();
});
