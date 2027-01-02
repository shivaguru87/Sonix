// Mainnet launch configuration
const DEMO_MODE = false;
const PI_SANDBOX = false;

const REFERRAL_CODE = "shivaguru87";
const FOUNDER_PRO_USERNAMES = ["shivaguru87"];
const REFERRAL_LINK = `https://minepi.com/${REFERRAL_CODE}`;
const PI_BROWSER_DOWNLOAD_URL = "https://minepi.com/pi-browser/";
const DEFAULT_COVER_URL = "/assets/default-cover.jpg";
const PRO_MONTHLY_PI = 1;
const EXTERNAL_PREVIEW_LIMIT_SEC = 30;
const TOTAL_SONGS_BASELINE = 32;

const AVATAR_CHOICES = ["🎵", "🎧", "⚡", "👑", "🔥", "🌊"];

const GRADS = [
  "linear-gradient(135deg,#00f0ff,#1d4ed8)",
  "linear-gradient(135deg,#8b5cf6,#ec4899)",
  "linear-gradient(135deg,#0ea5e9,#10b981)",
  "linear-gradient(135deg,#f59e0b,#8b5cf6)"
];

const DEFAULT_LANG_CARDS = [
  "Instrumental", "English", "Tamil", "Malayalam", "Hindi", "Multilingual",
  "Punjabi", "Spanish", "Arabic", "French", "Japanese", "Korean"
];

const DEFAULT_MOODS = ["Calm", "Energetic", "Inspiring", "Dark"];

const DEFAULT_ANNOUNCEMENTS = [
  {
    id: "ann_mainnet",
    title: "Sonnix is Live on Pi Mainnet",
    date: "2027-01-01",
    body: "Commercial licensing and MP3 downloads are now active on Pi Mainnet. Currently we provide MP3 files only; WAV master support will be added in a future update."
  },
  {
    id: "ann_lyrics",
    title: "Lyrics Attachment Ready for Uploads",
    date: "2027-01-01",
    body: "Founder Admin now supports attaching song lyrics on upload and edit, with instant viewing inside the player and track cards."
  }
];

const LOOP_MODES = ["off", "all", "one"];
const audioEl = new Audio();
audioEl.preload = "metadata";

function isTestnetDownloadBlocked() {
  return Boolean(PI_SANDBOX);
}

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

const deviceType = (() => {
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "Android";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  return "Desktop";
})();

function detectPiBrowser() {
  const ua = navigator.userAgent || "";
  const ref = document.referrer || "";
  const hasPiUa = /pibrowser|pi network/i.test(ua) || /pinet\.com/i.test(ref);
  const hasPiSdk = Boolean(window.Pi && typeof window.Pi.init === "function");
  return hasPiUa || hasPiSdk;
}

const isPiBrowser = detectPiBrowser();
const isExternalReadOnly = !isPiBrowser;

let fullAnalyticsData = null;
const expandedAnalyticsCards = new Set(["live", "subscribers"]);
let downloadSubTab = "top5";

const state = {
  isPro: localStorage.getItem("sonnix_demo_pro") === "true",
  proExpiresAt: localStorage.getItem("sonnix_pro_expires_at") || null,
  founderKey: sessionStorage.getItem("sonnix_founder_key") || "",
  piAuth: loadLocal("sonnix_pi_auth", null),
  piReady: false,
  section: "all",
  chartSort: "listens",
  langOffset: 0,
  activePlaylistId: null,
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
  editingCardKey: null,
  customLanguages: loadLocal("sonnix_custom_languages", []),
  customMoods: loadLocal("sonnix_custom_moods", []),
  cardCovers: loadLocal("sonnix_card_covers", {}),
  announcements: loadLocal("sonnix_announcements", DEFAULT_ANNOUNCEMENTS),
  profile: loadLocal("sonnix_profile", {
    displayName: "Shiva@shivaguru87",
    avatar: "🎵"
  }),
  cartTrackIds: loadLocal("sonnix_cart_ids", []),
  subscriptionHistory: loadLocal("sonnix_sub_history", []),
  favorites: loadLocal("sonnix_favorites", []),
  playlists: loadLocal("sonnix_playlists", [{ id: "pl_my_picks", name: "My Picks", tracks: [] }]),
  licenses: loadLocal("sonnix_licenses", []),
  tracks: [],
  liveCount: 0,
  liveRegions: "Waiting for active listeners"
};

function normalizeUsername(val) {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .split("@")
    .pop();
}

function isFounderProUser() {
  if (state.founderKey) return true;
  const piUser = normalizeUsername(state.piAuth?.username);
  return Boolean(piUser && FOUNDER_PRO_USERNAMES.includes(piUser));
}

function getActiveProExpiry() {
  const exp = state.proExpiresAt || state.subscriptionHistory?.[0]?.expiresAt || null;
  if (!exp) return null;
  const endOfDay = new Date(`${exp}T23:59:59`);
  if (Number.isNaN(endOfDay.getTime())) return null;
  return endOfDay >= new Date() ? exp : null;
}

if (!DEMO_MODE && state.isPro && !isFounderProUser()) {
  const hasLivePro = (state.subscriptionHistory || []).some(
    s => s.mode === "live" && s.txid && s.status === "Active"
  );
  if (!hasLivePro || !getActiveProExpiry()) {
    state.isPro = false;
    state.proExpiresAt = null;
    localStorage.setItem("sonnix_demo_pro", "false");
    localStorage.removeItem("sonnix_pro_expires_at");
  }
}

audioEl.volume = state.volume;

function openPiBrowserGate() {
  const overlay = document.getElementById("piBrowserGateOverlay");
  const urlEl = document.getElementById("piGateUrl");
  const dlLink = document.getElementById("piGateDownloadLink");
  if (urlEl) urlEl.textContent = window.location.href || "https://sonnix.space";
  if (dlLink) dlLink.href = PI_BROWSER_DOWNLOAD_URL;
  overlay?.classList.remove("hidden");
}

function closePiBrowserGate() {
  document.getElementById("piBrowserGateOverlay")?.classList.add("hidden");
}

function launchPiBrowserRedirect() {
  const targetUrl = window.location.href || "https://sonnix.space";
  const deepLink = `pi://open?url=${encodeURIComponent(targetUrl)}`;
  window.location.href = deepLink;
  setTimeout(() => {
    if (document.visibilityState === "visible") openPiBrowserGate();
  }, 1400);
}

function requirePiBrowserOrPrompt(actionLabel = "use this feature") {
  if (!isExternalReadOnly) return true;
  showToast(`Read-only outside Pi Browser — open Pi Browser to ${actionLabel}`);
  openPiBrowserGate();
  return false;
}

function initPiSdk() {
  if (!window.Pi || typeof window.Pi.init !== "function") return;
  try {
    window.Pi.init({ version: "2.0", sandbox: PI_SANDBOX });
    state.piReady = true;
  } catch (err) {
    console.warn("Pi SDK init warning:", err);
  }
}

async function handleIncompletePiPayment(payment) {
  const paymentId = payment?.identifier;
  const txid = payment?.transaction?.txid;
  if (!paymentId) return;

  try {
    if (txid) {
      await fetch("/api/payments/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, txid })
      });
      showToast("Recovered incomplete Pi payment");
    } else {
      await fetch(`/api/payments/status?paymentId=${encodeURIComponent(paymentId)}`);
      showToast("Checked pending Pi payment status");
    }
  } catch {
    showToast("Pending Pi Mainnet payment detected");
  }
}

async function authenticateWithPi(interactive = true) {
  if (isExternalReadOnly) {
    if (interactive) openPiBrowserGate();
    return null;
  }
  initPiSdk();
  if (!window.Pi || typeof window.Pi.authenticate !== "function") {
    if (interactive) showToast("Pi SDK unavailable");
    return null;
  }
  try {
    const auth = await window.Pi.authenticate(["username", "payments"], handleIncompletePiPayment);
    const user = auth?.user || {};
    state.piAuth = {
      uid: user.uid || null,
      username: user.username || null,
      accessToken: auth?.accessToken || null,
      network: PI_SANDBOX ? "testnet" : "mainnet",
      updatedAt: new Date().toISOString()
    };
    if (user.username && (!state.profile.displayName || state.profile.displayName === "Shiva@shivaguru87")) {
      state.profile.displayName = user.username;
    }
    if (isFounderProUser()) state.isPro = true;
    else if (!DEMO_MODE && !getActiveProExpiry()) {
      state.isPro = false;
      state.proExpiresAt = null;
    }
    saveLocal();
    renderAll();
    if (interactive && user.username) showToast(`Signed in as ${user.username}`);
    return state.piAuth;
  } catch (err) {
    if (interactive) openModal("Pi Sign-In Failed", escHtml(err?.message || "Authentication cancelled."));
    return null;
  }
}

function syncSubscriptionLockUI() {
  const subBtn = document.getElementById("subscribeBtn");
  const statusEl = document.getElementById("proTimingStatus");
  const activeExpiry = getActiveProExpiry();
  const latestSub = state.subscriptionHistory?.[0];

  if (statusEl) {
    if (isFounderProUser()) {
      statusEl.textContent = "Founder Pro Active • No expiry • Subscription locked";
    } else if (state.isPro && activeExpiry) {
      const startDate = latestSub?.date || "Active";
      statusEl.textContent = `Activated: ${startDate} • Expires: ${activeExpiry} (30-day window)`;
    } else {
      statusEl.textContent = "Not active • 1 Pi / month (30 days)";
    }
  }

  if (!subBtn) return;
  if (isFounderProUser()) {
    subBtn.disabled = true;
    subBtn.textContent = "Founder Pro Active (Locked)";
  } else if (state.isPro && activeExpiry) {
    subBtn.disabled = true;
    subBtn.textContent = `Active until ${activeExpiry}`;
  } else {
    subBtn.disabled = false;
    subBtn.textContent = "Subscribe (1 Pi / mo)";
  }
}

function syncModeBadges() {
  const label = PI_SANDBOX ? "TESTNET" : "MAINNET";
  const m = document.getElementById("mobileModeBadge");
  const d = document.getElementById("desktopModeBadge");
  if (m) m.textContent = label;
  if (d) d.textContent = label;

  syncSubscriptionLockUI();

  const buyBtn = document.getElementById("checkoutBuyBtn");
  if (buyBtn) buyBtn.textContent = "Pay with Pi Network (MP3)";

  document.getElementById("externalBanner")?.classList.toggle("hidden", !isExternalReadOnly);
  document.body.classList.toggle("external-readonly", isExternalReadOnly);

  const piBtn = document.getElementById("piAuthBtn");
  const piTopBtn = document.getElementById("piTopAuthBtn");
  const authLabel = state.piAuth?.username
    ? `Pi: ${state.piAuth.username}`
    : (isExternalReadOnly ? "Sign in with Pi Browser" : "Sign in with Pi");
  if (piBtn) piBtn.textContent = authLabel;
  if (piTopBtn) piTopBtn.textContent = state.piAuth?.username ? `@${state.piAuth.username}` : "Pi Auth";
}

function getLangCards() {
  const merged = [...DEFAULT_LANG_CARDS];
  state.customLanguages.forEach(lang => {
    const clean = String(lang || "").trim();
    if (!clean) return;
    if (!merged.some(x => x.toLowerCase() === clean.toLowerCase())) {
      const hindiIdx = merged.findIndex(x => x.toLowerCase() === "hindi");
      if (hindiIdx !== -1) merged.splice(hindiIdx + 1, 0, clean);
      else merged.push(clean);
    }
  });
  return merged;
}

function registerLanguage(lang) {
  const clean = String(lang || "").trim();
  if (!clean || clean === "__custom__") return;
  const exists = getLangCards().some(x => x.toLowerCase() === clean.toLowerCase());
  if (!exists) {
    state.customLanguages.push(clean);
    localStorage.setItem("sonnix_custom_languages", JSON.stringify(state.customLanguages));
  }
  syncLanguageSelects(clean);
}

function syncLanguageSelects(selectedValue = null) {
  const langs = getLangCards();
  const filterSel = document.getElementById("filterLanguage");
  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">All Languages</option>` +
      langs.map(l => `<option value="${escHtml(l)}">${escHtml(l)}</option>`).join("");
    filterSel.value = langs.some(l => l.toLowerCase() === prev.toLowerCase()) ? prev : "all";
  }

  const admSel = document.getElementById("admLanguage");
  if (admSel) {
    const prev = selectedValue || admSel.value || "Instrumental";
    admSel.innerHTML =
      langs.map(l => `<option value="${escHtml(l)}">${escHtml(l)}</option>`).join("") +
      `<option value="__custom__">+ Custom Language (add new)...</option>`;
    admSel.value = langs.includes(prev) ? prev : "Instrumental";
  }
}

