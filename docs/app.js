"use strict";
const RAW = "https://raw.githubusercontent.com/benjamimdom06-maker/public-m3u-playlists-gitchannels/main/data/";
const $ = (s) => document.querySelector(s);
const video = $("#video"), statusEl = $("#status");

let playlists = [], lusofonos = new Set(), outros = new Set();
let activeFilter = "lusofonos", playlistShown = 60;
let channels = [], channelShown = 200, currentStream = "";
let hls = null;
const favs = new Set(JSON.parse(localStorage.getItem("gitchannels-favs") || "[]"));

function setStatus(msg, kind = "") {
  statusEl.textContent = msg;
  statusEl.className = "status " + kind;
}
function initials(name) {
  const words = String(name || "?").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase();
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function isHttp(u) { try { const p = new URL(u); return p.protocol === "http:" || p.protocol === "https:"; } catch { return false; } }

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift();
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

async function loadIndex() {
  try {
    const [geral, luso, out] = await Promise.all([
      fetch(RAW + "aprovados_geral.csv").then(r => r.text()),
      fetch(RAW + "lusofonos_africa.csv").then(r => r.text()),
      fetch(RAW + "outros_repositorios.csv").then(r => r.text()),
    ]);
    playlists = parseCSV(geral);
    lusofonos = new Set(parseCSV(luso).map(r => r.URL));
    outros = new Set(parseCSV(out).map(r => r.URL));
    $("#stat-playlists").textContent = playlists.length.toLocaleString("pt-PT");
    $("#data-note").textContent = "Índice carregado do repositório Gitchannels.";
    renderPlaylists();
  } catch (e) {
    $("#data-note").textContent = "Não consegui carregar o índice. Verifica a ligação e recarrega a página — o teste de link colado continua a funcionar.";
  }
}

/* ---------- Playlists ---------- */
function filteredPlaylists() {
  const q = $("#playlist-search").value.trim().toLowerCase();
  return playlists.filter(p => {
    if (activeFilter === "lusofonos" && !lusofonos.has(p.URL)) return false;
    if (activeFilter === "outros" && !outros.has(p.URL)) return false;
    if (activeFilter === "fta" && !/Pública|FTA|Oficial/i.test(p["Nível de Confiança"] || "")) return false;
    if (!q) return true;
    const hay = [p.URL, p["Repositório / Origem"], p.Categoria, p["Caminho no Repo"]].join(" ").toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  });
}
function playlistLabel(p) {
  const path = (p["Caminho no Repo"] || "").replace(/\.(m3u8?|txt)$/i, "");
  const file = decodeURIComponent((p.URL.split("/").pop() || "").replace(/\.(m3u8?|gz)$/i, ""));
  return (p.Categoria && !/iptv-org \(gh-pages\)/i.test(p.Categoria) ? p.Categoria + " · " : "") + (path || file);
}
const FILTER_TITLES = { lusofonos: "Playlists em português & África", all: "Todas as playlists", fta: "Playlists públicas / FTA / oficiais", outros: "Playlists de outros repositórios" };
function renderPlaylists() {
  $("#playlists-title").textContent = FILTER_TITLES[activeFilter] || "Playlists";
  const list = filteredPlaylists();
  $("#playlist-count").textContent = list.length.toLocaleString("pt-PT");
  const ul = $("#playlist-list"); ul.innerHTML = "";
  for (const p of list.slice(0, playlistShown)) {
    const li = document.createElement("li");
    const fta = /Pública|FTA|Oficial/i.test(p["Nível de Confiança"] || "");
    li.innerHTML =
      `<div class="pl-title">${esc(playlistLabel(p))}</div>
       <div class="pl-meta"><span class="tag${fta ? " fta" : ""}">${fta ? "Pública/FTA" : "Comunitária"}</span>` +
       `${esc(p["Repositório / Origem"])} · ${esc(p["Canais / Entradas"])} entradas · ${esc(p["Streams HTTPS"])} HTTPS</div>
       <div class="pl-actions">
         <button class="btn small solid" data-open>Abrir e assistir</button>
         <button class="btn small outline" data-copy>Copiar link</button>
         <a class="btn small outline" href="${esc(p.URL)}" target="_blank" rel="noopener">Original</a>
       </div>`;
    li.querySelector("[data-open]").onclick = () => loadPlaylist(p.URL, playlistLabel(p));
    li.querySelector("[data-copy]").onclick = (e) => copyText(p.URL, e.target);
    ul.appendChild(li);
  }
  $("#more-playlists").hidden = list.length <= playlistShown;
}
async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); if (btn) { const t = btn.textContent; btn.textContent = "Copiado"; setTimeout(() => btn.textContent = t, 1500); } }
  catch { prompt("Copia o link:", text); }
}

/* ---------- M3U ---------- */
function parseM3U(text, baseUrl) {
  const out = []; let info = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const attrs = {};
      for (const m of line.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1].toLowerCase()] = m[2];
      info = { name: line.slice(line.lastIndexOf(",") + 1).trim() || "Canal sem nome",
               group: attrs["group-title"] || "", logo: attrs["tvg-logo"] || "" };
    } else if (!line.startsWith("#")) {
      let url = line;
      try { url = new URL(line, baseUrl).href; } catch { /* mantém */ }
      if (isHttp(url)) out.push({ ...(info || { name: url.split("/").pop(), group: "", logo: "" }), url });
      info = null;
    }
  }
  return out;
}

