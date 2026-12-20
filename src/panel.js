// The side panel: the web UI of the Coddy server the extension is connected
// to, in a frame, under a strip of the extension's own - the tab you look at
// with its sharing toggle, and the settings. Opened on a tab a chat of the
// server holds, the web UI shows that chat, its turn live; the chat's name in
// the strip opens it again later, and so does coming to the tab when the
// setting asks for it. The connection and Disconnect
// are on the settings page, Stop on the page Coddy works in. A turn sent from the web UI
// takes the tab you look at into its chat's tab group first. The same page is
// Chrome's side panel, Firefox's sidebar and, in Yandex Browser, a window of
// its own beside the browser's, which names that window in its address.
import { api, capabilities } from "./platform.js";
import { request, el, showError } from "./ui.js";
import { approvalCard } from "./cards.js";
import { chatToFollow, frameURL, homeSession, listen, openChat } from "./frame.js";
import { applyScale } from "./scale.js";

const $ = (id) => document.getElementById(id);
// The worker counts open panels: a website question shows here instead of a
// window of its own.
let port;
function connectPanel() {
  port = api.runtime.connect({ name: "coddy-panel" });
  port.onDisconnect.addListener(() => { port = null; });
}
connectPanel();
const context = {};
let state = null;
let rendered = "";
let loaded = "";
let origin = "";
let lastTab;

function tabbar(s) {
  const bar = $("tabbar");
  const c = s.current;
  const toggle = $("share");
  toggle.hidden = !c;
  bar.replaceChildren();
  if (!c) {
    bar.append(el("span", { class: "muted" }, "Coddy works with ordinary web pages only."));
    return;
  }
  let note;
  if (c.owner === "") note = el("small", { class: "muted" }, "shared");
  else if (homeSession(c.owner)) {
    note = el("button", { type: "button", class: "link chat", title: "Show this chat" }, `in "${c.chat}"`);
    note.onclick = () => openChat($("webui").contentWindow, origin, c.owner);
  } else if (c.owner) note = el("small", { class: "muted" }, `in "${c.chat}"`);
  else note = el("small", { class: "muted" }, "taken when you send");
  const shared = c.owner !== null;
  toggle.setAttribute("aria-pressed", String(shared));
  toggle.title = shared
    ? "Coddy can see this tab. Click to stop sharing it."
    : "Coddy cannot see this tab. Click to share it with all chats.";
  toggle.onclick = () =>
    request({ type: shared ? "unshare" : "shareCurrent", tabId: c.id })
      .then(refresh)
      .catch(showError);
  bar.append(el("span", { class: "tab-title", title: c.url }, c.title || new URL(c.url).host), note);
}

// load puts the web UI in the frame, signed in with a fresh ticket.
// load opens the web UI on sessionId, the chat that holds the person's tab,
// when there is one of this server.
async function load(sessionId = "") {
  try {
    const opened = await request({ type: "panelOpen" });
    origin = new URL(opened.webUI).origin;
    const frame = $("webui");
    frame.src = frameURL(opened.webUI, opened.ticket, location.origin, sessionId);
    frame.hidden = false;
    loaded = opened.webUI;
    showError(null);
  } catch (e) {
    showError(e);
  }
}

// unload takes the web UI out of the frame: the extension was switched to
// another server or off, and the old server's page must not keep asking the
// panel for tabs.
function unload() {
  const frame = $("webui");
  frame.src = "about:blank";
  frame.hidden = true;
  origin = "";
  loaded = "";
}

async function refresh() {
  try {
    if (!port) connectPanel();
    state = await request({ type: "state", ...context });
  } catch (e) {
    showError(e);
    return;
  }
  applyScale(document.documentElement, state.settings.scale);
  if (loaded && (!state.settings.enabled || loaded !== state.settings.address)) unload();
  const offline = state.status !== "Connected";
  $("offline").hidden = !offline;
  $("offline-text").textContent = state.settings.enabled ? `Coddy: ${state.status}` : "Connect the extension to your Coddy server.";
  const chat = state.settings.followTab ? chatToFollow(lastTab, state.current) : "";
  lastTab = state.current?.id;
  if (!offline && !loaded) await load(state.current?.owner);
  else if (chat) openChat($("webui").contentWindow, origin, chat);
  tabbar(state);
  const next = JSON.stringify(state.pending);
  if (next !== rendered) {
    rendered = next;
    $("approvals").replaceChildren(...state.pending.map((p) => approvalCard(p, refresh)));
  }
}

// applyTheme paints the panel's strip in the web UI's colours.
function applyTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme.scheme;
  root.style.colorScheme = theme.scheme;
  for (const key of ["bg", "surface", "border", "text", "muted", "accent"]) root.style.setProperty(`--${key}`, theme[key]);
}

listen(window, {
  frame: () => $("webui").contentWindow,
  origin: () => origin,
  onTheme: applyTheme,
  async onTurn({ sessionId, title }) {
    const s = await request({ type: "state", ...context });
    if (!s.current || !sessionId) return null;
    return request({ type: "adopt", tabId: s.current.id, sessionId, title });
  },
});

$("settings").onclick = $("open-settings").onclick = () => api.runtime.openOptionsPage();

// Some browsers omit sender.tab for messages sent by extension pages.
if (capabilities().tabOnly) {
  context.panelId = (await api.tabs.getCurrent?.())?.id;
} else {
  context.windowId = Number(new URLSearchParams(location.search).get("window")) || (await api.windows?.getCurrent())?.id;
}
await refresh();
setInterval(refresh, 1000);
api.tabs.onActivated.addListener(() => void refresh());