function getMoodOptions() {
  const merged = [...DEFAULT_MOODS];
  state.customMoods.forEach(mood => {
    const clean = String(mood || "").trim();
    if (!clean) return;
    if (!merged.some(m => m.toLowerCase() === clean.toLowerCase())) {
      merged.push(clean);
    }
  });
  return merged;
}

function registerMood(mood) {
  const clean = String(mood || "").trim();
  if (!clean || clean === "__custom__") return;
  const exists = getMoodOptions().some(m => m.toLowerCase() === clean.toLowerCase());
  if (!exists) {
    state.customMoods.push(clean);
    localStorage.setItem("sonnix_custom_moods", JSON.stringify(state.customMoods));
  }
  syncMoodSelects(clean);
}

function syncMoodSelects(selectedValue = null) {
  const moods = getMoodOptions();
  const filterSel = document.getElementById("filterMood");
  if (filterSel) {
    const prev = filterSel.value || "all";
    filterSel.innerHTML = `<option value="all">All Moods</option>` +
      moods.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join("");
    filterSel.value = moods.some(m => m.toLowerCase() === prev.toLowerCase()) ? prev : "all";
  }

  const admSel = document.getElementById("admMood");
  if (admSel) {
    const prev = selectedValue || admSel.value || "Calm";
    admSel.innerHTML =
      moods.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join("") +
      `<option value="__custom__">+ Custom Mood (add new)...</option>`;
    admSel.value = moods.includes(prev) ? prev : "Calm";
  }
}

document.getElementById("admMood")?.addEventListener("change", (e) => {
  const input = document.getElementById("admCustomMood");
  if (!input) return;
  const isCustom = e.target.value === "__custom__";
  input.classList.toggle("hidden", !isCustom);
  if (isCustom) {
    input.required = true;
    input.focus();
  } else {
    input.required = false;
    input.value = "";
  }
});

function syncCategoryFilter() {
  const catSel = document.getElementById("filterCategory");
  if (!catSel) return;
  const prev = catSel.value || "all";
  const cats = [...new Set(state.tracks.map(t => (t.category || "").trim()).filter(Boolean))];
  catSel.innerHTML = `<option value="all">All Categories</option>` +
    cats.map(c => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("");
  catSel.value = cats.includes(prev) ? prev : "all";
}

function hasProAccess() {
  if (isExternalReadOnly) return false;
  if (isFounderProUser()) return true;
  if (!state.isPro) return false;
  const activeExpiry = getActiveProExpiry();
  if (!activeExpiry) {
    state.isPro = false;
    state.proExpiresAt = null;
    localStorage.setItem("sonnix_demo_pro", "false");
    localStorage.removeItem("sonnix_pro_expires_at");
    return false;
  }
  return true;
}

function saveLocal() {
  localStorage.setItem("sonnix_favorites", JSON.stringify(state.favorites));
  localStorage.setItem("sonnix_playlists", JSON.stringify(state.playlists));
  localStorage.setItem("sonnix_licenses", JSON.stringify(state.licenses));
  localStorage.setItem("sonnix_cart_ids", JSON.stringify(state.cartTrackIds));
  localStorage.setItem("sonnix_sub_history", JSON.stringify(state.subscriptionHistory));
  localStorage.setItem("sonnix_profile", JSON.stringify(state.profile));
  localStorage.setItem("sonnix_queue_ids", JSON.stringify(state.queueIds));
  localStorage.setItem("sonnix_queue_label", state.queueLabel);
  localStorage.setItem("sonnix_loop_mode", state.loopMode);
  localStorage.setItem("sonnix_shuffle", state.shuffle ? "true" : "false");
  localStorage.setItem("sonnix_volume", String(state.volume));
  localStorage.setItem("sonnix_custom_languages", JSON.stringify(state.customLanguages));
  localStorage.setItem("sonnix_custom_moods", JSON.stringify(state.customMoods));
  localStorage.setItem("sonnix_card_covers", JSON.stringify(state.cardCovers));
  localStorage.setItem("sonnix_announcements", JSON.stringify(state.announcements));
  localStorage.setItem("sonnix_demo_pro", state.isPro ? "true" : "false");
  if (state.proExpiresAt) localStorage.setItem("sonnix_pro_expires_at", state.proExpiresAt);
  else localStorage.removeItem("sonnix_pro_expires_at");
  if (state.piAuth) localStorage.setItem("sonnix_pi_auth", JSON.stringify(state.piAuth));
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
  setTimeout(() => el.remove(), 2400);
}

function openLyricsModal(trackId) {
  const t = state.tracks.find(x => x.id === trackId);
  if (!t) return;
  const lyricsText = (t.lyrics || "").trim();
  openModal(`Lyrics — ${t.title}`, `
    <div class="muted">${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")} • ${escHtml(t.category || "")}</div>
    <div class="code-box" style="white-space:pre-wrap;font-family:inherit;font-size:0.9rem">${lyricsText ? escHtml(lyricsText) : "No lyrics attached to this track yet."}</div>
  `);
}

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function compressCoverImage(file, maxEdge = 900, quality = 0.82) {
  if (!file || !file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) return file;
  const baseName = file.name.replace(/\.[^.]+$/, "") || "cover";
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}

function openModal(title, html) {
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalOverlay").classList.remove("hidden");
}
function closeModal() {
  document.getElementById("modalOverlay").classList.add("hidden");
}
document.getElementById("modalClose").onclick = closeModal;
document.getElementById("modalOverlay").addEventListener("click", e => {
  if (e.target.id === "modalOverlay") closeModal();
});
document.getElementById("piGateCloseBtn")?.addEventListener("click", closePiBrowserGate);
document.getElementById("piBrowserGateOverlay")?.addEventListener("click", e => {
  if (e.target.id === "piBrowserGateOverlay") closePiBrowserGate();
});
document.getElementById("piGateOpenBtn")?.addEventListener("click", launchPiBrowserRedirect);
document.getElementById("externalBannerOpenBtn")?.addEventListener("click", launchPiBrowserRedirect);

function snxConfirm({ title = "Confirm", message = "", okText = "Confirm", inputPlaceholder = "", defaultValue = "" }) {
  return new Promise(resolve => {
    const backdrop = document.getElementById("snxActionBackdrop");
    document.getElementById("snxActionTitle").textContent = title;
    document.getElementById("snxActionBody").innerHTML = `
      ${message ? `<p class="muted">${message}</p>` : ""}
      ${inputPlaceholder ? `<input id="snxActionInput" class="snx-capsule-input" placeholder="${escHtml(inputPlaceholder)}" value="${escHtml(defaultValue)}" />` : ""}
    `;
    const okBtn = document.getElementById("snxActionOk");
    const cancelBtn = document.getElementById("snxActionCancel");
    const closeBtn = document.getElementById("snxActionClose");
    okBtn.textContent = okText;
    backdrop.classList.remove("hidden");

    const inputEl = document.getElementById("snxActionInput");
    if (inputEl) setTimeout(() => inputEl.focus(), 30);

    const finish = val => {
      backdrop.classList.add("hidden");
      okBtn.onclick = null; cancelBtn.onclick = null; closeBtn.onclick = null;
      resolve(val);
    };
    okBtn.onclick = () => finish(inputPlaceholder ? (inputEl?.value.trim() || null) : true);
    cancelBtn.onclick = () => finish(inputPlaceholder ? null : false);
    closeBtn.onclick = () => finish(inputPlaceholder ? null : false);
  });
}

function switchView(viewName) {
  if (isExternalReadOnly && (viewName === "admin" || viewName === "subscribe")) {
    return requirePiBrowserOrPrompt("access checkout & admin");
  }
  document.querySelectorAll(".nav-btn, .view").forEach(el => el.classList.remove("active"));
  document.querySelector(`.nav-btn[data-view="${viewName}"]`)?.classList.add("active");
  document.getElementById("view-" + viewName)?.classList.add("active");
  closeDrawer();
  if (viewName === "subscribe") renderCheckoutView();
  if (viewName === "profile") renderProfileView();
  if (viewName === "announcements") renderAnnouncementsView();
}

async function persistEngage(trackId, action, license = null) {
  try {
    const res = await fetch("/api/engage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        track_id: trackId,
        action,
        testnet_only: false,
        download_blocked: false,
        license,
        device_type: deviceType,
        pi_auth: state.piAuth ? { uid: state.piAuth.uid, username: state.piAuth.username } : null
      })
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.track) {
      const idx = state.tracks.findIndex(t => t.id === trackId);
      if (idx !== -1) state.tracks[idx] = { ...state.tracks[idx], ...data.track };
      renderAll();
    }
  } catch {}
}

// Drawer & Mobile Home button
const sidebar = document.getElementById("sidebar");
const backdrop = document.getElementById("sidebarBackdrop");
function closeDrawer() { sidebar.classList.remove("open"); backdrop.classList.add("hidden"); }
document.getElementById("menuToggle").onclick = () => { sidebar.classList.add("open"); backdrop.classList.remove("hidden"); };
document.getElementById("menuClose").onclick = closeDrawer;
document.getElementById("mobileHomeBtn")?.addEventListener("click", () => switchView("home"));
backdrop.onclick = closeDrawer;

// Pi Auth buttons
document.getElementById("piAuthBtn")?.addEventListener("click", () => authenticateWithPi(true));
document.getElementById("piTopAuthBtn")?.addEventListener("click", () => authenticateWithPi(true));

// Founder mode
function syncFounderUI() {
  const unlocked = !isExternalReadOnly && Boolean(state.founderKey);
  document.getElementById("adminNavBtn").classList.toggle("hidden", !unlocked);
  document.getElementById("founderLoginBtn").classList.toggle("hidden", unlocked || isExternalReadOnly);
  document.getElementById("founderLogoutBtn").classList.toggle("hidden", !unlocked);
  document.getElementById("addAnnouncementBtn")?.classList.toggle("hidden", !unlocked);
  renderCategoryCarousel();
}
document.getElementById("founderLoginBtn").onclick = async () => {
  if (!requirePiBrowserOrPrompt("unlock Founder Admin")) return;
  const key = await snxConfirm({ title: "Founder Login", message: "Enter Founder Admin Key:", okText: "Unlock", inputPlaceholder: "Founder Admin Key" });
  if (!key) return;
  const res = await fetch("/api/tracks?verify=1", { headers: { "x-founder-key": key } });
  if (!res.ok) return openModal("Access Denied", "Incorrect Founder Admin key.");
  state.founderKey = key;
  state.isPro = true;
  sessionStorage.setItem("sonnix_founder_key", key);
  saveLocal();
  syncFounderUI();
  renderAll();
  switchView("admin");
  showToast("Founder Mode & Pro unlocked");
};
document.getElementById("founderLogoutBtn").onclick = () => {
  state.founderKey = "";
  sessionStorage.removeItem("sonnix_founder_key");
  if (!DEMO_MODE && !getActiveProExpiry() && !isFounderProUser()) {
    state.isPro = false;
    state.proExpiresAt = null;
  }
  saveLocal();
  syncFounderUI();
  renderAll();
  switchView("home");
};

// Player & Queue
function getCurrentTrack() { return state.tracks.find(t => t.id === state.currentTrackId) || null; }
function pausePlayback() { audioEl.pause(); state.playing = false; syncPlayerUI(); renderQueueDrawer(); }

function updateMediaSession(t) {
  if (!("mediaSession" in navigator) || !t) return;
  const art = t.cover_url || DEFAULT_COVER_URL;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: t.title,
    artist: `${t.id} • ${t.language || "Instrumental"}`,
    album: `Sonnix • ${t.category || "AI Music"}`,
    artwork: [{ src: art, sizes: "512x512", type: "image/jpeg" }]
  });
  navigator.mediaSession.setActionHandler("play", () => playTrack(t.id));
  navigator.mediaSession.setActionHandler("pause", () => pausePlayback());
  navigator.mediaSession.setActionHandler("previoustrack", () => prevTrack());
  navigator.mediaSession.setActionHandler("nexttrack", () => nextTrack(true));
}

function playTrack(id, queueIds = null, queueLabel = null) {
  const t = state.tracks.find(x => x.id === id);
  if (!t || !t.audio_url) return showToast("Audio file missing");
  if (Array.isArray(queueIds) && queueIds.length) state.queueIds = [...new Set(queueIds)];
  else if (!state.queueIds.includes(id)) state.queueIds = state.tracks.map(x => x.id);
  if (queueLabel) state.queueLabel = queueLabel;

  if (state.currentTrackId !== id) {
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
  }).catch(err => openModal("Audio Error", `<p>${escHtml(err.message)}</p>`));
}

function nextTrack(autoAdvance = false) {
  if (!state.tracks.length) return;
  const queue = state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id);
  if (state.loopMode === "one" && autoAdvance && state.currentTrackId) {
    audioEl.currentTime = 0; audioEl.play().catch(() => {}); return;
  }
  if (state.shuffle && queue.length > 1) {
    const candidates = queue.filter(id => id !== state.currentTrackId);
    return playTrack(candidates[Math.floor(Math.random() * candidates.length)]);
  }
  const idx = queue.indexOf(state.currentTrackId);
  if (idx + 1 < queue.length) playTrack(queue[idx + 1]);
  else if (state.loopMode === "all") playTrack(queue[0]);
  else pausePlayback();
}