async function loadPlaylist(url, label) {
  if (!isHttp(url)) { setStatus("Link inválido — tem de começar por http:// ou https://", "err"); return; }
  setStatus("A testar a playlist…");
  const t0 = performance.now();
  let text;
  try {
    const r = await fetch(url, { redirect: "follow" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    text = await r.text();
  } catch (e) {
    // Pode ser um stream direto que o fetch não lê (CORS) — tenta tocar.
    if (/\.m3u8(\?|$)/i.test(url)) { playStream(url, label || "Stream direto"); return; }
    setStatus("Não consegui ler essa playlist no navegador (" + e.message + "). Pode ser bloqueio CORS do servidor — o link pode funcionar no VLC. Copia-o e testa lá.", "err");
    return;
  }
  const ms = Math.round(performance.now() - t0);
  const parsed = parseM3U(text, url);
  const isHlsManifest = /#EXTM3U/.test(text) && !/#EXTINF/.test(text);
  if (isHlsManifest || parsed.length === 0) {
    if (/\.m3u8(\?|$)/i.test(url) || isHlsManifest) { playStream(url, label || "Stream direto"); return; }
    setStatus("O link respondeu (" + ms + " ms) mas não contém canais M3U reconhecíveis.", "warn");
    return;
  }
  channels = parsed; channelShown = 200;
  const httpsCount = channels.filter(c => c.url.startsWith("https:")).length;
  setStatus(`Playlist válida: ${channels.length} canais (${httpsCount} em HTTPS), respondeu em ${ms} ms.`, "ok");
  $("#now-title").textContent = label || "Playlist carregada";
  $("#now-sub").textContent = url;
  buildGroups(); renderChannels();
  $("#channels-panel").hidden = false;
  document.querySelector(".player-card").scrollIntoView({ behavior: "smooth", block: "start" });
  const first = channels.find(c => c.url.startsWith("https:")) || channels[0];
  if (first) playChannel(first);
}

function buildGroups() {
  const sel = $("#group-filter");
  const groups = [...new Set(channels.map(c => c.group).filter(Boolean))].sort();
  sel.innerHTML = '<option value="">Todos os grupos</option>' + groups.map(g => `<option>${esc(g)}</option>`).join("");
}
function filteredChannels() {
  const q = $("#channel-search").value.trim().toLowerCase();
  const g = $("#group-filter").value;
  return channels.filter(c =>
    (!$("#only-https").checked || c.url.startsWith("https:")) &&
    (!$("#only-favs").checked || favs.has(c.url)) &&
    (!g || c.group === g) &&
    (!q || (c.name + " " + c.group).toLowerCase().includes(q)));
}
function renderChannels() {
  const list = filteredChannels();
  $("#channel-count").textContent = list.length.toLocaleString("pt-PT");
  const ul = $("#channel-list"); ul.innerHTML = "";
  for (const c of list.slice(0, channelShown)) {
    const li = document.createElement("li");
    if (c.url === currentStream) li.className = "playing";
    li.innerHTML =
      (c.logo && isHttp(c.logo)
        ? `<img src="${esc(c.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=no-logo>${esc(initials(c.name))}</span>'">`
        : `<span class="no-logo">${esc(initials(c.name))}</span>`) +
      `<div><div class="ch-name">${esc(c.name)}</div>
       <div class="ch-meta">${esc(c.group || "Sem grupo")} · ${c.url.startsWith("https:") ? "HTTPS" : "HTTP"}</div></div>
       <button class="fav${favs.has(c.url) ? " on" : ""}" title="Favorito" aria-label="Favorito">${favs.has(c.url) ? "★" : "☆"}</button>`;
    li.onclick = () => playChannel(c);
    li.querySelector(".fav").onclick = (e) => {
      e.stopPropagation();
      favs.has(c.url) ? favs.delete(c.url) : favs.add(c.url);
      localStorage.setItem("gitchannels-favs", JSON.stringify([...favs]));
      renderChannels();
    };
    ul.appendChild(li);
  }
  $("#more-channels").hidden = list.length <= channelShown;
}

/* ---------- Player ---------- */
function playChannel(c) {
  $("#now-title").textContent = c.name;
  $("#now-sub").textContent = c.url;
  playStream(c.url, c.name);
  renderChannels();
}

/* ---------- Qualidade ---------- */
const qualitySelect = $("#quality-select"), qualityNote = $("#quality-note");
function resetQuality(note) {
  qualitySelect.innerHTML = '<option value="-1">Automática</option>';
  qualitySelect.value = "-1";
  qualitySelect.disabled = true;
  qualityNote.textContent = note || "A qualidade pode ser alterada quando o canal oferece várias resoluções.";
}
function setupQuality() {
  if (!hls || !hls.levels || hls.levels.length < 2) {
    resetQuality("Este canal só oferece uma qualidade — nada para alterar.");
    return;
  }
  const seen = new Map();
  hls.levels.forEach((lv, i) => {
    const label = lv.height ? lv.height + "p" : Math.round((lv.bitrate || 0) / 1000) + " kbps";
    if (!seen.has(label) || (lv.bitrate || 0) > (hls.levels[seen.get(label)].bitrate || 0)) seen.set(label, i);
  });
  const opts = [...seen.entries()].sort((a, b) =>
    (hls.levels[b[1]].height || 0) - (hls.levels[a[1]].height || 0));
  qualitySelect.innerHTML = '<option value="-1">Automática (recomendado)</option>' +
    opts.map(([label, i]) => `<option value="${i}">${label}</option>`).join("");
  qualitySelect.value = "-1";
  qualitySelect.disabled = false;
  qualityNote.textContent = "Este canal oferece " + opts.length + " qualidades. Em ligação fraca, escolhe uma mais baixa para não parar.";
}
qualitySelect.addEventListener("change", () => {
  if (!hls) return;
  const v = parseInt(qualitySelect.value, 10);
  hls.currentLevel = v; // -1 = automática
  if (v >= 0 && hls.levels[v]) {
    const lv = hls.levels[v];
    qualityNote.textContent = "Qualidade fixa em " + (lv.height ? lv.height + "p" : Math.round((lv.bitrate || 0) / 1000) + " kbps") + ". Volta a Automática para o leitor decidir pela ligação.";
  } else {
    qualityNote.textContent = "Qualidade automática: o leitor ajusta à velocidade da ligação.";
  }
});

function playStream(url, title) {
  currentStream = url;
  $("#copy-stream").hidden = false;
  resetQuality();
  if (hls) { hls.destroy(); hls = null; }
  video.removeAttribute("src"); video.load();
  if (url.startsWith("http:") && location.protocol === "https:") {
    setStatus("Este canal é HTTP e o navegador bloqueia-o num site HTTPS. Copia o link e abre no VLC, ou escolhe um canal HTTPS.", "warn");
    return;
  }
  setStatus("A ligar ao canal…");
  const tryPlay = () => video.play().catch(() => {
    video.muted = true;
    video.play().then(() => setStatus("A tocar sem som (o navegador bloqueou o autoplay com som) — carrega no altifalante do player.", "warn"))
      .catch(() => setStatus("Carrega no play do player para começar.", "warn"));
  });
  if (/\.m3u8(\?|$)/i.test(url) && window.Hls && Hls.isSupported()) {
    hls = new Hls({ enableWorker: true });
    hls.loadSource(url); hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, () => { setupQuality(); tryPlay(); });
    hls.on(Hls.Events.ERROR, (_, data) => {
      if (data.fatal) setStatus("Este stream não tocou no navegador (" + data.details + "). Causas comuns: CORS, proteção geográfica, token expirado ou canal offline. Pode funcionar no VLC com o link copiado.", "err");
    });
  } else {
    if (/\.m3u8(\?|$)/i.test(url))
      resetQuality("Neste navegador (Safari/iPhone) a qualidade é automática e não pode ser fixada manualmente.");
    video.src = url; tryPlay();
  }
  video.onplaying = () => setStatus("A assistir: " + (title || url), "ok");
  video.onerror = () => { if (video.src) setStatus("Erro ao tocar este canal no navegador. Tenta outro canal ou copia o link para o VLC.", "err"); };
}

/* ---------- Eventos ---------- */
$("#testar").addEventListener("submit", (e) => {
  e.preventDefault();
  const url = $("#custom-url").value.trim();
  if (url) loadPlaylist(url, "Link testado");
});
document.querySelectorAll("[data-example]").forEach(b =>
  b.addEventListener("click", () => { $("#custom-url").value = b.dataset.example; loadPlaylist(b.dataset.example, b.textContent.trim()); }));
document.querySelectorAll(".filter").forEach(ch => ch.addEventListener("click", () => {
  document.querySelectorAll(".filter").forEach(c => c.classList.remove("active"));
  ch.classList.add("active"); activeFilter = ch.dataset.filter; playlistShown = 60; renderPlaylists();
}));

$("#advanced-toggle").addEventListener("click", () => {
  const panel = $("#advanced-panel"), btn = $("#advanced-toggle");
  const open = panel.hidden;
  panel.hidden = !open;
  $("#channel-tools").hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  btn.textContent = open ? "Fechar pesquisa avançada" : "Pesquisa avançada";
});
$("#playlist-search").addEventListener("input", () => { playlistShown = 60; renderPlaylists(); });
$("#more-playlists").addEventListener("click", () => { playlistShown += 60; renderPlaylists(); });
$("#channel-search").addEventListener("input", () => { channelShown = 200; renderChannels(); });
$("#group-filter").addEventListener("change", renderChannels);
$("#only-https").addEventListener("change", renderChannels);
$("#only-favs").addEventListener("change", renderChannels);
$("#more-channels").addEventListener("click", () => { channelShown += 200; renderChannels(); });
$("#copy-stream").addEventListener("click", (e) => copyText(currentStream, e.target));

loadIndex();
