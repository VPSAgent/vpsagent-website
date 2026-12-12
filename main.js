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

  // 1. Sticky navbar: scrolled state, mobile menu, and active section
  var nav = document.getElementById("site-nav");
  var navToggle = document.getElementById("nav-toggle");
  var navMenu = document.getElementById("nav-menu");
  var mobileNavQuery = window.matchMedia("(max-width: 760px)");

  if (nav) {
    var updateNav = function () {
      nav.classList.toggle("is-scrolled", window.scrollY > 8);
    };
    updateNav();
    window.addEventListener("scroll", updateNav, { passive: true });
  }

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

    return {
      activateByAttr: function (attr, value) {
        var match = tabs.find(function (t) {
          return t.getAttribute(attr) === value;
        });
        if (match) activate(match, false);
      },
    };
  }

  // 2. Hero one-line install copy button
  var ONE_LINE_INSTALL =
    "curl -fsSL https://raw.githubusercontent.com/VPSAgent/vpsagent/main/bootstrap/install.sh | sudo bash";
  var heroCopyBtn = document.getElementById("hero-copy-btn");
  var heroCopyLabel = document.getElementById("hero-copy-label");
  if (heroCopyBtn) {
    heroCopyBtn.addEventListener("click", function () {
      copyText(ONE_LINE_INSTALL, heroCopyLabel, "Copy command");
    });
  }

  // 3. Interactive Dashboard Tab Switcher & Approval Demo
  var dashPanels = Array.from(document.querySelectorAll("[data-dash-panel]"));
  var dashTabCtrl = initTabs(document.querySelector(".dash-tabs"), function (tab) {
    var tabId = tab.getAttribute("data-dash-tab");
    dashPanels.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-dash-panel") !== tabId;
    });
  });

  Array.from(document.querySelectorAll("[data-jump-tab]")).forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-jump-tab");
      if (id && dashTabCtrl) dashTabCtrl.activateByAttr("data-dash-tab", id);
    });
  });

  var dashBadge = document.getElementById("dash-pending-badge");
  var dashApprovalMeta = document.getElementById("dash-approval-meta");
  var dashApprovalDesc = document.getElementById("dash-approval-desc");
  var dashApprovalActions = document.getElementById("dash-approval-actions");
  var dashApprovalItem = document.getElementById("dash-approval-item");
  var dashResetDemo = document.getElementById("dash-reset-demo");
  var dashOverviewAlert = document.getElementById("dash-overview-alert");
  var dashAuditList = document.getElementById("dash-audit-list");
  var dashAuditEntry = null;

  // Prepend (or clear) the audit row produced by the owner's decision.
  function setDashAuditEntry(text, statusText, statusClass) {
    if (dashAuditEntry) {
      dashAuditEntry.remove();
      dashAuditEntry = null;
    }
    if (!dashAuditList || !text) return;
    var row = document.createElement("div");
    row.className = "dash-audit-row dash-audit-row--new";
    var label = document.createElement("span");
    label.textContent = text;
    var status = document.createElement("span");
    status.className = "dash-status-cell " + statusClass;
    status.textContent = statusText;
    row.appendChild(label);
    row.appendChild(status);
    dashAuditList.insertBefore(row, dashAuditList.firstChild);
    dashAuditEntry = row;
  }

  function setDashApprovalState(state) {
    if (
      !dashApprovalItem ||
      !dashApprovalMeta ||
      !dashApprovalDesc ||
      !dashApprovalActions ||
      !dashBadge ||
      !dashResetDemo
    ) {
      return;
    }
    var decided = state !== "pending";
    var deployed = state === "approved";
    var status = document.getElementById("request-status");
    status.dataset.state = state;
    status.textContent = deployed ? "Deployment approved" : decided ? "Deployment rejected" : "Awaiting approval";
    document.getElementById("request-actions").hidden = decided;
    document.getElementById("request-reset").hidden = !decided;
    document.querySelectorAll("[data-deployed]").forEach(function (row) {
      row.hidden = !deployed;
    });
    document.querySelectorAll("[data-app-count]").forEach(function (count) {
      count.textContent = deployed ? "4" : "3";
    });
    dashApprovalItem.classList.toggle("is-approved", state === "approved");
    dashApprovalItem.classList.toggle("is-rejected", state === "rejected");
    dashApprovalActions.hidden = decided;
    dashBadge.textContent = decided ? "0" : "1";
    dashBadge.classList.toggle("is-zero", decided);
    dashResetDemo.hidden = !decided;
    if (dashOverviewAlert) dashOverviewAlert.hidden = decided;

    if (state === "pending") {
      dashApprovalMeta.textContent = "Pending · deploy_app · Claude Code (ask-first pass)";
      dashApprovalDesc.innerHTML =
        "Build <strong>analytics-api</strong> from Dockerfile, allocate isolated bridge network, bind <code>analytics.yourdomain.com</code>, and redact 4 secret env keys from logs.";
      setDashAuditEntry(null);
    } else if (state === "approved") {
      dashApprovalMeta.textContent = "Approved · Executed via /run/vpsagent/runtime-bridge.sock";
      dashApprovalDesc.innerHTML =
        "<strong>analytics-api</strong> built cleanly and started with <code>cap_drop: ALL</code> on <code>https://analytics.yourdomain.com</code>.";
      setDashAuditEntry("mcp.deploy_app(analytics-api) · Approved by owner", "Succeeded", "dash-status-cell--ok");
      announce("Deployment approved. analytics-api is running.");
    } else if (state === "rejected") {
      dashApprovalMeta.textContent = "Rejected · Blocked before container build";
      dashApprovalDesc.innerHTML =
        "Denied <strong>analytics-api</strong> deployment request. No Docker image or Caddy route was modified.";
      setDashAuditEntry("mcp.deploy_app(analytics-api) · Rejected by owner", "Rejected", "dash-status-cell--warn");
      announce("Deployment rejected. Nothing was changed.");
    }
  }

  // The hero and dashboard share a single simulated request and audit history.
  function bindApproval(approve, reject, reset) {
    if (!approve || !reject || !reset) return;
    approve.addEventListener("click", function () {
      setDashApprovalState("approved");
      reset.focus();
    });
    reject.addEventListener("click", function () {
      setDashApprovalState("rejected");
      reset.focus();
    });
    reset.addEventListener("click", function () {
      setDashApprovalState("pending");
      approve.focus();
    });
  }
  bindApproval(document.getElementById("dash-approve-btn"), document.getElementById("dash-reject-btn"), dashResetDemo);
  bindApproval(document.getElementById("request-approve"), document.getElementById("request-reject"), document.getElementById("request-reset"));

  // 4. Interactive Remote MCP Client Workbench
  var HOST_TOKEN = "{{HOST}}";
  var DEFAULT_HOST = "vps.yourdomain.com";
  var DOMAIN_KEY = "vpsagent-site:dashboard-domain";

  var CLIENT_SNIPPETS = {
    claude: {
      file: "claude mcp add (terminal)",
      transport: "Streamable HTTP (POST /mcp)",
      code:
        'claude mcp add --transport http vpsagent https://{{HOST}}/mcp \\\n  --header "Authorization: Bearer vpsmcp_your_scoped_key"',
    },
    codex: {
      file: "~/.codex/config.toml",
      transport: "Remote HTTP MCP with Bearer token",
      code:
        '[mcp_servers.vpsagent]\nurl = "https://{{HOST}}/mcp"\nbearer_token_env_var = "VPSAGENT_MCP_KEY"',
    },
    cursor: {
      file: ".cursor/mcp.json",
      transport: "Remote HTTP MCP JSON config",
      code:
        '{\n  "mcpServers": {\n    "vpsagent": {\n      "url": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    antigravity: {
      file: "mcp_config.json",
      transport: "Scoped visitor pass over HTTPS",
      code:
        '{\n  "mcpServers": {\n    "vpsagent": {\n      "serverUrl": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    opencode: {
      file: "opencode.json",
      transport: "Streamable HTTP remote server",
      code:
        '{\n  "mcp": {\n    "vpsagent": {\n      "type": "remote",\n      "url": "https://{{HOST}}/mcp",\n      "headers": {\n        "Authorization": "Bearer vpsmcp_your_scoped_key"\n      }\n    }\n  }\n}',
    },
    any: {
      file: "Standard MCP HTTP endpoint",
      transport: "POST /mcp · JSON-RPC 2.0",
      code:
        "POST https://{{HOST}}/mcp\nAuthorization: Bearer vpsmcp_your_scoped_key\nContent-Type: application/json\nAccept: application/json, text/event-stream",
    },
  };

  var currentClient = "claude";
  var currentHost = DEFAULT_HOST;
  var wbFile = document.getElementById("wb-file");
  var wbCode = document.getElementById("wb-code");
  var wbTransport = document.getElementById("wb-transport");
  var wbCopyBtn = document.getElementById("wb-copy-btn");
  var wbCopyLabel = document.getElementById("wb-copy-label");
  var wbDomainInput = document.getElementById("wb-domain-input");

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

  function snippetCode(id) {
    return CLIENT_SNIPPETS[id].code.split(HOST_TOKEN).join(currentHost);
  }

  function renderSnippet() {
    var item = CLIENT_SNIPPETS[currentClient];
    if (!item) return;
    if (wbFile) wbFile.textContent = item.file;
    if (wbCode) wbCode.textContent = snippetCode(currentClient);
    if (wbTransport) wbTransport.textContent = item.transport;
  }

  function applyDomain(raw, persist) {
    var host = normaliseHost(raw);
    var invalid = host === null;
    if (wbDomainInput) {
      if (invalid) wbDomainInput.setAttribute("aria-invalid", "true");
      else wbDomainInput.removeAttribute("aria-invalid");
    }
    currentHost = host || DEFAULT_HOST;
    if (persist && !invalid) storageSet(DOMAIN_KEY, host);
    renderSnippet();
  }

  var clientTabs = initTabs(document.querySelector(".workbench-tabs"), function (btn) {
    var id = btn.getAttribute("data-client");
    if (!id || !CLIENT_SNIPPETS[id]) return;
    currentClient = id;
    renderSnippet();
  });

  document.querySelectorAll("[data-setup]").forEach(function (link) {
    link.addEventListener("click", function () {
      if (clientTabs) clientTabs.activateByAttr("data-client", link.dataset.setup);
    });
  });

  if (wbDomainInput) {
    var savedHost = normaliseHost(storageGet(DOMAIN_KEY));
    if (savedHost) wbDomainInput.value = savedHost;
    applyDomain(wbDomainInput.value, false);
    wbDomainInput.addEventListener("input", function () {
      applyDomain(wbDomainInput.value, true);
    });
  } else {
    renderSnippet();
  }

  if (wbCopyBtn) {
    wbCopyBtn.addEventListener("click", function () {
      copyText(snippetCode(currentClient), wbCopyLabel, "Copy snippet");
    });
  }

  // 5. Interactive Action Gate Simulator
  var GATE_SCENARIOS = {
    deploy: {
      title: "deploy_app · billing-api",
      sub: "Requested by Claude Code · Scope: Ask Me First",
      statusText: "Waiting for approval",
      statusClass: "dash-status-cell--warn",
      note: "Recorded in built-in SQLite WAL audit log",
      interactive: true,
      rows: [
        ["Source", "github.com/acme/billing (Dockerfile build)"],
        ["Container policy", "cap_drop: ALL · no-new-privileges · 0 docker.sock"],
        ["Resource limits", "0.5 vCPU · 512m RAM · Private Postgres 16"],
        ["Public route", "https://billing.yourdomain.com (Caddy Auto-TLS)"],
      ],
      approvedStatus: "Approved · Shipped via Runtime Bridge",
      approvedNote: "Built & started on private bridge network",
      rejectedStatus: "Rejected · Container not created",
      rejectedNote: "Denied by owner · Bridge call skipped",
    },
    env: {
      title: "update_app_env · api-billing",
      sub: "Requested by Cursor · Scope: Ask Me First (app-locked)",
      statusText: "Waiting for approval",
      statusClass: "dash-status-cell--warn",
      note: "Secret values are encrypted at rest and redacted in logs",
      interactive: true,
      rows: [
        ["Target app", "api-billing (locked to visitor pass)"],
        ["Updated keys", "STRIPE_WEBHOOK_SECRET=[REDACTED]"],
        ["Storage", "Encrypted in node:sqlite (WAL mode)"],
        ["MCP response", "Confirmation only, secret value never echoed"],
      ],
      approvedStatus: "Approved · Encrypted & reloaded",
      approvedNote: "Container restarted cleanly with scrubbed logs",
      rejectedStatus: "Rejected · Environment unchanged",
      rejectedNote: "Existing encrypted secrets preserved",
    },
    blocked: {
      title: "run_host_command · rm -rf /var/lib/docker",
      sub: "Requested by Monitoring Read Bot · Scope: Look Only",
      statusText: "Denied by pass scope",
      statusClass: "dash-status-cell--danger",
      note: "Look Only passes can never run or even queue changes",
      interactive: false,
      rows: [
        ["Pass scope", "Look Only (read-only)"],
        ["Policy check", "Mutating tool rejected before the approval queue"],
        ["Docker socket", "Never mounted in core containers"],
        ["Audit event", "mcp.blocked_mutation · risk: high"],
      ],
    },
  };

  var activeScenario = "deploy";
  var gateTitle = document.getElementById("gate-title");
  var gateSub = document.getElementById("gate-sub");
  var gateStatus = document.getElementById("gate-status");
  var gateRows = document.getElementById("gate-rows");
  var gateNote = document.getElementById("gate-note");
  var gateActions = document.getElementById("gate-actions");
  var gateApprove = document.getElementById("gate-approve");
  var gateReject = document.getElementById("gate-reject");
  var gateReplay = document.getElementById("gate-replay");

  function setStatusBadge(el, text, cls) {
    if (!el) return;
    el.textContent = text;
    el.className = "dash-status-cell " + cls;
  }

  function renderScenario(id) {
    var sc = GATE_SCENARIOS[id];
    if (!sc) return;
    activeScenario = id;

    if (gateTitle) gateTitle.textContent = sc.title;
    if (gateSub) gateSub.textContent = sc.sub;
    setStatusBadge(gateStatus, sc.statusText, sc.statusClass);
    if (gateNote) gateNote.textContent = sc.note;

    if (gateRows) {
      gateRows.innerHTML = "";
      sc.rows.forEach(function (pair) {
        var row = document.createElement("div");
        row.className = "gate-row";
        var label = document.createElement("span");
        label.textContent = pair[0];
        var val = document.createElement("code");
        val.textContent = pair[1];
        row.appendChild(label);
        row.appendChild(val);
        gateRows.appendChild(row);
      });
    }

    if (gateActions) gateActions.hidden = !sc.interactive;
    if (gateReplay) gateReplay.hidden = true;
  }

  function decideGate(approved) {
    var sc = GATE_SCENARIOS[activeScenario];
    if (!sc || !sc.interactive) return;
    setStatusBadge(
      gateStatus,
      approved ? sc.approvedStatus : sc.rejectedStatus,
      approved ? "dash-status-cell--ok" : "dash-status-cell--danger"
    );
    if (gateNote) gateNote.textContent = approved ? sc.approvedNote : sc.rejectedNote;
    // A decision is final: hide the buttons so it cannot be flipped, and offer a replay.
    if (gateActions) gateActions.hidden = true;
    if (gateReplay) {
      gateReplay.hidden = false;
      gateReplay.focus();
    }
  }

  initTabs(document.querySelector(".gate-scenarios"), function (btn) {
    var id = btn.getAttribute("data-scenario");
    if (id) renderScenario(id);
  });

  if (gateApprove) {
    gateApprove.addEventListener("click", function () {
      decideGate(true);
    });
  }

  if (gateReject) {
    gateReject.addEventListener("click", function () {
      decideGate(false);
    });
  }

  if (gateReplay) {
    gateReplay.addEventListener("click", function () {
      renderScenario(activeScenario);
      if (gateApprove) gateApprove.focus();
    });
  }

  // 6. Ubuntu Install Terminal Switcher & Copy Helper
  var INSTALL_OUTPUT = [
    ["Docker Engine + Compose v2 verified", false],
    ["vpsagent-runtime.service active (/run/vpsagent/runtime-bridge.sock)", false],
    ["Hono Control API + React 19 UI + Caddy 2 healthy (0 docker.sock)", false],
    ["Setup URL (SSH tunnel): http://127.0.0.1:3002", true],
  ];

  var INSTALL_MODES = {
    curl: { cmd: ONE_LINE_INSTALL, output: INSTALL_OUTPUT },
    git: {
      cmd: 'git clone https://github.com/VPSAgent/vpsagent.git "$HOME/vpsagent" && sudo bash "$HOME/vpsagent/bootstrap/install.sh"',
      output: INSTALL_OUTPUT,
    },
    tunnel: {
      cmd: "ssh -N -L 3002:127.0.0.1:3002 ubuntu@YOUR_VPS_IP",
      output: [
        ["Run this on your laptop, not on the server", false],
        ["Forwards local port 3002 to the setup UI bound to the VPS loopback", false],
        ["Setup credentials never cross plaintext HTTP or a public port", false],
        ["Open http://127.0.0.1:3002 to finish Step 1", true],
      ],
    },
  };
  var currentMode = "curl";
  var termCmd = document.getElementById("term-cmd");
  var termOutput = document.getElementById("term-output");
  var termCopyBtn = document.getElementById("term-copy-btn");
  var termCopyLabel = document.getElementById("term-copy-label");

  function renderInstallOutput(rows) {
    if (!termOutput) return;
    termOutput.innerHTML = "";
    rows.forEach(function (row) {
      var line = document.createElement("div");
      line.className = "term-out-row" + (row[1] ? " term-out-row--hi" : "");
      var tick = document.createElement("span");
      tick.className = "term-ok";
      tick.setAttribute("aria-hidden", "true");
      tick.textContent = "✓";
      var text = document.createElement("span");
      text.textContent = row[0];
      line.appendChild(tick);
      line.appendChild(text);
      termOutput.appendChild(line);
    });
  }

  initTabs(document.querySelector(".install-modes"), function (btn) {
    var mode = btn.getAttribute("data-install-mode");
    if (!mode || !INSTALL_MODES[mode]) return;
    currentMode = mode;
    if (termCmd) termCmd.textContent = INSTALL_MODES[mode].cmd;
    renderInstallOutput(INSTALL_MODES[mode].output);
  });

  if (termCopyBtn) {
    termCopyBtn.addEventListener("click", function () {
      copyText(INSTALL_MODES[currentMode].cmd, termCopyLabel, "Copy command");
    });
  }
})();