function prevTrack() {
  if (audioEl.currentTime > 4) { audioEl.currentTime = 0; return; }
  const queue = state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id);
  const idx = queue.indexOf(state.currentTrackId);
  playTrack(queue[idx > 0 ? idx - 1 : queue.length - 1]);
}

function cycleLoopMode() {
  state.loopMode = LOOP_MODES[(LOOP_MODES.indexOf(state.loopMode) + 1) % LOOP_MODES.length];
  saveLocal(); syncPlayerUI(); showToast(`Loop: ${state.loopMode.toUpperCase()}`);
}
function toggleShuffle() {
  state.shuffle = !state.shuffle;
  saveLocal(); syncPlayerUI(); showToast(state.shuffle ? "Shuffle ON" : "Shuffle OFF");
}
function setVolume(val) {
  state.volume = Math.max(0, Math.min(1, Number(val)));
  state.muted = state.volume === 0;
  audioEl.volume = state.volume; audioEl.muted = state.muted;
  saveLocal(); syncPlayerUI();
}
function toggleMute() { state.muted = !state.muted; audioEl.muted = state.muted; syncPlayerUI(); }

function openFullPlayer() {
  if (!getCurrentTrack() && state.tracks.length) {
    state.currentTrackId = state.tracks[0].id;
    audioEl.src = state.tracks[0].audio_url || "";
  }
  document.getElementById("snxFullPlayer")?.classList.remove("hidden");
  syncPlayerUI(); renderQueueDrawer();
}
function closeFullPlayer() { document.getElementById("snxFullPlayer")?.classList.add("hidden"); }

function renderQueueDrawer() {
  const listEl = document.getElementById("fpQueueList");
  const countEl = document.getElementById("fpQueueCount");
  if (!listEl) return;
  const queue = (state.queueIds.length ? state.queueIds : state.tracks.map(t => t.id))
    .map(id => state.tracks.find(t => t.id === id)).filter(Boolean);
  if (countEl) countEl.textContent = `${queue.length} tracks`;
  listEl.innerHTML = queue.map((t, i) => `
    <div class="snx-queue-chip ${t.id === state.currentTrackId ? "playing" : ""}">
      <div style="cursor:pointer" onclick="playTrack('${escHtml(t.id)}')">
        <div style="font-size:0.84rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i + 1}. ${escHtml(t.title)}</div>
        <div class="muted" style="font-size:0.74rem">${escHtml(t.language || "Instrumental")}</div>
      </div>
      <button class="btn-outline-sm mt-1" onclick="openPlaylistPicker('${escHtml(t.id)}')">+ List</button>
    </div>
  `).join("") || `<p class="muted">Queue empty.</p>`;
}

function syncPlayerUI() {
  const t = getCurrentTrack();
  const fullPlayback = !isExternalReadOnly && hasProAccess();
  const title = t ? t.title : "Select a track";
  const meta = t
    ? `${t.id} • ${t.language || "Instrumental"} • ${fullPlayback ? "Full Track" : `${EXTERNAL_PREVIEW_LIMIT_SEC}s Preview`}`
    : "Ready to play";
  document.getElementById("mpTitle").textContent = title;
  document.getElementById("mpMeta").textContent = meta;
  document.getElementById("mpPlayBtn").textContent = state.playing ? "⏸" : "▶";

  const coverUrl = t?.cover_url || DEFAULT_COVER_URL;
  const mpCoverImg = document.getElementById("mpCoverImg");
  if (mpCoverImg) {
    mpCoverImg.src = coverUrl;
    mpCoverImg.alt = t ? t.title : "Sonnix cover";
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
    if (fpArt) {
      fpArt.src = coverUrl;
      fpArt.style.opacity = "1";
    }
  }
}

let lastTick = 0;
audioEl.addEventListener("timeupdate", () => {
  const t = getCurrentTrack();
  if (!t || !audioEl.duration) return;
  const fullPlayback = !isExternalReadOnly && hasProAccess();
  const maxSec = fullPlayback ? audioEl.duration : Math.min(EXTERNAL_PREVIEW_LIMIT_SEC, audioEl.duration);
  document.getElementById("mpBar").style.width = `${Math.min(100, (audioEl.currentTime / maxSec) * 100)}%`;
  const fpSeek = document.getElementById("fpSeek");
  if (fpSeek && !fpSeek.matches(":active")) fpSeek.value = String((audioEl.currentTime / audioEl.duration) * 100);
  document.getElementById("fpCurrentTime").textContent = fmtDur(audioEl.currentTime);
  document.getElementById("fpTotalTime").textContent = fmtDur(maxSec);

  const now = Date.now();
  if (state.playing && now - lastTick >= 1000) {
    lastTick = now;
    state.listenTimerSec += 1;
    if (state.listenTimerSec >= 10 && state.listenCountedForTrack !== t.id) {
      state.listenCountedForTrack = t.id;
      t.listens = (t.listens || 0) + 1;
      persistEngage(t.id, "listen");
      renderAnalyticsStrip();
    }
  }
  if (!fullPlayback && audioEl.currentTime >= EXTERNAL_PREVIEW_LIMIT_SEC) {
    pausePlayback();
    showToast(isExternalReadOnly ? "30s preview ended — open Pi Browser for full playback" : "30s preview ended — activate Pro in Sonnix Pro tab");
  }
});
audioEl.addEventListener("ended", () => nextTrack(true));

document.getElementById("fpCloseBtn")?.addEventListener("click", closeFullPlayer);
document.getElementById("fpPlayBtn")?.addEventListener("click", () => state.playing ? pausePlayback() : playTrack(state.currentTrackId || state.tracks[0]?.id));
document.getElementById("fpNextBtn")?.addEventListener("click", () => nextTrack(false));
document.getElementById("fpPrevBtn")?.addEventListener("click", prevTrack);
document.getElementById("fpLoopBtn")?.addEventListener("click", cycleLoopMode);
document.getElementById("fpShuffleBtn")?.addEventListener("click", toggleShuffle);
document.getElementById("fpMuteBtn")?.addEventListener("click", toggleMute);
document.getElementById("fpVolume")?.addEventListener("input", e => setVolume(e.target.value));
document.getElementById("fpSeek")?.addEventListener("input", e => {
  if (!audioEl.duration) return;
  const sec = (Number(e.target.value) / 100) * audioEl.duration;
  const fullPlayback = !isExternalReadOnly && hasProAccess();
  audioEl.currentTime = fullPlayback ? sec : Math.min(EXTERNAL_PREVIEW_LIMIT_SEC, sec);
});
document.getElementById("fpLyricsBtn")?.addEventListener("click", () => {
  const id = state.currentTrackId || state.tracks[0]?.id;
  if (id) openLyricsModal(id);
});
document.getElementById("fpAddPlaylistBtn")?.addEventListener("click", () => {
  const id = state.currentTrackId || state.tracks[0]?.id;
  if (id) openPlaylistPicker(id);
});
document.querySelector(".mini-player")?.addEventListener("click", e => {
  if (!e.target.closest("button")) openFullPlayer();
});

// Cart & Bundle Discounts
function getCartDiscountRate(count) {
  if (count >= 3) return 0.20;
  if (count === 2) return 0.10;
  return 0;
}

function getCartPricing() {
  const tracks = state.cartTrackIds.map(id => state.tracks.find(t => t.id === id)).filter(Boolean);
  const subtotal = Number(tracks.reduce((s, t) => s + Math.max(0.1, Number(t.download_price_pi || 0.1)), 0).toFixed(4));
  const rate = getCartDiscountRate(tracks.length);
  const discount = Number((subtotal * rate).toFixed(4));
  const total = Number(Math.max(0, subtotal - discount).toFixed(4));
  return { tracks, subtotal, rate, discount, total };
}

function addToCheckoutCart(trackId, goToCheckout = false) {
  if (!requirePiBrowserOrPrompt("add songs to cart")) return;
  if (!state.cartTrackIds.includes(trackId)) {
    state.cartTrackIds.push(trackId);
    saveLocal();
    showToast("Added to Checkout cart");
  } else {
    showToast("Already in Checkout cart");
  }
  syncCartBadges();
  renderCheckoutView();
  if (goToCheckout) switchView("subscribe");
}

function removeFromCheckoutCart(trackId) {
  if (!requirePiBrowserOrPrompt("modify cart")) return;
  state.cartTrackIds = state.cartTrackIds.filter(id => id !== trackId);
  saveLocal();
  syncCartBadges();
  renderCheckoutView();
  showToast("Removed from Checkout cart");
}

function syncCartBadges() {
  const n = state.cartTrackIds.length;
  const navBtn = document.getElementById("navProBtn");
  const mpBtn = document.getElementById("mpCartBtn");
  if (navBtn) navBtn.textContent = `Sonnix Pro & Checkout (${n})`;
  if (mpBtn) mpBtn.textContent = `Checkout (${n})`;
}

function renderCheckoutView() {
  const listEl = document.getElementById("checkoutItemsList");
  const sumEl = document.getElementById("checkoutSummary");
  if (!listEl || !sumEl) return;
  const { tracks, subtotal, rate, discount, total } = getCartPricing();

  listEl.innerHTML = tracks.length
    ? tracks.map(t => `
      <div class="checkout-item-row">
        <div>
          <strong>${escHtml(t.title)}</strong>
          <div class="muted" style="font-size:0.78rem">${escHtml(t.id)} • ${Number(t.download_price_pi || 0.1)} Pi • MP3 only</div>
        </div>
        <button class="btn-outline-sm" onclick="removeFromCheckoutCart('${escHtml(t.id)}')">Remove</button>
      </div>
    `).join("")
    : `<p class="muted">No songs in checkout yet. Click <strong>+ Cart</strong> on any track.</p>`;

  sumEl.innerHTML = `
    <div>Subtotal (${tracks.length} songs): <strong>${subtotal} Pi</strong></div>
    <div>Bundle Discount (${Math.round(rate * 100)}%): <strong>-${discount} Pi</strong></div>
    <div>Total Due: <strong style="color:var(--cyan)">${total} Pi</strong></div>
    <div class="muted" style="font-size:0.8rem">Delivery format: <strong>MP3 only</strong> (WAV coming in future).</div>
  `;
}

async function runPiPaymentFlow({ amountPi, memo, metadata }) {
  if (DEMO_MODE) {
    return { txid: "pi_demo_tx_" + Math.random().toString(16).slice(2, 12), mode: "demo", verified: false };
  }
  initPiSdk();
  if (!window.Pi || typeof window.Pi.createPayment !== "function") {
    throw new Error("Pi Browser SDK not available. Open Sonnix inside Pi Browser.");
  }
  const auth = state.piAuth?.accessToken ? state.piAuth : await authenticateWithPi(true);
  const accessToken = auth?.accessToken || state.piAuth?.accessToken || "";

  return new Promise((resolve, reject) => {
    window.Pi.createPayment(
      { amount: Number(amountPi), memo, metadata },
      {
        onReadyForServerApproval: async (paymentId) => {
          const headers = { "Content-Type": "application/json" };
          if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
          const res = await fetch("/api/payments/approve", {
            method: "POST",
            headers,
            body: JSON.stringify({ paymentId })
          });
          if (!res.ok) throw new Error("Server approval failed");
        },
        onReadyForServerCompletion: async (paymentId, txid) => {
          const headers = { "Content-Type": "application/json" };
          if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
          const res = await fetch("/api/payments/complete", {
            method: "POST",
            headers,
            body: JSON.stringify({ paymentId, txid })
          });
          if (!res.ok) throw new Error("Server completion failed");
          resolve({ paymentId, txid, mode: "live", verified: true });
        },
        onCancel: () => reject(new Error("Payment cancelled")),
        onError: err => reject(err || new Error("Payment failed"))
      }
    );
  });
}

