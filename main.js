// The page: copy, forms and controls. It works without WebGL; the 3D world is loaded
// afterwards and simply gets told what happened.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

let world = null;
let sound = null;
const tell = (patch) => world?.set(patch);

// Screen reader announcements
const live = $("#live-status");
function announce(text) {
  live.textContent = "";
  requestAnimationFrame(() => (live.textContent = text));
}

// Storage can throw (private mode, blocked site data)
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* a convenience only */ } },
};

// Clipboard, with a fallback for plain http
const timers = new WeakMap();
async function copy(text, button) {
  const label = $("span", button);
  label.dataset.text ||= label.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
    ta.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(ta);
    ta.select();
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    button.focus({ preventScroll: true });
  }
  label.textContent = ok ? "Copied" : "Copy failed";
  announce(ok ? "Copied to clipboard" : "Copy failed. Select the text and copy it manually.");
  clearTimeout(timers.get(label));
  timers.set(label, setTimeout(() => (label.textContent = label.dataset.text), 1800));
}

// ARIA tabs: one shared panel, arrow keys, roving tabindex
function tabs(list, onSelect) {
  const all = $$('[role="tab"]', list);
  const pick = (tab, focus) => {
    for (const t of all) {
      t.setAttribute("aria-selected", String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
    }
    document.getElementById(tab.getAttribute("aria-controls")).setAttribute("aria-labelledby", tab.id);
    if (focus) tab.focus();
    onSelect(tab.dataset);
  };
  all.forEach((tab, i) => {
    tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
    tab.addEventListener("click", () => pick(tab));
    tab.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1 + all.length, Home: 0, End: all.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      pick(all[to % all.length], true);
    });
  });
}

// ---- Scenes menu ----
const menu = $("#scenes");
$("#scenes-open").addEventListener("click", () => menu.showModal());
$("#scenes-close").addEventListener("click", () => menu.close());
menu.addEventListener("click", (e) => e.target.closest("a") && menu.close());

// ---- The button: one simulated request ----
const SPOKEN = {
  pending: "Demo reset. Your agent is asking to deploy analytics-api.",
  approved: "Approved. analytics-api is live, under its own dome.",
  rejected: "Rejected. Nothing was built.",
};
function setDemo(state) {
  document.body.dataset.demo = state;
  for (const el of $$("[data-when]")) el.hidden = !el.dataset.when.split(" ").includes(state);
  tell({ demo: state });
}
setDemo("pending"); // a reload can restore old state
for (const b of $$("[data-decide]"))
  b.addEventListener("click", () => {
    sound?.play("click");
    setDemo(b.dataset.decide);
    announce(SPOKEN[b.dataset.decide]);
    // The clicked button is hidden now, so hand focus to its replacement.
    $$("[data-decide]").find((x) => !x.hidden)?.focus({ preventScroll: true });
  });

// ---- Passes. Mirrors the scope table in the main repo's docs/02-architecture-and-security.md ----
const PASSES = {
  read: { scope: "read-only", line: "Looks, never touches.", read: "run", deploy: "block", task: "block", delete: "block", host: "block" },
  ask: { scope: "approval-required", line: "Looks around freely. Every change waits for you.", read: "run", deploy: "wait", task: "wait", delete: "wait", host: "block" },
  free: { scope: "safe-auto-deploy", line: "Ships alone. Asks before it deletes.", read: "run", deploy: "run", task: "wait", delete: "wait", host: "block" },
  trusted: { scope: "auto-approve", line: "Full run of its apps.", read: "run", deploy: "run", task: "run", delete: "run", host: "block" },
  admin: { scope: "host-admin", line: "The whole server, volcano included.", read: "run", deploy: "run", task: "run", delete: "run", host: "run" },
};
const VERDICT = { run: "Runs", wait: "Waits for you", block: "Blocked" };
function setPass(id, say) {
  const p = PASSES[id];
  const tally = { run: 0, wait: 0, block: 0 };
  $("#pass-line").textContent = p.line;
  $("#pass-scope").textContent = p.scope;
  for (const li of $$("#verdicts li")) {
    const v = p[li.dataset.act], el = $(".v", li);
    el.dataset.v = v;
    el.textContent = VERDICT[v];
    tally[v]++;
  }
  $("#pass-note").textContent = id === "admin"
    ? "The volcano is root. You can only create this pass after switching on server commands over SSH."
    : "The volcano is root. It stays capped on a new install, for every pass.";
  if (say) announce(`${p.line} ${tally.run} run, ${tally.wait} wait for you, ${tally.block} blocked.`);
  tell({ pass: id });
}
const passPick = $("#passes-pick");
passPick.addEventListener("change", (e) => setPass(e.target.value, true));

// ---- Domes ----
const facts = $$("[data-fact]");
let pinned = null;
for (const b of facts) {
  b.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && tell({ fact: b.dataset.fact }));
  b.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && tell({ fact: pinned }));
  b.addEventListener("click", () => {
    pinned = pinned === b.dataset.fact ? null : b.dataset.fact;
    for (const f of facts) f.setAttribute("aria-pressed", String(f.dataset.fact === pinned));
    tell({ fact: pinned });
  });
}

