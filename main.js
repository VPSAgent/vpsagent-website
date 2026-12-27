"use strict";

(function () {
  var liveStatus = document.getElementById("live-status");

  // Announce a short message to screen readers via the shared live region.
  function announce(message) {
    if (!liveStatus) return;
    liveStatus.textContent = "";
    // Re-set on the next frame so repeated identical messages are still announced.
    window.requestAnimationFrame(function () {
      liveStatus.textContent = message;
    });
  }

  // Storage can throw (private mode, blocked site data), so every access is guarded.
  function storageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      if (value) window.localStorage.setItem(key, value);
      else window.localStorage.removeItem(key);
    } catch (_) {
      // Ignore: personalisation is a convenience only.
    }
  }

  // 1. Navigation: mobile menu and current section
  var nav = document.getElementById("site-nav");
  var navToggle = document.getElementById("nav-toggle");
  var navMenu = document.getElementById("nav-menu");
  var mobileNavQuery = window.matchMedia("(max-width: 940px)");

  function setMenuOpen(open, restoreFocus) {
    if (!nav || !navToggle) return;
    nav.classList.toggle("is-open", open);
    navToggle.setAttribute("aria-expanded", open ? "true" : "false");
    navToggle.setAttribute("aria-label", open ? "Close section menu" : "Open section menu");
    if (!open && restoreFocus) navToggle.focus();
  }

  if (navToggle && navMenu) {
    navToggle.addEventListener("click", function () {
      setMenuOpen(!nav.classList.contains("is-open"), false);
    });

    navMenu.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenuOpen(false, false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) setMenuOpen(false, true);
    });

    document.addEventListener("click", function (e) {
      if (nav.classList.contains("is-open") && !nav.contains(e.target)) setMenuOpen(false, false);
    });

    var onQueryChange = function (e) {
      if (!e.matches) setMenuOpen(false, false);
    };
    if (mobileNavQuery.addEventListener) mobileNavQuery.addEventListener("change", onQueryChange);
    else if (mobileNavQuery.addListener) mobileNavQuery.addListener(onQueryChange);
  }

  // Highlight the nav link for the section currently in view.
  var navLinks = navMenu ? Array.from(navMenu.querySelectorAll('a[href^="#"]')) : [];
  if (navLinks.length && "IntersectionObserver" in window) {
    var linkFor = {};
    var sections = [];
    navLinks.forEach(function (link) {
      var section = document.getElementById(link.getAttribute("href").slice(1));
      if (!section) return;
      linkFor[section.id] = link;
      sections.push(section);
    });

    var visible = {};
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          visible[entry.target.id] = entry.isIntersecting;
        });
        var current = null;
        for (var i = 0; i < sections.length; i++) {
          if (visible[sections[i].id]) {
            current = sections[i].id;
            break;
          }
        }
        navLinks.forEach(function (link) {
          if (current && linkFor[current] === link) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      },
      // A thin band just under the sticky nav decides which section is "current".
      { rootMargin: "-80px 0px -60% 0px", threshold: 0 }
    );
    sections.forEach(function (section) {
      observer.observe(section);
    });
  }

  // Clipboard helper: one reset timer per label so rapid clicks never fight.
  var labelTimers = new WeakMap();

  function flashLabel(labelEl, text, defaultText) {
    if (!labelEl) return;
    clearTimeout(labelTimers.get(labelEl));
    labelEl.classList.add("is-feedback");
    labelEl.textContent = text;
    labelTimers.set(
      labelEl,
      setTimeout(function () {
        labelEl.textContent = defaultText;
        labelEl.classList.remove("is-feedback");
      }, 1800)
    );
  }

  function copyText(text, labelEl, defaultText) {
    var succeed = function () {
      flashLabel(labelEl, "Copied!", defaultText);
      announce("Copied to clipboard");
    };
    var fail = function () {
      flashLabel(labelEl, "Copy failed", defaultText);
      announce("Copy failed. Select the text and copy it manually.");
    };
    var tryFallback = function () {
      if (fallbackCopy(text)) succeed();
      else fail();
    };

    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(succeed, tryFallback);
    } else {
      tryFallback();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  // Shared ARIA tabs helper (roving tabindex + Arrow keys + Home/End)
  function initTabs(listEl, onSelect) {
    if (!listEl) return null;
    var tabs = Array.from(listEl.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return null;

    function activate(tab, shouldFocus) {
      tabs.forEach(function (t) {
        var active = t === tab;
        t.setAttribute("aria-selected", active ? "true" : "false");
        t.setAttribute("tabindex", active ? "0" : "-1");
      });
      tabs.forEach(function (t) {
        // Tabs may share one panel (the snippets) or own one each (the dashboard).
        var own = document.getElementById(t.getAttribute("aria-controls"));
        if (own) own.hidden = t.getAttribute("aria-controls") !== tab.getAttribute("aria-controls");
      });
      var panelId = tab.getAttribute("aria-controls");
      if (panelId && tab.id) {
        var panel = document.getElementById(panelId);
        if (panel) panel.setAttribute("aria-labelledby", tab.id);
      }
      if (shouldFocus) tab.focus();
      if (onSelect) onSelect(tab, tabs);
    }

    tabs.forEach(function (tab, idx) {
      var isSelected = tab.getAttribute("aria-selected") === "true";
      tab.setAttribute("tabindex", isSelected ? "0" : "-1");

      tab.addEventListener("click", function () {
        activate(tab, false);
      });

      tab.addEventListener("keydown", function (e) {
        var isVertical = listEl.getAttribute("aria-orientation") === "vertical";
        var nextIdx = null;
        if (e.key === "ArrowRight" || (isVertical && e.key === "ArrowDown")) {
          nextIdx = (idx + 1) % tabs.length;
        } else if (e.key === "ArrowLeft" || (isVertical && e.key === "ArrowUp")) {
          nextIdx = (idx - 1 + tabs.length) % tabs.length;
        } else if (e.key === "Home") {
          nextIdx = 0;
        } else if (e.key === "End") {
          nextIdx = tabs.length - 1;
        }
        if (nextIdx === null) return;
        e.preventDefault();
        activate(tabs[nextIdx], true);
      });
    });

    return function (id) {
      var match = document.getElementById(id);
      if (match) activate(match, false);
    };
  }

  // 2. Hero install command
  var INSTALL = "curl -fsSL https://raw.githubusercontent.com/VPSAgent/vpsagent/main/bootstrap/install.sh | sudo bash";
  var heroCopy = document.getElementById("hero-copy-btn");
  if (heroCopy) {
    heroCopy.addEventListener("click", function () {
      copyText(INSTALL, document.getElementById("hero-copy-label"), "Copy install command");
    });
  }

  // 3. One simulated request, shared by the building and the sample dashboard.
  // body[data-demo] drives the animation; [data-when] elements show per state.
  var SPOKEN = {
    pending: "Demo reset. Claude Code is asking to deploy analytics-api.",
    approved: "Approved. analytics-api is moving in.",
    rejected: "Rejected. Nothing was changed.",
  };

  function setDemo(state) {
    document.body.dataset.demo = state;
    document.querySelectorAll("[data-when]").forEach(function (el) {
      el.hidden = el.dataset.when.split(" ").indexOf(state) === -1;
    });
    document.querySelectorAll("[data-app-count]").forEach(function (el) {
      el.textContent = state === "approved" ? "5" : "4";
    });
  }
  setDemo("pending");

  document.querySelectorAll("[data-decide]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var group = btn.closest(".ask, [role=tabpanel]");
      setDemo(btn.dataset.decide);
      announce(SPOKEN[btn.dataset.decide]);
      // The clicked button is now hidden, so move focus to its replacement.
      var next = Array.from(group.querySelectorAll("[data-decide]")).find(function (b) {
        return !b.closest("[hidden]");
      });
      if (next) next.focus({ preventScroll: true });
    });
  });

  var openDashTab = initTabs(document.querySelector(".dash-tabs"));
  document.querySelectorAll("[data-open-tab]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      openDashTab(btn.dataset.openTab);
      document.getElementById(btn.dataset.openTab).focus();
    });
  });

  // 4. Visitor passes. Mirrors the scope table in docs/02-architecture-and-security.md.
  var PASSES = {
    read: { name: "Read only", scope: "read-only", read: "run", deploy: "block", task: "block", delete: "block", host: "block" },
    ask: { name: "Ask first", scope: "approval-required", read: "run", deploy: "wait", task: "wait", delete: "wait", host: "block" },
    free: { name: "Deploy freely", scope: "safe-auto-deploy", read: "run", deploy: "run", task: "wait", delete: "wait", host: "block" },
    trusted: { name: "Trusted", scope: "auto-approve", read: "run", deploy: "run", task: "run", delete: "run", host: "block" },
    admin: { name: "Full admin", scope: "host-admin", read: "run", deploy: "run", task: "run", delete: "run", host: "run" },
  };
  var VERDICTS = { run: "Runs", wait: "Waits for you", block: "Blocked" };
  var passes = document.getElementById("passes");

  function renderPass(id) {
    var pass = PASSES[id];
    passes.dataset.scope = id;
    document.getElementById("badge-name").textContent = pass.name;
    document.getElementById("badge-scope").textContent = pass.scope;
    document.querySelectorAll("#verdicts li").forEach(function (li) {
      var verdict = pass[li.dataset.act];
      var el = li.querySelector("b");
      el.dataset.v = verdict;
      el.textContent = VERDICTS[verdict];
    });
    document.getElementById("verdict-note").textContent =
      id === "admin"
        ? "You can only create this pass after switching on server commands over SSH."
        : "Server commands are switched off on a new install, for every pass.";
  }

  if (passes) {
    passes.addEventListener("change", function (e) {
      renderPass(e.target.value);
      var badge = passes.querySelector(".badge");
      badge.classList.remove("swing");
      void badge.offsetWidth; // Restart the animation.
      badge.classList.add("swing");
      var tally = { run: 0, wait: 0, block: 0 };
      passes.querySelectorAll("[data-v]").forEach(function (el) {
        tally[el.dataset.v]++;
      });
      announce(PASSES[e.target.value].name + ": " + tally.run + " run, " + tally.wait + " wait for you, " + tally.block + " blocked.");
    });
    // Browsers can restore a different radio after a reload.
    var checked = passes.querySelector("input:checked");
    if (checked) renderPass(checked.value);
  }

  // 5. Several servers: each tab stages the street differently.
  var SCENES = {
    add: {
      title: "Run one command, then compare the code.",
      text: "The new server shows a check code, and so does your dashboard. If they're the same, it moves in.",
    },
    joined: {
      title: "tokyo has moved in.",
      text: "It's already in your dashboard, your approvals list and any pass that covers all servers.",
    },
    room: {
      title: "\u201cWhere should the new app go?\u201d",
      text: "find_room compares free memory, processor and disk, then explains its pick. Here that's frankfurt, with 2.6 GB of memory free.",
    },
    name: {
      title: "\u201cRestart blog on london.\u201d",
      text: "Say the server's name and the request goes there. Your agent keeps one address and one pass for all of them.",
    },
    down: {
      title: "london can't be reached. The rest carry on.",
      text: "Its apps may still be running. You see its last known data until it's back, and nothing is moved or repeated behind your back.",
    },
  };
  var fleet = document.querySelector(".fleet");
  var joinBtn = document.getElementById("street-join");

  function setScene(id, joined) {
    var scene = SCENES[id === "add" && joined ? "joined" : id];
    fleet.dataset.scene = id;
    fleet.classList.toggle("is-joined", joined);
    document.getElementById("street-title").textContent = scene.title;
    document.getElementById("street-text").textContent = scene.text;
    joinBtn.hidden = id !== "add";
    joinBtn.textContent = joined ? "Start over" : "Codes match";
  }

  if (fleet) {
    initTabs(document.querySelector(".street-tabs"), function (tab) {
      setScene(tab.dataset.scene, fleet.classList.contains("is-joined"));
    });
    joinBtn.addEventListener("click", function () {
      setScene("add", !fleet.classList.contains("is-joined"));
      announce(document.getElementById("street-title").textContent);
    });
  }

  // 6. Isolation facts light up the matching part of the drawing.
  var iso = document.querySelector(".iso");
  var facts = Array.from(document.querySelectorAll("[data-fact]"));
  var pinned = null;

  function showPart(id) {
    if (id) iso.dataset.active = id;
    else delete iso.dataset.active;
    iso.querySelectorAll(".part").forEach(function (part) {
      part.classList.toggle("on", part.dataset.part === id);
    });
  }

  facts.forEach(function (btn) {
    btn.addEventListener("mouseenter", function () {
      showPart(btn.dataset.fact);
    });
    btn.addEventListener("mouseleave", function () {
      showPart(pinned);
    });
    btn.addEventListener("click", function () {
      pinned = pinned === btn.dataset.fact ? null : btn.dataset.fact;
      facts.forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.fact === pinned ? "true" : "false");
      });
      showPart(pinned);
    });
  });

  // 7. MCP client snippets
  var HOST_TOKEN = "{{HOST}}";
  var DEFAULT_HOST = "vps.yourdomain.com";
  var DOMAIN_KEY = "vpsagent-site:dashboard-domain";

  var CLIENT_SNIPPETS = {
    claude: {
      file: "Run in your terminal",
      code:
        'claude mcp add --transport http vpsagent https://{{HOST}}/mcp \\\n  --header "Authorization: Bearer vpsmcp_your_scoped_key"',
    },
    codex: {
      file: "~/.codex/config.toml",
      code:
        '[mcp_servers.vpsagent]\nurl = "https://{{HOST}}/mcp"\nbearer_token_env_var = "VPSAGENT_MCP_TOKEN"',
    },
    cursor: {
      file: ".cursor/mcp.json",
      code:
        '{\n  "mcpServers": {\n    "vpsagent": {\n      "url": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    antigravity: {
      file: "mcp_config.json",
      code:
        '{\n  "mcpServers": {\n    "vpsagent": {\n      "serverUrl": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    opencode: {
      file: "opencode.json",
      code:
        '{\n  "mcp": {\n    "vpsagent": {\n      "type": "remote",\n      "url": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    any: {
      file: "Any client that speaks Streamable HTTP",
      code:
        "POST https://{{HOST}}/mcp\nAuthorization: Bearer vpsmcp_your_scoped_key\nContent-Type: application/json\nAccept: application/json, text/event-stream",
    },
  };

  var currentClient = "claude";
  var currentHost = DEFAULT_HOST;
  var domainInput = document.getElementById("wb-domain-input");

  // Accepts "vps.example.com", "https://vps.example.com/", or "vps.example.com:8443".
  // Returns a lowercase host[:port], "" for empty input, or null if invalid.
  function normaliseHost(raw) {
    var value = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
      .replace(/[/?#].*$/, "")
      .replace(/\.$/, "");
    if (!value) return "";
    var match = /^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*)(?::(\d{1,5}))?$/.exec(value);
    if (!match || match[1].length > 253) return null;
    if (match[2] && (Number(match[2]) < 1 || Number(match[2]) > 65535)) return null;
    return value;
  }

  function snippetCode() {
    return CLIENT_SNIPPETS[currentClient].code.split(HOST_TOKEN).join(currentHost);
  }

  function renderSnippet() {
    document.getElementById("wb-file").textContent = CLIENT_SNIPPETS[currentClient].file;
    document.getElementById("wb-code").textContent = snippetCode();
  }

  function applyDomain(persist) {
    var host = normaliseHost(domainInput.value);
    if (host === null) domainInput.setAttribute("aria-invalid", "true");
    else domainInput.removeAttribute("aria-invalid");
    currentHost = host || DEFAULT_HOST;
    if (persist && host !== null) storageSet(DOMAIN_KEY, host);
    renderSnippet();
  }

  var openClientTab = initTabs(document.querySelector(".bench-tabs"), function (tab) {
    currentClient = tab.dataset.client;
    renderSnippet();
  });

  document.querySelectorAll("[data-setup]").forEach(function (link) {
    link.addEventListener("click", function () {
      openClientTab("wb-tab-" + link.dataset.setup);
    });
  });

  if (domainInput) {
    domainInput.value = normaliseHost(storageGet(DOMAIN_KEY)) || "";
    applyDomain(false);
    domainInput.addEventListener("input", function () {
      applyDomain(true);
    });
    document.getElementById("wb-copy-btn").addEventListener("click", function () {
      copyText(snippetCode(), document.getElementById("wb-copy-label"), "Copy");
    });
  }

  // 8. Install command
  var MODES = {
    tunnel: { cmd: INSTALL, note: "It ends by printing an SSH tunnel command and a private setup link." },
    domain: {
      cmd: INSTALL + " -s -- --domain vps.yourdomain.com --email you@yourdomain.com",
      note: "Point the domain at your server first. It ends by printing a private https:// setup link.",
    },
    tailscale: {
      cmd: INSTALL + " -s -- --tailscale",
      note: "It connects the server to your private Tailscale network, so no domain is needed.",
    },
  };
  var mode = "tunnel";

  initTabs(document.querySelector(".term-tabs"), function (tab) {
    mode = tab.dataset.mode;
    document.getElementById("term-cmd").textContent = MODES[mode].cmd;
    document.getElementById("install-note").textContent = MODES[mode].note;
  });

  var termCopy = document.getElementById("term-copy-btn");
  if (termCopy) {
    termCopy.addEventListener("click", function () {
      copyText(MODES[mode].cmd, document.getElementById("term-copy-label"), "Copy command");
    });
  }
})();