async function activateSubscription() {
  if (!requirePiBrowserOrPrompt("subscribe")) return;
  if (isFounderProUser()) return showToast("Founder Pro is already active");
  const activeExpiry = getActiveProExpiry();
  if (state.isPro && activeExpiry) return showToast(`Pro already active until ${activeExpiry}`);

  try {
    const startDate = new Date();
    const expiryDate = new Date(startDate);
    expiryDate.setDate(expiryDate.getDate() + 30);
    const startIso = startDate.toISOString().slice(0, 10);
    const expiryIso = expiryDate.toISOString().slice(0, 10);

    const pay = await runPiPaymentFlow({
      amountPi: PRO_MONTHLY_PI,
      memo: `SNX|PRO|${state.profile.displayName}`,
      metadata: { plan: "pro_monthly", buyer: state.profile.displayName }
    });
    if (pay.mode !== "live" || !pay.txid) throw new Error("Live Pi Mainnet payment was not completed.");

    state.isPro = true;
    state.proExpiresAt = expiryIso;
    state.subscriptionHistory.unshift({
      plan: "Sonnix Pro (Monthly)",
      amountPi: PRO_MONTHLY_PI,
      txid: pay.txid,
      mode: pay.mode,
      date: startIso,
      expiresAt: expiryIso,
      status: "Active"
    });
    saveLocal();
    renderAll();
    syncPlayerUI();
    showToast(`Sonnix Pro active until ${expiryIso}`);
    openModal("Sonnix Pro Active", `
      <p>Plan: <strong>Sonnix Pro (1 Pi/month)</strong></p>
      <div class="code-box">
        Tx ID: ${escHtml(pay.txid)}<br>
        Activated: ${escHtml(startIso)}<br>
        Expires: ${escHtml(expiryIso)}<br>
        Final Sale: No refunds once activated.
      </div>
    `);
  } catch (err) {
    openModal("Subscription Failed", escHtml(err.message));
  }
}

function downloadLicensedMp3(trackId, code) {
  const t = state.tracks.find(x => x.id === trackId);
  if (!t?.audio_url) return showToast("MP3 file unavailable");
  const a = document.createElement("a");
  a.href = t.audio_url;
  a.download = `${t.id}-${code || "licensed"}.mp3`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.click();
  showToast(`Downloading ${t.title} (MP3)`);
}

async function completeCheckoutPurchase() {
  if (!requirePiBrowserOrPrompt("complete checkout")) return;
  const { tracks, rate, total } = getCartPricing();
  if (!tracks.length) return showToast("Your checkout cart is empty");

  const ok = await snxConfirm({
    title: "Confirm Final Purchase (MP3 Only)",
    message: `Buy <strong>${tracks.length} song(s)</strong> for <strong>${total} Pi</strong> (${Math.round(rate * 100)}% bundle discount).<br>Includes <strong>MP3 download</strong> (WAV coming in future). <strong>No returns or refunds.</strong>`,
    okText: "Confirm & Buy"
  });
  if (!ok) return;

  try {
    const bundleId = "BND-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    const pay = await runPiPaymentFlow({
      amountPi: total,
      memo: `SNX|${bundleId}|${tracks.length}`,
      metadata: { bundle_id: bundleId, track_ids: tracks.map(t => t.id), buyer: state.profile.displayName, format: "mp3" }
    });

    const issued = [];
    for (const t of tracks) {
      const code = shortId();
      const unitPi = Math.max(0.1, Number(t.download_price_pi || 0.1));
      const paidPi = Number((unitPi * (1 - rate)).toFixed(4));
      const lic = {
        code,
        trackId: t.id,
        title: t.title,
        audioUrl: t.audio_url,
        format: "mp3",
        pricePi: paidPi,
        discountPct: Math.round(rate * 100),
        bundleId,
        buyer: state.piAuth?.username || state.profile.displayName,
        piUid: state.piAuth?.uid || null,
        verified: Boolean(pay.verified),
        testnetOnly: false,
        downloadable: true,
        memo: `SNX|${t.id.replace("SNX-", "")}|${code}`,
        txid: pay.txid,
        hash: t.master_hash,
        date: new Date().toISOString().slice(0, 10)
      };
      t.downloads = (t.downloads || 0) + 1;
      state.licenses.unshift(lic);
      issued.push(lic);
      await persistEngage(t.id, "download", lic);
    }

    state.cartTrackIds = [];
    saveLocal();
    syncCartBadges();
    renderAll();
    renderCheckoutView();
    renderProfileView();
    openModal("Purchase Complete — MP3 Ready", `
      <p>Bundle <strong>${escHtml(bundleId)}</strong> issued <strong>${tracks.length} MP3 license(s)</strong>.</p>
      <div class="code-box">Total: ${total} Pi (${Math.round(rate * 100)}% off)<br>Tx ID: ${escHtml(pay.txid)}<br>Format: MP3 only (WAV coming in future).</div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
        ${issued.map(l => `<button class="btn-primary btn-sm" onclick="downloadLicensedMp3('${escHtml(l.trackId)}','${escHtml(l.code)}')">⬇ Download ${escHtml(l.title)} (MP3)</button>`).join("")}
      </div>
    `);
  } catch (err) {
    openModal("Checkout Failed", escHtml(err.message));
  }
}

// Profile editor & rendering
function openEditProfileModal() {
  if (!requirePiBrowserOrPrompt("edit your profile")) return;
  let selectedAvatar = state.profile.avatar || "🎵";
  openModal("Edit Profile", `
    <label class="muted">Display Name (e.g. Shiva@shivaguru87)</label>
    <input id="profNameInput" class="snx-capsule-input" value="${escHtml(state.profile.displayName)}" placeholder="Shiva@shivaguru87" />
    <label class="muted">Choose a Readymade Avatar</label>
    <div class="avatar-picker-grid">
      ${AVATAR_CHOICES.map(av => `<button type="button" class="avatar-choice ${av === selectedAvatar ? "active" : ""}" data-av="${av}">${av}</button>`).join("")}
    </div>
    <div class="snx-modal-actions">
      <button id="profCancelBtn" class="btn-outline-sm">Cancel</button>
      <button id="profSaveBtn" class="btn-primary btn-sm">Save Profile</button>
    </div>
  `);

  document.querySelectorAll(".avatar-choice").forEach(btn => {
    btn.onclick = () => {
      selectedAvatar = btn.dataset.av;
      document.querySelectorAll(".avatar-choice").forEach(x => x.classList.toggle("active", x === btn));
    };
  });
  document.getElementById("profCancelBtn").onclick = closeModal;
  document.getElementById("profSaveBtn").onclick = () => {
    const val = (document.getElementById("profNameInput")?.value || "").trim();
    state.profile.displayName = val || "Shiva@shivaguru87";
    state.profile.avatar = selectedAvatar;
    saveLocal();
    renderAll();
    renderProfileView();
    closeModal();
    showToast("Profile updated");
  };
}

function copyLicenseCode(code) {
  navigator.clipboard?.writeText(code);
  showToast(`Copied license ${code}`);
}

function renderProfileView() {
  const avEl = document.getElementById("profileAvatar");
  const nameEl = document.getElementById("profileDisplayName");
  const planEl = document.getElementById("profilePlanBadge");
  const statsEl = document.getElementById("profileStats");
  const subHistEl = document.getElementById("subscriptionHistoryList");
  const licEl = document.getElementById("licensesList");
  if (!nameEl) return;

  if (avEl) avEl.textContent = state.profile.avatar || "S";
  nameEl.textContent = state.profile.displayName || "Shiva@shivaguru87";
  if (planEl) {
    const activeExpiry = getActiveProExpiry();
    if (isExternalReadOnly) planEl.textContent = "Plan: Read-Only Preview (Open in Pi Browser)";
    else if (isFounderProUser()) planEl.textContent = "Plan: Sonnix Pro (Founder Free • Active)";
    else if (hasProAccess() && activeExpiry) planEl.textContent = `Plan: Sonnix Pro (1 Pi / month • Active until ${activeExpiry})`;
    else planEl.textContent = "Plan: Free Tier";
  }

  const uniqueSongs = new Set(state.licenses.map(l => l.trackId)).size;
  if (statsEl) {
    statsEl.innerHTML = `
      <span>${uniqueSongs} Songs Bought</span>
      <span>${state.licenses.length} Licenses</span>
      <span>${state.favorites.length} Favorites</span>
      <span>${state.playlists.length} Playlists</span>
    `;
  }

  if (subHistEl) {
    subHistEl.innerHTML = state.subscriptionHistory.length
      ? state.subscriptionHistory.map(h => `
        <div class="glass-card lb-row">
          <div><strong>${escHtml(h.plan)}</strong> • <span class="muted">${escHtml(h.date)}${h.expiresAt ? ` → ${escHtml(h.expiresAt)}` : ""}</span></div>
          <div class="muted">${h.amountPi} Pi • <code>${escHtml(h.txid)}</code> • ${escHtml(h.status)}</div>
        </div>
      `).join("")
      : `<p class="muted">No subscription billing history yet.</p>`;
  }

  if (licEl) {
    licEl.innerHTML = state.licenses.length
      ? state.licenses.map(l => `
        <div class="glass-card lb-row">
          <div>
            <strong>${escHtml(l.title)}</strong> (${escHtml(l.trackId)}) — <code>${escHtml(l.code)}</code>
            <div class="muted" style="font-size:0.78rem">Memo: <code>${escHtml(l.memo)}</code> • MP3 (WAV coming soon) • Paid: ${l.pricePi} Pi • Final sale</div>
          </div>
          <div class="track-actions">
            <button class="btn-primary btn-sm" onclick="downloadLicensedMp3('${escHtml(l.trackId)}','${escHtml(l.code)}')">⬇ MP3</button>
            <button class="btn-outline-sm" onclick="copyLicenseCode('${escHtml(l.code)}')">Copy Code</button>
          </div>
        </div>
      `).join("")
      : `<p class="muted">No commercial licenses purchased yet.</p>`;
  }
}

// Local JSON Backup (Manual + Automatic Daily)
function buildBackupPayload() {
  return {
    app: "sonnix",
    exported_at: new Date().toISOString(),
    demo_mode: DEMO_MODE,
    pi_sandbox: PI_SANDBOX,
    profile: state.profile,
    is_pro: state.isPro,
    pro_expires_at: state.proExpiresAt,
    favorites: state.favorites,
    playlists: state.playlists,
    licenses: state.licenses,
    subscription_history: state.subscriptionHistory,
    announcements: state.announcements,
    custom_languages: state.customLanguages,
    custom_moods: state.customMoods,
    card_covers: state.cardCovers,
    tracks: state.tracks
  };
}

function triggerBackupDownload(payload, isAuto = false) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sonnix-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(isAuto ? "Daily JSON backup downloaded" : "Backup JSON downloaded");
}

function syncBackupMetaUI() {
  const lastDate = localStorage.getItem("sonnix_last_auto_backup_date") || "Never";
  const metaEl = document.getElementById("backupScheduleMeta");
  if (metaEl) metaEl.textContent = `Last daily backup: ${lastDate}`;
}

function runDailyAutoBackupIfNeeded() {
  if (!state.tracks.length) return;
  const today = new Date().toISOString().slice(0, 10);
  const lastDate = localStorage.getItem("sonnix_last_auto_backup_date");
  if (lastDate === today) {
    syncBackupMetaUI();
    return;
  }
  const payload = buildBackupPayload();
  try {
    localStorage.setItem("sonnix_daily_backup_snapshot", JSON.stringify({ date: today, payload }));
  } catch {}

  try {
    triggerBackupDownload(payload, true);
    localStorage.setItem("sonnix_last_auto_backup_date", today);
    document.getElementById("autoBackupNotice")?.classList.add("hidden");
  } catch {
    const notice = document.getElementById("autoBackupNotice");
    const txt = document.getElementById("autoBackupNoticeText");
    if (txt) txt.textContent = ` — Save sonnix-backup-${today}.json into your backup folder.`;
    notice?.classList.remove("hidden");
  }
  syncBackupMetaUI();
}

function exportLocalBackup() {
  if (!requirePiBrowserOrPrompt("export backups")) return;
  const payload = buildBackupPayload();
  triggerBackupDownload(payload, false);
  localStorage.setItem("sonnix_last_auto_backup_date", new Date().toISOString().slice(0, 10));
  syncBackupMetaUI();
}

async function restoreBackupFile(file) {
  if (!requirePiBrowserOrPrompt("restore backups")) return;
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  const out = document.getElementById("backupStatusOut");
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const tracks = Array.isArray(parsed.tracks) ? parsed.tracks : [];
    const licenses = Array.isArray(parsed.licenses) ? parsed.licenses : [];

    const res = await fetch("/api/tracks", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey },
      body: JSON.stringify({ action: "restore", tracks, licenses })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Restore failed");

    if (parsed.profile) state.profile = parsed.profile;
    if (Array.isArray(parsed.favorites)) state.favorites = parsed.favorites;
    if (Array.isArray(parsed.playlists)) state.playlists = parsed.playlists;
    if (Array.isArray(parsed.licenses)) state.licenses = parsed.licenses;
    if (Array.isArray(parsed.subscription_history)) state.subscriptionHistory = parsed.subscription_history;
    if (Array.isArray(parsed.announcements)) state.announcements = parsed.announcements;
    if (Array.isArray(parsed.custom_languages)) state.customLanguages = parsed.custom_languages;
    if (Array.isArray(parsed.custom_moods)) state.customMoods = parsed.custom_moods;
    if (parsed.pro_expires_at) state.proExpiresAt = parsed.pro_expires_at;
    saveLocal();
    await loadTracks();
    const msg = `Restored ${data.restored_tracks ?? 0} tracks & ${data.restored_licenses ?? 0} licenses to Neon.`;
    if (out) out.textContent = msg;
    showToast(msg);
  } catch (err) {
    if (out) out.textContent = `Restore error: ${err.message}`;
    openModal("Restore Failed", escHtml(err.message));
  }
}