// ---- Archipelago ----
const FLEET = {
  add: ["Run one command, then compare the code.", "The new server shows a check code, and so does your dashboard. If they’re the same, it joins."],
  joined: ["tokyo has surfaced.", "It’s already in your dashboard, your approvals list and any pass that covers all servers."],
  room: ["“Where should the new app go?”", "find_room compares free memory, processor and disk, then explains its pick. Here that’s frankfurt, with 2.6 GB of memory free."],
  name: ["“Restart blog on london.”", "Say the server’s name and the request goes there. Your agent keeps one address and one pass for all of them."],
  down: ["london can’t be reached. The rest carry on.", "Its apps may still be running. You see its last known data until it’s back, and nothing is moved or repeated behind your back."],
};
const TAGS = { room: { frankfurt: "2.6 GB free" }, name: { london: "restarting blog" }, down: { london: "can’t be reached" } };
let fleet = "add", joined = false;
function setFleet() {
  const [title, text] = FLEET[fleet === "add" && joined ? "joined" : fleet];
  $("#fleet-title").textContent = title;
  $("#fleet-text").textContent = text;
  const join = $("#fleet-join");
  join.hidden = fleet !== "add";
  join.textContent = joined ? "Start over" : "Codes match";
  for (const el of $$("[data-tag]")) el.textContent = TAGS[fleet]?.[el.dataset.tag] || "";
  $('[data-label="london"]').classList.toggle("bad", fleet === "down");
  tell({ scene: fleet, joined });
}
tabs($("#servers .tabs"), (d) => { fleet = d.scene; setFleet(); });
$("#fleet-join").addEventListener("click", () => { joined = !joined; setFleet(); announce($("#fleet-title").textContent); });
setFleet();

// ---- Orders ----
const orders = $$("[data-order]");
function setOrder(id) {
  for (const o of orders) o.setAttribute("aria-expanded", String(o.dataset.order === id));
  tell({ order: id });
}
for (const o of orders) o.addEventListener("click", () => setOrder(o.getAttribute("aria-expanded") === "true" ? null : o.dataset.order));
setOrder("deploy");

// ---- Cast: MCP client snippets ----
const JSON_HEAD = (key, extra = "") => `{\n  "mcpServers": {\n    "vpsagent": {\n      "${key}": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}${extra}`;
const CLIENTS = {
  claude: { name: "Claude Code", icon: "claude", file: "Run in your terminal", code: 'claude mcp add --transport http vpsagent https://{{HOST}}/mcp \\\n  --header "Authorization: Bearer vpsmcp_your_scoped_key"' },
  codex: { name: "Codex", icon: "openai", file: "~/.codex/config.toml", code: '[mcp_servers.vpsagent]\nurl = "https://{{HOST}}/mcp"\nbearer_token_env_var = "VPSAGENT_MCP_TOKEN"' },
  cursor: { name: "Cursor", icon: "cursor", file: ".cursor/mcp.json", code: JSON_HEAD("url") },
  antigravity: { name: "Antigravity", icon: "antigravity", file: "mcp_config.json", code: JSON_HEAD("serverUrl") },
  opencode: { name: "OpenCode", icon: "opencode", file: "opencode.json", code: '{\n  "mcp": {\n    "vpsagent": {\n      "type": "remote",\n      "url": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}' },
  any: { name: "Your agent", icon: "mcp", file: "Any client that speaks Streamable HTTP", code: "POST https://{{HOST}}/mcp\nAuthorization: Bearer vpsmcp_your_scoped_key\nContent-Type: application/json\nAccept: application/json, text/event-stream" },
};
const DOMAIN_KEY = "vpsagent-site:dashboard-domain";
const domain = $("#domain");
let client = "claude", host = "vps.yourdomain.com";

// Accepts "vps.example.com", "https://vps.example.com/" or "vps.example.com:8443".
// Returns a lowercase host[:port], "" for empty input, or null if invalid.
function normaliseHost(raw) {
  const value = String(raw || "").trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/[/?#].*$/, "").replace(/\.$/, "");
  if (!value) return "";
  const m = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*)(?::(\d{1,5}))?$/.exec(value);
  if (!m || m[1].length > 253 || (m[2] && (+m[2] < 1 || +m[2] > 65535))) return null;
  return value;
}
const snippet = () => CLIENTS[client].code.replaceAll("{{HOST}}", host);
function renderSnippet() {
  $("#snip-file").textContent = CLIENTS[client].file;
  $("#snip").textContent = snippet();
}
function setClient(id) {
  client = id;
  renderSnippet();
  $("[data-client-name]").textContent = CLIENTS[id].name;
  const icon = $(".req-who img");
  icon.src = `icons/${CLIENTS[id].icon}.svg`;
  icon.style.filter = ["claude", "antigravity"].includes(id) ? "" : "invert(1)";
  tell({ look: id });
}
function readDomain(save) {
  const h = normaliseHost(domain.value);
  h === null ? domain.setAttribute("aria-invalid", "true") : domain.removeAttribute("aria-invalid");
  host = h || "vps.yourdomain.com";
  if (save && h !== null) store.set(DOMAIN_KEY, h);
  renderSnippet();
}
$("#cast").addEventListener("change", (e) => setClient(e.target.value));
domain.value = normaliseHost(store.get(DOMAIN_KEY)) || "";
readDomain(false);
domain.addEventListener("input", () => readDomain(true));
$("#snip-copy").addEventListener("click", (e) => copy(snippet(), e.currentTarget));

// ---- Install ----
const INSTALL = "curl -fsSL https://raw.githubusercontent.com/VPSAgent/vpsagent/main/bootstrap/install.sh | sudo bash";
const MODES = {
  tunnel: [INSTALL, "It ends by printing an SSH tunnel command and a private setup link."],
  domain: [`${INSTALL} -s -- --domain vps.yourdomain.com --email you@yourdomain.com`, "Point the domain at your server first. It ends by printing a private https:// setup link."],
  tailscale: [`${INSTALL} -s -- --tailscale`, "It connects the server to your private Tailscale network, so no domain is needed."],
};
let mode = "tunnel";
tabs($("#install .tabs"), (d) => {
  mode = d.mode;
  [$("#cmd").textContent, $("#install-note").textContent] = MODES[mode];
});
$("#cmd-copy").addEventListener("click", (e) => copy(MODES[mode][0], e.currentTarget));
$("#hero-copy").addEventListener("click", (e) => copy(INSTALL, e.currentTarget));

// ---- Sound: nothing plays or loads until it's switched on ----
const soundBtn = $("#sound");
soundBtn.addEventListener("click", async () => {
  sound ||= await import("./world/sound.js");
  const on = soundBtn.getAttribute("aria-pressed") !== "true";
  sound.setSound(on);
  soundBtn.setAttribute("aria-pressed", String(on));
  $("#sound-label").textContent = on ? "on" : "off";
  if (on) sound.play("stomp");
});

// ---- The world ----
const fire = $("#fire");
if (matchMedia("(hover: none)").matches) fire.textContent = "Tap to breathe plasma";
async function raise() {
  const { createWorld } = await import("./world/index.js");
  const w = await createWorld({
    canvas: $("#world"),
    sky: $("#sky"),
    sections: $$("[data-shot]"),
    calm,
    onSound: (n) => sound?.play(n),
    onSfx(word, x, y) {
      const el = document.createElement("span");
      el.textContent = word;
      const m = Math.min(innerWidth * 0.3, 260);
      el.style.left = `${Math.min(innerWidth - m, Math.max(m, x))}px`;
      el.style.top = `${Math.min(innerHeight - 80, Math.max(110, y))}px`;
      el.addEventListener("animationend", () => el.remove());
      $("#sfx").append(el);
    },
  });
  const SHOW = {
    heli: (s) => s === "hero" || s === "button",
    root: (s) => s === "containment",
    main: (s) => s === "archipelago",
    london: (s) => s === "archipelago",
    frankfurt: (s) => s === "archipelago",
    tokyo: (s, st) => s === "archipelago" && st.joined,
  };
  for (const el of $$("[data-label]")) w.labels.push({ el, on: SHOW[el.dataset.label], at: w.places[el.dataset.label] });
  w.onSection = (s) => (document.body.dataset.section = s);
  world = w;

  // Catch up with anything chosen while the world was loading, or restored by the browser.
  w.set({ demo: document.body.dataset.demo, fact: pinned, scene: fleet, joined, order: $('[data-order][aria-expanded="true"]')?.dataset.order || null });
  setPass($("input:checked", passPick).value);
  setClient($("input:checked", $("#cast")).value);

  addEventListener("pointermove", (e) => w.point(e.clientX, e.clientY), { passive: true });

  // Hold the button, or press and hold on the monster itself with a mouse.
  const stop = () => { w.hold(false); fire.classList.remove("on"); };
  fire.addEventListener("click", (e) => (e.detail === 0 || matchMedia("(hover: none)").matches) && w.roar());
  fire.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") { fire.classList.add("on"); w.hold(true); } });
  addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button, input, label, .panel, .hero-copy, dialog, pre") || !w.hits(e.clientX, e.clientY)) return;
    if (e.pointerType === "mouse" && e.button === 0) { e.preventDefault(); w.hold(true); } else if (e.pointerType !== "mouse") w.roar();
  });
  for (const ev of ["pointerup", "pointercancel", "blur"]) addEventListener(ev, stop);

  w.step(0.1);
  document.documentElement.classList.add("live");
  if (new URLSearchParams(location.search).has("still")) { w.paused = true; window.__world = w; } // frame-by-frame, for tests
  else w.start();
}
setPass($("input:checked", passPick).value);
setClient($("input:checked", $("#cast")).value);
raise().catch((err) => {
  console.warn("3D world unavailable, showing the still instead.", err);
  fire.hidden = true;
});