// Announcements & New Releases Showcase
function renderAnnouncementsView() {
  const listEl = document.getElementById("announcementsList");
  const releasesEl = document.getElementById("newReleasesGrid");
  if (listEl) {
    listEl.innerHTML = (state.announcements || []).map(a => `
      <div class="glass-card">
        <div class="row-between">
          <strong>${escHtml(a.title)}</strong>
          <span class="muted">${escHtml(a.date || "")}</span>
        </div>
        <p class="muted mt-1">${escHtml(a.body)}</p>
      </div>
    `).join("") || `<p class="muted">No announcements yet.</p>`;
  }
  if (releasesEl) {
    const newest = state.tracks.slice(0, 6);
    releasesEl.innerHTML = newest.length
      ? newest.map((t, i) => trackCardHTML(t, i, newest.map(x => x.id), "New Releases")).join("")
      : `<p class="muted">No releases yet.</p>`;
  }
}

document.getElementById("addAnnouncementBtn")?.addEventListener("click", async () => {
  if (!state.founderKey) return;
  const title = await snxConfirm({ title: "New Announcement", message: "Announcement headline:", okText: "Next", inputPlaceholder: "Headline" });
  if (!title) return;
  const body = await snxConfirm({ title: "Announcement Body", message: "Details for listeners:", okText: "Publish", inputPlaceholder: "Message" });
  if (!body) return;
  state.announcements.unshift({ id: "ann_" + Date.now(), title, date: new Date().toISOString().slice(0, 10), body });
  saveLocal();
  renderAnnouncementsView();
  showToast("Announcement published");
});

// Heartbeat & Analytics
async function sendHeartbeat() {
  try {
    const res = await fetch("/api/analytics/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        track_id: state.playing ? state.currentTrackId : null,
        is_playing: state.playing,
        device_type: deviceType
      })
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data.live_count === "number") state.liveCount = data.live_count;
      if (typeof data.regions === "string" && data.regions.trim()) state.liveRegions = data.regions;
      syncLiveTopbar();
      renderAnalyticsStrip();
    }
  } catch {}
}

async function loadFullAnalytics() {
  renderAnalyticsTab();
  try {
    const res = await fetch("/api/analytics/full");
    if (!res.ok) return;
    fullAnalyticsData = await res.json();
    renderAnalyticsTab();
  } catch {}
}

function toggleAnalyticsCard(key) {
  if (expandedAnalyticsCards.has(key)) expandedAnalyticsCards.delete(key);
  else expandedAnalyticsCards.add(key);
  renderAnalyticsTab();
}

function renderAnalyticsTab() {
  const grid = document.getElementById("analyticsCardsGrid");
  if (!grid) return;

  const d = fullAnalyticsData;
  const liveCount = state.playing ? Math.max(1, state.liveCount) : (d?.live_listeners?.count ?? state.liveCount ?? 0);
  const liveCountries = d?.countries?.live || [];
  const allCountries = d?.countries?.all_time || [];
  const licTotal = d?.licenses?.total ?? state.licenses.length;
  const licIssued = d?.licenses?.issued_verified ?? 0;
  const licPi = d?.licenses?.total_pi_earned ?? 0;
  const subCount = d?.subscribers?.total ?? state.subscriptionHistory.filter(s => s.status === "Active").length;
  const subActive = d?.subscribers?.active ?? subCount;
  const dlTotal = d?.downloads?.total ?? state.tracks.reduce((s, t) => s + (t.downloads || 0), 0);
  const dlCountries = d?.downloads?.by_country || [];
  const dlRegions = d?.downloads?.by_region || [];
  const top5 = d?.downloads?.top5 || [...state.tracks].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 5);

  const rawSongsTotal = d?.songs?.total ?? state.tracks.length;
  const songsTotal = Math.max(rawSongsTotal, TOTAL_SONGS_BASELINE);
  const added = d?.songs?.added || { today: 0, week: 0, month: 0, year: 0 };
  const deleted = d?.songs?.deleted || { today: 0, week: 0, month: 0, year: 0 };
  const devLive = d?.devices?.live || { Android: 0, iOS: 0, Desktop: 0 };
  const devAll = d?.devices?.all_time || { Android: 0, iOS: 0, Desktop: 0 };
  const devTotal = d?.devices?.total_opens ?? 0;

  const pillList = (arr) => arr.length
    ? arr.map(([k, v]) => `<span class="analytics-pill">${escHtml(k)} - ${v}</span>`).join("")
    : `<span class="muted">No data yet</span>`;

  const card = (key, title, value, sub, bodyHtml) => `
    <div class="glass-card analytics-exp-card" onclick="toggleAnalyticsCard('${key}')">
      <div class="analytics-exp-top">
        <div>
          <div class="metric-label">${title}</div>
          <div class="analytics-exp-value">${value}</div>
          <div class="analytics-exp-sub">${sub}</div>
        </div>
        <span class="btn-outline-sm">${expandedAnalyticsCards.has(key) ? "Hide" : "Expand"}</span>
      </div>
      ${expandedAnalyticsCards.has(key) ? `<div class="analytics-panel" onclick="event.stopPropagation()">${bodyHtml}</div>` : ""}
    </div>
  `;

  grid.innerHTML = [
    card("live", "1. Live Listeners", `${liveCount}`, "globally active now", `
      <div class="muted">Regions: ${escHtml(d?.live_listeners?.regions_label || state.liveRegions)}</div>
      <div class="muted">All-time listens: ${d?.totals?.listens ?? state.tracks.reduce((s, t) => s + (t.listens || 0), 0)}</div>
    `),
    card("countries", "2. All Countries", `${allCountries.length}`, `Live: ${liveCountries.length} • All-time: ${allCountries.length}`, `
      <div class="muted">All-time</div>
      <div class="analytics-pill-row">${pillList(allCountries)}</div>
      <div class="muted">Live right now</div>
      <div class="analytics-pill-row">${pillList(liveCountries)}</div>
    `),
    card("licenses", "3. Total Licenses", `${licTotal}`, `Issued (verified): ${licIssued} • ${licPi} Pi`, `
      <div class="analytics-grid-2">
        <div>Issued (verified): <strong>${licIssued}</strong></div>
        <div>Demo / local: <strong>${d?.licenses?.demo_or_local ?? 0}</strong></div>
        <div>Total Pi earned: <strong>${licPi} Pi</strong></div>
      </div>
    `),
    card("subscribers", "Pi Subscribers", `${subCount}`, `Active Pro subscribers: ${subActive}`, `
      <div class="analytics-grid-2">
        <div>Total Pi Subscribers: <strong>${subCount}</strong></div>
        <div>Active (30-day): <strong>${subActive}</strong></div>
      </div>
    `),
    card("downloads", "4. Total Downloads", `${dlTotal}`, "MP3 downloads (WAV coming soon)", `
      <div class="analytics-sub-tabs">
        <button class="btn-outline-sm ${downloadSubTab === "top5" ? "active" : ""}" onclick="downloadSubTab='top5';renderAnalyticsTab()">Top 5 Songs</button>
        <button class="btn-outline-sm ${downloadSubTab === "country" ? "active" : ""}" onclick="downloadSubTab='country';renderAnalyticsTab()">By Country</button>
        <button class="btn-outline-sm ${downloadSubTab === "region" ? "active" : ""}" onclick="downloadSubTab='region';renderAnalyticsTab()">By Region</button>
      </div>
      ${
        downloadSubTab === "top5"
          ? top5.map((t, i) => `<div class="muted">#${i + 1} <strong>${escHtml(t.title)}</strong> — ${t.downloads || 0} downloads</div>`).join("") || `<div class="muted">No downloads yet</div>`
          : downloadSubTab === "country"
            ? `<div class="analytics-pill-row">${pillList(dlCountries)}</div>`
            : `<div class="analytics-pill-row">${pillList(dlRegions)}</div>`
      }
    `),
    card("songs", "5. Total Songs", `${songsTotal}`, "2027 timeline • baseline 32", `
      <div class="analytics-grid-2">
        <div><strong>Added</strong></div><div><strong>Deleted</strong></div>
        <div>Today: ${added.today}</div><div>Today: ${deleted.today}</div>
        <div>Last 7 days: ${added.week}</div><div>Last 7 days: ${deleted.week}</div>
        <div>This month: ${added.month}</div><div>This month: ${deleted.month}</div>
        <div>This year (2027): ${added.year}</div><div>This year (2027): ${deleted.year}</div>
      </div>
    `),
    card("devices", "6. All Devices", `${devTotal}`, "App opens (start to current)", `
      <div class="analytics-grid-2">
        <div><strong>All-Time Opens</strong></div><div><strong>Live Now</strong></div>
        <div>Android: ${devAll.Android || 0}</div><div>Android: ${devLive.Android || 0}</div>
        <div>iOS: ${devAll.iOS || 0}</div><div>iOS: ${devLive.iOS || 0}</div>
        <div>Desktop: ${devAll.Desktop || 0}</div><div>Desktop: ${devLive.Desktop || 0}</div>
      </div>
    `)
  ].join("");
}

async function refreshRealtimeAnalytics() {
  try {
    const res = await fetch("/api/analytics/summary");
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.live_count === "number") state.liveCount = data.live_count;
    if (typeof data.regions === "string" && data.regions.trim()) state.liveRegions = data.regions;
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
    renderAnalyticsStrip();
  } catch {}
}
function syncLiveTopbar() {
  const activeCount = state.playing ? Math.max(1, state.liveCount) : state.liveCount;
  document.getElementById("liveCount").textContent = String(activeCount);
  document.getElementById("liveRegions").textContent = activeCount > 0 ? state.liveRegions : "No active listeners";
}
function renderAnalyticsStrip() {
  const activeCount = state.playing ? Math.max(1, state.liveCount) : state.liveCount;
  const totalListens = state.tracks.reduce((sum, t) => sum + (Number(t.listens) || 0), 0);
  const totalLicenses = state.tracks.reduce((sum, t) => sum + (Number(t.downloads) || 0), 0);
  const topTrack = [...state.tracks].sort((a, b) => (b.listens || 0) - (a.listens || 0))[0];

  const elLive = document.getElementById("metricLive");
  const elListens = document.getElementById("metricListens");
  const elLicenses = document.getElementById("metricLicenses");
  const elTop = document.getElementById("metricTopTrack");
  if (elLive) elLive.textContent = String(activeCount);
  if (elListens) elListens.textContent = String(totalListens);
  if (elLicenses) elLicenses.textContent = String(totalLicenses);
  if (elTop) elTop.textContent = topTrack ? `${topTrack.title} (${topTrack.listens || 0})` : "—";
}
setInterval(() => { if (state.playing) sendHeartbeat(); }, 20000);
setInterval(refreshRealtimeAnalytics, 12000);

// Playlist Picker & Manager
function openPlaylistPicker(trackId) {
  if (!requirePiBrowserOrPrompt("save tracks to playlists")) return;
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
            <div class="muted" style="font-size:0.76rem">${pl.tracks.length} tracks</div>
          </div>
          <button class="${exists ? "btn-outline-sm" : "btn-primary btn-sm"}" onclick="toggleTrackInPicker('${escHtml(trackId)}','${escHtml(pl.id)}')">
            ${exists ? "✓ Added" : "+ Add"}
          </button>
        </div>`;
    }).join("");
  };

  window.toggleTrackInPicker = (tId, plId) => {
    if (!requirePiBrowserOrPrompt("edit playlists")) return;
    const pl = state.playlists.find(p => p.id === plId);
    if (!pl) return;
    if (pl.tracks.includes(tId)) {
      pl.tracks = pl.tracks.filter(x => x !== tId);
      showToast(`Removed from ${pl.name}`);
    } else {
      pl.tracks.push(tId);
      const tr = state.tracks.find(x => x.id === tId);
      if (tr) { tr.saves = (tr.saves || 0) + 1; persistEngage(tId, "save"); }
      showToast(`Added to ${pl.name}`);
    }
    saveLocal(); renderAll(); renderRows();
  };

  window.createPlaylistInlineFromPicker = tId => {
    if (!requirePiBrowserOrPrompt("create playlists")) return;
    const input = document.getElementById("snxInlinePlName");
    const name = input?.value.trim();
    if (!name) return showToast("Enter a playlist name");
    state.playlists.push({ id: "pl_" + Date.now(), name, tracks: [tId] });
    const tr = state.tracks.find(x => x.id === tId);
    if (tr) { tr.saves = (tr.saves || 0) + 1; persistEngage(tId, "save"); }
    saveLocal(); renderAll();
    input.value = "";
    showToast(`Created "${name}" & added track`);
    renderRows();
  };

  openModal(`Save "${t.title}"`, `
    <div id="snxPickerList" class="snx-pl-list"></div>
    <div class="snx-pl-create-inline">
      <input id="snxInlinePlName" class="snx-capsule-input" placeholder="New playlist name..." />
      <button class="btn-primary btn-sm" onclick="createPlaylistInlineFromPicker('${escHtml(trackId)}')">+ Create</button>
    </div>
  `);
  renderRows();
}

function openPlaylistManager(playlistId = null) {
  if (!requirePiBrowserOrPrompt("create or edit playlists")) return;
  normalizePlaylists();
  const existing = playlistId ? state.playlists.find(p => p.id === playlistId) : null;
  const draft = existing
    ? { id: existing.id, name: existing.name, tracks: [...existing.tracks] }
    : { id: "pl_" + Date.now(), name: "", tracks: [] };
  let query = "";

  const paintMatches = () => {
    const box = document.getElementById("snxSearchStrip");
    const countEl = document.getElementById("snxSelectedCount");
    if (countEl) countEl.textContent = `${draft.tracks.length} selected`;
    if (!box) return;
    if (!query.trim()) {
      box.innerHTML = `<p class="muted" style="padding:8px 2px">Type letters above to search songs.</p>`;
      return;
    }
    const q = query.toLowerCase();
    const matches = state.tracks.filter(t => `${t.title} ${t.id} ${t.language || ""} ${t.category || ""} ${t.mood || ""}`.toLowerCase().includes(q));
    box.innerHTML = matches.length ? matches.map(t => {
      const added = draft.tracks.includes(t.id);
      return `<div class="snx-hscroll-card"><div><div style="font-weight:700;font-size:0.88rem">${escHtml(t.title)}</div><div class="muted" style="font-size:0.74rem">${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")}</div></div><button class="${added ? "btn-outline-sm" : "btn-primary btn-sm"}" onclick="toggleDraftTrack('${escHtml(t.id)}')">${added ? "✓ Added" : "+ Add"}</button></div>`;
    }).join("") : `<p class="muted" style="padding:8px 2px">No matching songs.</p>`;
  };

  window.toggleDraftTrack = trackId => {
    if (draft.tracks.includes(trackId)) draft.tracks = draft.tracks.filter(x => x !== trackId);
    else draft.tracks.push(trackId);
    paintMatches();
  };

  openModal(existing ? "Edit Playlist" : "Create Playlist", `
    <input id="snxPlNameInput" class="snx-capsule-input" placeholder="Playlist name" value="${escHtml(draft.name)}" />
    <div class="row-between" style="margin:2px 0 0"><span class="muted">Search songs</span><span id="snxSelectedCount" class="muted">${draft.tracks.length} selected</span></div>
    <input id="snxPlSearchInput" class="snx-capsule-input" placeholder="Start typing song name or SNX ID..." />
    <div id="snxSearchStrip" class="snx-hscroll-row"></div>
    <div class="snx-modal-actions"><button id="snxCancelPlBtn" class="btn-outline-sm">Cancel</button><button id="snxSavePlBtn" class="btn-primary btn-sm">Save Playlist</button></div>
  `);

  document.getElementById("snxPlSearchInput").addEventListener("input", e => { query = e.target.value; paintMatches(); });
  paintMatches();
  document.getElementById("snxCancelPlBtn").onclick = closeModal;
  document.getElementById("snxSavePlBtn").onclick = () => {
    draft.name = (document.getElementById("snxPlNameInput")?.value || "").trim() || "Untitled Playlist";
    const idx = state.playlists.findIndex(p => p.id === draft.id);
    if (idx === -1) state.playlists.push(draft); else state.playlists[idx] = draft;
    saveLocal(); renderAll(); closeModal();
    if (state.activePlaylistId === draft.id) renderPlaylistDetail();
    showToast(`Saved "${draft.name}"`);
  };
}

function openPlaylistView(playlistId) {
  normalizePlaylists();
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl) return showToast("Playlist not found");
  state.activePlaylistId = playlistId;
  renderPlaylistDetail();
  switchView("playlist");
}

function renderPlaylistDetail() {
  const pl = state.playlists.find(p => p.id === state.activePlaylistId);
  const heroEl = document.getElementById("playlistHero");
  const listEl = document.getElementById("playlistTracksList");
  if (!pl || !heroEl || !listEl) return;
  const tracks = pl.tracks.map(id => state.tracks.find(t => t.id === id)).filter(Boolean);
  const totalSec = tracks.reduce((sum, t) => sum + (Number(t.duration_sec) || 0), 0);
  const coverTrack = tracks.find(t => t.cover_url) || tracks[0];
  heroEl.innerHTML = `<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><div class="playlist-hero-art"><img src="${escHtml(coverTrack?.cover_url || DEFAULT_COVER_URL)}" alt="${escHtml(pl.name)}" /></div><div><span class="stamp-pill">PLAYLIST</span><h2 style="font-size:1.75rem;margin:8px 0 4px">${escHtml(pl.name)}</h2><div class="muted">${tracks.length} tracks • Total ${fmtDur(totalSec)}</div></div></div>`;
  if (!tracks.length) return void (listEl.innerHTML = `<div class="glass-card"><p class="muted">No songs in this playlist yet.</p></div>`);
  const queueIds = tracks.map(t => t.id);
  listEl.innerHTML = tracks.map((t, idx) => `<div class="glass-card lb-row ${t.id === state.currentTrackId ? "playing-row" : ""}"><div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1"><span class="muted" style="width:24px;text-align:center;font-weight:700">${idx + 1}</span><div><strong>${escHtml(t.title)}</strong><div class="muted" style="font-size:0.8rem">${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")} • ${fmtDur(t.duration_sec)}</div></div></div><div class="track-actions"><button class="btn-primary btn-sm" onclick="playFromContext('${escHtml(t.id)}','${encodeURIComponent(JSON.stringify(queueIds))}','Playlist: ${escHtml(pl.name)}')">Play</button><button class="btn-outline-sm" onclick="removeTrackFromPlaylist('${escHtml(pl.id)}','${escHtml(t.id)}')">Remove</button></div></div>`).join("");
}

function removeTrackFromPlaylist(playlistId, trackId) {
  if (!requirePiBrowserOrPrompt("edit playlists")) return;
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl) return;
  pl.tracks = pl.tracks.filter(id => id !== trackId);
  saveLocal(); renderAll(); renderPlaylistDetail();
}

function playPlaylist(playlistId, shuffleFirst = false) {
  const pl = state.playlists.find(p => p.id === playlistId);
  if (!pl || !pl.tracks.length) return showToast("Playlist is empty");
  const ids = [...pl.tracks];
  if (shuffleFirst) {
    state.shuffle = true;
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    saveLocal();
  }
  playTrack(ids[0], ids, `Playlist: ${pl.name}`);
}

function toggleFavorite(id) {
  if (!requirePiBrowserOrPrompt("save favorites")) return;
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  if (state.favorites.includes(id)) {
    state.favorites = state.favorites.filter(x => x !== id);
    t.favorites = Math.max(0, (t.favorites || 0) - 1);
    persistEngage(id, "favorite_dec"); showToast("Removed from Favorites");
  } else {
    state.favorites.push(id);
    t.favorites = (t.favorites || 0) + 1;
    persistEngage(id, "favorite_inc"); showToast("Saved to Favorites");
  }
  saveLocal(); renderAll();
}
function likeTrack(id) {
  if (!requirePiBrowserOrPrompt("like tracks")) return;
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  t.likes = (t.likes || 0) + 1;
  persistEngage(id, "like"); showToast(`Liked "${t.title}"`); renderAll();
}
function shareTrack(id) {
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;
  const PI_SHARE_BASE_URL = "https://sonnix2573.pinet.com";
const url = `${PI_SHARE_BASE_URL}/?track=${encodeURIComponent(t.id)}`;
const licensePrice = Number(t.download_price_pi || 0.1).toFixed(2);
const details = `MP3 License: ${licensePrice} Pi`;

const msg = `Listen to "${t.title}" on Sonnix — AI Music & Commercial Beats on Pi Network!\n${details}\n\nPlay preview or get an MP3 commercial license: ${url}\n\nNew to Pi Network? Join with referral code ${REFERRAL_CODE}:\n${REFERRAL_LINK}`;

  openModal("Share Track + Referral", `<div class="code-box">${escHtml(msg).replace(/\n/g, "<br>")}</div><div class="snx-modal-actions"><button class="btn-primary btn-sm" id="copyShareBtn">Copy Share Message</button></div>`);
  document.getElementById("copyShareBtn").onclick = () => { navigator.clipboard?.writeText(msg); showToast("Copied share message"); };
}

async function deleteTrack(id) {
  if (!requirePiBrowserOrPrompt("delete tracks")) return;
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  const ok = await snxConfirm({ title: "Delete Track", message: `Delete <strong>${escHtml(id)}</strong> permanently?`, okText: "Delete" });
  if (!ok) return;
  const res = await fetch(`/api/tracks?id=${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-founder-key": state.founderKey } });
  const data = await res.json();
  if (!res.ok) return openModal("Delete Failed", escHtml(data.error || "Could not delete track."));
  state.tracks = state.tracks.filter(t => t.id !== id);
  if (state.currentTrackId === id) { pausePlayback(); state.currentTrackId = null; }
  showToast(`Deleted ${id}`); renderAll();
}

function openEditTrackModal(id) {
  if (!requirePiBrowserOrPrompt("edit tracks")) return;
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  const t = state.tracks.find(x => x.id === id);
  if (!t) return;

  const langs = getLangCards();
  const moods = getMoodOptions();
  const currentLang = (t.language || "Instrumental").trim();
  const currentMood = (t.mood || "Calm").trim();
  const langOptions = langs.some(l => l.toLowerCase() === currentLang.toLowerCase()) ? langs : [currentLang, ...langs];
  const moodOptions = moods.some(m => m.toLowerCase() === currentMood.toLowerCase()) ? moods : [currentMood, ...moods];

  openModal(`Edit — ${t.id}`, `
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
      <select id="edLanguage">
        ${langOptions.map(l => `<option value="${escHtml(l)}" ${l.toLowerCase() === currentLang.toLowerCase() ? "selected" : ""}>${escHtml(l)}</option>`).join("")}
        <option value="__custom__">+ Custom Language (add new)...</option>
      </select>
      <input type="text" id="edCustomLanguage" class="hidden" placeholder="Enter new language name" />
      <select id="edMood">
        ${moodOptions.map(m => `<option value="${escHtml(m)}" ${m.toLowerCase() === currentMood.toLowerCase() ? "selected" : ""}>${escHtml(m)}</option>`).join("")}
        <option value="__custom__">+ Custom Mood (add new)...</option>
      </select>
      <input type="text" id="edCustomMood" class="hidden" placeholder="Enter new mood name" />
      <input type="number" id="edBpm" value="${Number(t.bpm || 110)}" required />
      <input type="number" id="edDuration" value="${Number(t.duration_sec || 0)}" min="1" />
      <input type="number" id="edPrice" value="${Number(t.download_price_pi || 0.1)}" step="0.05" min="0.1" required />
      <label class="checkbox-row"><input type="checkbox" id="edVocals" ${t.has_vocals ? "checked" : ""} /> Contains Vocals</label>
      <textarea id="edLyrics" class="snx-input" rows="4" style="border-radius:14px" placeholder="Song lyrics...">${escHtml(t.lyrics || "")}</textarea>
      <label class="muted">Replace Cover Art:</label><input type="file" id="edCoverFile" accept="image/*" />
      <label class="muted">Replace MP3 File (optional):</label><input type="file" id="edAudioFile" accept="audio/*" />
      <div class="snx-modal-actions"><button type="submit" id="edSaveBtn" class="btn-primary btn-sm">Save (${escHtml(t.id)})</button></div>
      <div id="edStatus" class="muted"></div>
    </form>
  `);

  document.getElementById("edLanguage")?.addEventListener("change", e => {
    document.getElementById("edCustomLanguage")?.classList.toggle("hidden", e.target.value !== "__custom__");
  });
  document.getElementById("edMood")?.addEventListener("change", e => {
    document.getElementById("edCustomMood")?.classList.toggle("hidden", e.target.value !== "__custom__");
  });

  document.getElementById("editTrackForm").onsubmit = async e => {
    e.preventDefault();
    const saveBtn = document.getElementById("edSaveBtn");
    const statusEl = document.getElementById("edStatus");
    saveBtn.disabled = true;
    try {
      let coverUrl = t.cover_url || null;
      let audioUrl = t.audio_url || null;
      let masterHash = t.master_hash || null;
      const rawCover = document.getElementById("edCoverFile").files[0];
      if (rawCover) {
        const coverFile = await compressCoverImage(rawCover);
        const up = await fetch(`/api/upload?filename=${encodeURIComponent("cover-" + id + "-" + coverFile.name)}`, { method: "POST", headers: { "x-founder-key": state.founderKey }, body: coverFile });
        const upData = await up.json();
        if (!up.ok) throw new Error(upData.error || "Cover upload failed");
        coverUrl = upData.url;
      }
      const audioFile = document.getElementById("edAudioFile").files[0];
      if (audioFile) {
        masterHash = await sha256File(audioFile);
        const up = await fetch(`/api/upload?filename=${encodeURIComponent(audioFile.name)}`, { method: "POST", headers: { "x-founder-key": state.founderKey }, body: audioFile });
        const upData = await up.json();
        if (!up.ok) throw new Error(upData.error || "Audio upload failed");
        audioUrl = upData.url;
      }
      const edLangSel = document.getElementById("edLanguage").value;
      const newLang = edLangSel === "__custom__"
        ? (document.getElementById("edCustomLanguage").value.trim() || "Instrumental")
        : edLangSel;
      const edMoodSel = document.getElementById("edMood").value;
      const newMood = edMoodSel === "__custom__"
        ? (document.getElementById("edCustomMood").value.trim() || "Calm")
        : edMoodSel;

      const res = await fetch("/api/tracks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey },
        body: JSON.stringify({
          id: t.id,
          title: document.getElementById("edTitle").value.trim(),
          track_type: document.getElementById("edType").value,
          primary_section: document.getElementById("edSection").value,
          category: document.getElementById("edCategory").value.trim(),
          language: newLang,
          mood: newMood,
          bpm: Number(document.getElementById("edBpm").value),
          duration_sec: Number(document.getElementById("edDuration").value) || t.duration_sec || 0,
          download_price_pi: Math.max(0.1, Number(document.getElementById("edPrice").value)),
          has_vocals: document.getElementById("edVocals").checked,
          lyrics: document.getElementById("edLyrics").value || "",
          cover_url: coverUrl, audio_url: audioUrl, master_hash: masterHash
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      registerLanguage(newLang);
      registerMood(newMood);
      await loadTracks();
      if (state.currentTrackId === t.id && audioUrl) audioEl.src = audioUrl;
      closeModal(); showToast(`Updated ${t.id}`);
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
      saveBtn.disabled = false;
    }
  };
}

let rowCoverInput = document.getElementById("rowCoverInput");
if (!rowCoverInput) {
  rowCoverInput = document.createElement("input");
  rowCoverInput.type = "file"; rowCoverInput.accept = "image/*"; rowCoverInput.id = "rowCoverInput"; rowCoverInput.className = "hidden";
  document.body.appendChild(rowCoverInput);
}
function editTrackCover(id) {
  if (!requirePiBrowserOrPrompt("edit covers")) return;
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  state.editingCoverTrackId = id; state.editingCardKey = null;
  rowCoverInput.value = ""; rowCoverInput.click();
}
function editCategoryCardCover(cardKey, event) {
  event?.stopPropagation();
  if (!requirePiBrowserOrPrompt("edit card covers")) return;
  if (!state.founderKey) return openModal("Access Denied", "Founder Login required.");
  state.editingCardKey = cardKey; state.editingCoverTrackId = null;
  rowCoverInput.value = ""; rowCoverInput.click();
}
rowCoverInput.addEventListener("change", async e => {
  const rawFile = e.target.files[0];
  const trackId = state.editingCoverTrackId;
  const cardKey = state.editingCardKey;
  if (!rawFile || (!trackId && !cardKey)) return;
  try {
    const file = await compressCoverImage(rawFile);
    const prefix = cardKey ? `card-${cardKey}-` : `cover-${trackId}-`;
    const upRes = await fetch(`/api/upload?filename=${encodeURIComponent(prefix + file.name)}`, { method: "POST", headers: { "x-founder-key": state.founderKey }, body: file });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || "Image upload failed");
    if (cardKey) {
      state.cardCovers[cardKey] = upData.url;
      saveLocal(); renderCategoryCarousel();
    } else {
      const patchRes = await fetch("/api/tracks", { method: "PATCH", headers: { "Content-Type": "application/json", "x-founder-key": state.founderKey }, body: JSON.stringify({ id: trackId, cover_url: upData.url }) });
      if (!patchRes.ok) throw new Error("Saving cover failed");
      await loadTracks();
    }
    showToast("Cover updated");
  } catch (err) { openModal("Cover Error", escHtml(err.message)); }
  finally { state.editingCoverTrackId = null; state.editingCardKey = null; }
});

function selectLanguageCard(lang) {
  const fl = document.getElementById("filterLanguage");
  const ft = document.getElementById("filterType");
  if (fl) fl.value = lang;
  if (ft) ft.value = "all";
  switchView("explore"); renderAll();
}
function selectBgmCard() {
  const fl = document.getElementById("filterLanguage");
  const ft = document.getElementById("filterType");
  if (fl) fl.value = "all";
  if (ft) ft.value = "bgm";
  switchView("explore"); renderAll();
}

function renderCategoryCarousel() {
  const wrap = document.getElementById("homeCategoryCards");
  if (!wrap) return;
  const cards = getLangCards();
  const pageSize = 6;
  const maxOffset = Math.max(0, cards.length - pageSize);
  if (state.langOffset > maxOffset) state.langOffset = maxOffset;
  const visible = cards.slice(state.langOffset, state.langOffset + pageSize);
  const label = document.getElementById("langPageLabel");
  if (label) label.textContent = `${state.langOffset + 1}–${state.langOffset + visible.length} of ${cards.length}`;

  const isFounder = !isExternalReadOnly && Boolean(state.founderKey);
  const langHTML = visible.map((lang, i) => {
    const count = state.tracks.filter(t => (t.language || "Instrumental").toLowerCase() === lang.toLowerCase()).length;
    const cardKey = `lang:${lang}`;
    const customImg = state.cardCovers[cardKey];
    const coverStyle = customImg ? `background:url('${escHtml(customImg)}') center/cover no-repeat` : `background:${GRADS[(state.langOffset + i) % GRADS.length]}`;
    return `<div class="glass-card category-card" onclick="selectLanguageCard('${escHtml(lang)}')"><div class="track-cover" style="height:82px;${coverStyle}"><span class="stamp-pill">${escHtml(lang)}</span><span>${count}</span></div><div class="row-between" style="margin:8px 0 2px"><div class="track-title">${escHtml(lang)} Music</div>${isFounder ? `<button class="btn-outline-sm" onclick="editCategoryCardCover('${escHtml(cardKey)}', event)">${customImg ? "Replace" : "+ Img"}</button>` : ""}</div><div class="track-meta">Tap to browse ${escHtml(lang)}</div></div>`;
  }).join("");

  const bgmCount = state.tracks.filter(t => t.track_type === "bgm").length;
  const bgmKey = "bgm:scores";
  const bgmImg = state.cardCovers[bgmKey];
  const bgmStyle = bgmImg ? `background:url('${escHtml(bgmImg)}') center/cover no-repeat` : `background:linear-gradient(135deg,#0f172a,#00f0ff)`;
  wrap.innerHTML = langHTML + `<div class="glass-card category-card" onclick="selectBgmCard()"><div class="track-cover" style="height:82px;${bgmStyle}"><span class="stamp-pill">BGM</span><span>${bgmCount}</span></div><div class="row-between" style="margin:8px 0 2px"><div class="track-title">BGM & Scores</div>${isFounder ? `<button class="btn-outline-sm" onclick="editCategoryCardCover('${escHtml(bgmKey)}', event)">${bgmImg ? "Replace" : "+ Img"}</button>` : ""}</div><div class="track-meta">Background music</div></div>`;
}

function getFilteredExploreTracks() {
  const rawQ = document.getElementById("searchInput").value.trim().toLowerCase();
  const q = rawQ.replace(/\s*bpm\s*/gi, " ").trim();
  const bpmMatch = rawQ.match(/\b(\d{2,3})\s*(?:bpm)?\b/i);
  const targetBpm = bpmMatch ? Number(bpmMatch[1]) : null;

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
    const bpmNum = Number(t.bpm);

    if (rawQ) {
      const hay = `${t.id || ""} ${t.title || ""} ${t.category || ""} ${t.mood || ""} ${lang} ${tType} ${t.bpm ?? ""} ${t.bpm ?? ""} bpm ${t.lyrics || ""}`.toLowerCase();
      const textMatch = q ? hay.includes(q) : true;
      const numericBpmMatch = targetBpm !== null && Number.isFinite(bpmNum) && bpmNum === targetBpm;
      if (!textMatch && !numericBpmMatch) return false;
    }

    if (fType !== "all" && tType !== fType) return false;
    if (fCat !== "all" && (t.category || "") !== fCat) return false;
    if (fl !== "all" && lang.toLowerCase() !== fl.toLowerCase()) return false;
    if (fv === "vocals" && !t.has_vocals) return false;
    if (fv === "instrumental" && t.has_vocals) return false;
    if (fm !== "all" && (t.mood || "").toLowerCase() !== fm.toLowerCase()) return false;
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
  const inCart = state.cartTrackIds.includes(t.id);
  const typeLabel = t.track_type === "beat_sample" ? "Beat" : (t.track_type === "bgm" ? "BGM" : "Song");
  const qAttr = queueIds ? encodeURIComponent(JSON.stringify(queueIds)) : "";
  const coverSrc = t.cover_url || DEFAULT_COVER_URL;
  const coverHTML = `<div style="position:relative"><img src="${escHtml(coverSrc)}" class="cover-img" alt="${escHtml(t.title)}" /><div style="position:absolute;bottom:8px;left:8px;right:8px;display:flex;justify-content:space-between;font-size:0.72rem;font-weight:700"><span class="stamp-pill">${escHtml(t.id)} • ${typeLabel}</span><span class="stamp-pill">${fmtDur(t.duration_sec)}</span></div></div>`;

  return `
    <div class="glass-card track-card ${t.id === state.currentTrackId ? "playing" : ""}">
      ${coverHTML}
      <div class="track-title">${escHtml(t.title)}</div>
      <div class="track-meta">${escHtml(t.category)} • ${escHtml(t.language || "Instrumental")} • ${escHtml(t.mood)} • ${t.bpm} BPM</div>
      <div class="track-metrics"><span>▶ ${t.listens || 0}</span><span>👍 ${t.likes || 0}</span><span>♥ ${t.favorites || 0}</span><span>＋ ${t.saves || 0}</span><span>⬇ ${t.downloads || 0}</span></div>
      <div class="track-actions">
        <button class="btn-primary btn-sm" onclick="playFromContext('${escHtml(t.id)}','${qAttr}','${escHtml(queueLabel)}')">Play</button>
        <button class="btn-outline-sm" onclick="likeTrack('${escHtml(t.id)}')">Like</button>
        <button class="btn-outline-sm" onclick="toggleFavorite('${escHtml(t.id)}')">${fav ? "♥ Saved" : "♡ Fav"}</button>
        <button class="btn-outline-sm" onclick="openPlaylistPicker('${escHtml(t.id)}')">+ List</button>
        <button class="btn-outline-sm" onclick="openLyricsModal('${escHtml(t.id)}')">Lyrics</button>
        <button class="btn-outline-sm" onclick="shareTrack('${escHtml(t.id)}')">Share</button>
        <button class="${inCart ? "btn-primary btn-sm" : "btn-outline-sm"}" onclick="addToCheckoutCart('${escHtml(t.id)}', false)">${inCart ? "✓ In Cart" : `+ Cart (${Number(t.download_price_pi)} Pi)`}</button>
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
    state.tracks.forEach(t => {
      if (t.language) registerLanguage(t.language);
      if (t.mood) registerMood(t.mood);
    });
    syncCategoryFilter();
    if (!state.queueIds.length && state.tracks.length) state.queueIds = state.tracks.map(t => t.id);
    if (state.currentTrackId) {
      const cur = getCurrentTrack();
      if (cur?.audio_url && !audioEl.src) audioEl.src = cur.audio_url;
    }
  } catch (err) { console.error(err); }
  renderAll(); syncPlayerUI(); renderQueueDrawer();
  runDailyAutoBackupIfNeeded();
}

function renderAll() {
  syncModeBadges();
  syncCartBadges();
  syncBackupMetaUI();
  renderCategoryCarousel(); syncLiveTopbar(); renderAnalyticsStrip();

  const homeLabel = state.section === "all" ? "Home • All Tracks" : `Home • ${state.section}`;
  const homeFiltered = state.section === "all" ? state.tracks : state.tracks.filter(t => t.primary_section === state.section);
  document.getElementById("homeTracks").innerHTML = homeFiltered.length
    ? homeFiltered.map((t, i) => trackCardHTML(t, i, homeFiltered.map(x => x.id), homeLabel)).join("")
    : `<p class="muted">No tracks uploaded yet.</p>`;

  const explored = getFilteredExploreTracks();
  const flVal = document.getElementById("filterLanguage").value;
  document.getElementById("exploreTracks").innerHTML = explored.map((t, i) => trackCardHTML(t, i, explored.map(x => x.id), flVal !== "all" ? `Explore • ${flVal}` : "Explore Catalog")).join("") || `<p class="muted">No tracks match those filters.</p>`;

  const ranked = [...state.tracks].sort((a, b) => (b[state.chartSort] || 0) - (a[state.chartSort] || 0));
  document.getElementById("leaderboardList").innerHTML = ranked.map((t, i) => `<div class="glass-card lb-row"><div><strong>#${i + 1} ${escHtml(t.title)}</strong> <span class="muted">• ${escHtml(t.id)} • ${escHtml(t.language || "Instrumental")}</span></div><div class="track-metrics"><span>${state.chartSort}: <strong>${t[state.chartSort] || 0}</strong></span><button class="btn-primary btn-sm" onclick="playFromContext('${escHtml(t.id)}','${encodeURIComponent(JSON.stringify(ranked.map(x => x.id)))}','Charts • ${state.chartSort}')">Play</button></div></div>`).join("") || `<p class="muted">No tracks yet.</p>`;

  document.getElementById("adminTracksList").innerHTML = state.tracks.map(t => `<div class="glass-card lb-row"><div><strong>${escHtml(t.id)} — ${escHtml(t.title)}</strong> <span class="muted">• ${escHtml(t.language || "Instrumental")} • ${t.lyrics ? "Lyrics ✓" : "No Lyrics"} • ${fmtDur(t.duration_sec)} • ${t.download_price_pi} Pi</span></div><div class="track-actions"><button class="btn-primary btn-sm" onclick="playTrack('${escHtml(t.id)}')">Play</button><button class="btn-outline-sm" onclick="openEditTrackModal('${escHtml(t.id)}')">Edit</button><button class="btn-outline-sm" onclick="editTrackCover('${escHtml(t.id)}')">${t.cover_url ? "Change Cover" : "+ Cover"}</button><button class="btn-outline-sm" style="border-color:#ef4444;color:#f87171" onclick="deleteTrack('${escHtml(t.id)}')">Delete</button></div></div>`).join("") || `<p class="muted">No tracks in Neon yet.</p>`;

  const favTracks = state.tracks.filter(t => state.favorites.includes(t.id));
  document.getElementById("favoritesList").innerHTML = favTracks.map((t, i) => trackCardHTML(t, i, favTracks.map(x => x.id), "Favorites")).join("") || `<p class="muted">No favorites yet.</p>`;
  document.getElementById("playlistsContainer").innerHTML = state.playlists.map(pl => {
    const firstCover = pl.tracks.map(id => state.tracks.find(t => t.id === id)?.cover_url).find(Boolean) || DEFAULT_COVER_URL;
    return `<div class="glass-card playlist-card" onclick="openPlaylistView('${escHtml(pl.id)}')"><div class="playlist-card-art"><img src="${escHtml(firstCover)}" alt="${escHtml(pl.name)}" /></div><strong>${escHtml(pl.name)}</strong><p class="muted">${pl.tracks.length} tracks</p><div class="track-actions mt-1" onclick="event.stopPropagation()"><button class="btn-primary btn-sm" onclick="playPlaylist('${escHtml(pl.id)}')">Play All</button><button class="btn-outline-sm" onclick="openPlaylistManager('${escHtml(pl.id)}')">Edit / Add Songs</button></div></div>`;
  }).join("");

  const proTag = hasProAccess() ? (isFounderProUser() ? " • FOUNDER PRO" : " • PRO") : "";
  document.getElementById("userStatus").textContent = `${state.profile.displayName || "Shiva@shivaguru87"}${proTag}`;
  document.getElementById("toggleProBtn").textContent = isExternalReadOnly ? "Pi Browser Only" : (hasProAccess() ? (isFounderProUser() ? "Founder Pro" : "Pro Active") : "Enable Pro");

  renderProfileView();
  renderCheckoutView();
  if (document.getElementById("view-announcements")?.classList.contains("active")) renderAnnouncementsView();
  if (state.activePlaylistId && document.getElementById("view-playlist")?.classList.contains("active")) renderPlaylistDetail();
  if (document.getElementById("view-analytics")?.classList.contains("active")) renderAnalyticsTab();
}

document.getElementById("langPrevBtn")?.addEventListener("click", () => { state.langOffset = Math.max(0, state.langOffset - 6); renderCategoryCarousel(); });
document.getElementById("langNextBtn")?.addEventListener("click", () => { state.langOffset = Math.min(Math.max(0, getLangCards().length - 6), state.langOffset + 6); renderCategoryCarousel(); });
document.getElementById("admLanguage").addEventListener("change", e => document.getElementById("admCustomLanguage").classList.toggle("hidden", e.target.value !== "__custom__"));
document.getElementById("admFile").addEventListener("change", e => {
  const file = e.target.files[0]; if (!file) return;
  const tmp = new Audio(URL.createObjectURL(file));
  tmp.addEventListener("loadedmetadata", () => { if (tmp.duration && Number.isFinite(tmp.duration)) document.getElementById("admDuration").value = Math.round(tmp.duration); });
});

document.getElementById("adminForm").onsubmit = async e => {
  e.preventDefault();
  if (!requirePiBrowserOrPrompt("publish tracks")) return;
  if (!state.founderKey) return openModal("Access Denied", "Please sign in with Founder Login first.");
  const btn = document.getElementById("admSubmitBtn");
  const out = document.getElementById("adminHashOut");
  const file = document.getElementById("admFile").files[0];
  const rawCoverFile = document.getElementById("admCover")?.files?.[0] || null;
  if (!file) return;
  const langSel = document.getElementById("admLanguage").value;
  const language = langSel === "__custom__" ? (document.getElementById("admCustomLanguage").value.trim() || "Other") : langSel;
  const moodSel = document.getElementById("admMood").value;
  const mood = moodSel === "__custom__" ? (document.getElementById("admCustomMood").value.trim() || "Calm") : moodSel;
  btn.disabled = true; btn.textContent = "Uploading...";
  out.textContent = "Calculating SHA-256 hash & uploading...";
  try {
    const hash = await sha256File(file);
    const upRes = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, { method: "POST", headers: { "x-founder-key": state.founderKey }, body: file });
    const upData = await upRes.json();
    if (!upRes.ok) throw new Error(upData.error || "Audio upload failed");
    let coverUrl = null;
    if (rawCoverFile) {
      const coverFile = await compressCoverImage(rawCoverFile);
      const covRes = await fetch(`/api/upload?filename=${encodeURIComponent("cover-" + coverFile.name)}`, { method: "POST", headers: { "x-founder-key": state.founderKey }, body: coverFile });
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
        mood,
        bpm: Number(document.getElementById("admBpm").value),
        duration_sec: Number(document.getElementById("admDuration").value) || 0,
        download_price_pi: Math.max(0.1, Number(document.getElementById("admPrice").value)),
        has_vocals: document.getElementById("admVocals").checked,
        lyrics: document.getElementById("admLyrics")?.value || "",
        audio_url: upData.url, cover_url: coverUrl, master_hash: hash
      })
    });
    const saveData = await saveRes.json();
    if (!saveRes.ok) throw new Error(saveData.error || "Saving failed");
    registerLanguage(language);
    registerMood(mood);
    out.textContent = `Published ${saveData.track.id} (${saveData.track.title})`;
    e.target.reset();
    document.getElementById("admCustomLanguage").classList.add("hidden");
    document.getElementById("admCustomMood")?.classList.add("hidden");
    await loadTracks(); showToast(`Published ${saveData.track.id}`);
  } catch (err) { out.textContent = `Error: ${err.message}`; }
  finally { btn.disabled = false; btn.textContent = "Upload & Publish Track"; }
};

document.getElementById("exportBackupBtn")?.addEventListener("click", exportLocalBackup);
document.getElementById("autoBackupNowBtn")?.addEventListener("click", () => {
  triggerBackupDownload(buildBackupPayload(), false);
  localStorage.setItem("sonnix_last_auto_backup_date", new Date().toISOString().slice(0, 10));
  document.getElementById("autoBackupNotice")?.classList.add("hidden");
  syncBackupMetaUI();
});
document.getElementById("importBackupBtn")?.addEventListener("click", () => {
  if (!requirePiBrowserOrPrompt("restore backups")) return;
  const inp = document.getElementById("backupFileInput");
  if (inp) { inp.value = ""; inp.click(); }
});
document.getElementById("backupFileInput")?.addEventListener("change", e => {
  const file = e.target.files?.[0];
  if (file) restoreBackupFile(file);
});

document.querySelectorAll(".nav-btn").forEach(btn => btn.onclick = () => {
  if (btn.dataset.view === "admin" && !state.founderKey) return openModal("Access Denied", "Founder Login required.");
  switchView(btn.dataset.view);
  if (btn.dataset.view === "analytics") loadFullAnalytics();
});
document.getElementById("refreshAnalyticsBtn")?.addEventListener("click", () => { loadFullAnalytics(); showToast("Analytics refreshed"); });
document.querySelectorAll(".hero .pill").forEach(p => p.onclick = () => {
  document.querySelectorAll(".hero .pill").forEach(x => x.classList.remove("active"));
  p.classList.add("active"); state.section = p.dataset.section; renderAll();
});
document.querySelectorAll("#chartTabs .pill").forEach(p => p.onclick = () => {
  document.querySelectorAll("#chartTabs .pill").forEach(x => x.classList.remove("active"));
  p.classList.add("active"); state.chartSort = p.dataset.sort; renderAll();
});
document.getElementById("searchInput").addEventListener("input", renderAll);
["filterType", "filterCategory", "filterLanguage", "filterVocals", "filterMood", "filterDuration", "filterTempo"].forEach(id => document.getElementById(id)?.addEventListener("change", renderAll));
document.getElementById("mpPrevBtn").onclick = prevTrack;
document.getElementById("mpPlayBtn").onclick = () => state.playing ? pausePlayback() : playTrack(state.currentTrackId || state.tracks[0]?.id);
document.getElementById("mpNextBtn").onclick = () => nextTrack(false);
document.getElementById("mpShareBtn").onclick = () => state.tracks.length && shareTrack(state.currentTrackId || state.tracks[0].id);
document.getElementById("mpCartBtn").onclick = () => switchView("subscribe");
document.getElementById("toggleProBtn").onclick = () => {
  if (!requirePiBrowserOrPrompt("manage Sonnix Pro")) return;
  switchView("subscribe");
};
document.getElementById("subscribeBtn").onclick = activateSubscription;
document.getElementById("clearCartBtn").onclick = () => {
  if (!requirePiBrowserOrPrompt("clear cart")) return;
  state.cartTrackIds = []; saveLocal(); syncCartBadges(); renderCheckoutView(); showToast("Cart cleared");
};
document.getElementById("checkoutBuyBtn").onclick = completeCheckoutPurchase;
document.getElementById("editProfileBtn").onclick = openEditProfileModal;
document.getElementById("goCheckoutFromProfileBtn").onclick = () => switchView("subscribe");
document.getElementById("createPlaylistBtn").onclick = () => openPlaylistManager(null);
document.getElementById("playlistBackBtn")?.addEventListener("click", () => switchView("library"));
document.getElementById("playlistPlayAllBtn")?.addEventListener("click", () => state.activePlaylistId && playPlaylist(state.activePlaylistId, false));
document.getElementById("playlistShuffleBtn")?.addEventListener("click", () => state.activePlaylistId && playPlaylist(state.activePlaylistId, true));
document.getElementById("playlistEditBtn")?.addEventListener("click", () => state.activePlaylistId && openPlaylistManager(state.activePlaylistId));
document.getElementById("shareProfileBtn").onclick = () => state.tracks.length && shareTrack(state.tracks[0].id);
document.getElementById("verifyBtn").onclick = () => {
  const q = document.getElementById("verifyInput").value.trim().toUpperCase();
  const out = document.getElementById("verifyResult");
  const track = state.tracks.find(t => t.id === q);
  const lic = state.licenses.find(l => l.code === q);
  out.classList.remove("hidden");
  if (lic) out.innerHTML = `<strong>✔ Verified Commercial License</strong><br>Track: ${escHtml(lic.title)} (${escHtml(lic.trackId)})<br>Memo: <code>${escHtml(lic.memo)}</code>`;
  else if (track) out.innerHTML = `<strong>✔ Verified Founder-Stamped AI Track</strong><br>${escHtml(track.title)} (${escHtml(track.id)})<br>Hash: <code>${escHtml(track.master_hash)}</code>`;
  else out.innerHTML = `<strong>No match found.</strong>`;
};

initPiSdk();
syncLanguageSelects();
syncMoodSelects();
syncFounderUI(); syncPlayerUI(); renderAnalyticsStrip();
loadTracks().then(() => { sendHeartbeat(); refreshRealtimeAnalytics(); });
