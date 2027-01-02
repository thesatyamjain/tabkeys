(() => {
  "use strict";

  const TOKEN_KEY = "tabkeys_token";
  const FROW_KEY = "tabkeys_show_frow";
  const HAPTIC_KEY = "tabkeys_haptic";
  const SOUND_KEY = "tabkeys_sound";
  const GLIDE_KEY = "tabkeys_glide";
  const SUGGEST_KEY = "tabkeys_suggest";
  const PHOTO_KEY = "tabkeys_photo";
  const VIBE_PROFILE_KEY = "tabkeys_vibe_profile";

  const state = {
    token: sessionStorage.getItem(TOKEN_KEY) || "",
    showFrow: localStorage.getItem(FROW_KEY) !== "0",
    haptic: localStorage.getItem(HAPTIC_KEY) !== "0",
    sound: localStorage.getItem(SOUND_KEY) !== "0",
    glide: localStorage.getItem(GLIDE_KEY) !== "0",
    suggest: localStorage.getItem(SUGGEST_KEY) !== "0",
    photo: localStorage.getItem(PHOTO_KEY) === "1",
    vibeProfile: localStorage.getItem(VIBE_PROFILE_KEY) || "cursor",
    caps: false,
    // mod -> "off" | "armed" | "locked"
    mods: { ctrl: "off", shift: "off", alt: "off", win: "off" },
    lastModTap: { ctrl: 0, shift: 0, alt: 0, win: 0 },
    lastGlide: null, // { word, sent, needsSpace }
    justGlided: false,
    currentWord: "",
    wordCapMode: "lower", // "lower" | "title" | "upper"
    online: false,
  };

  const MOD_BY_CODE = {
    ControlLeft: "ctrl",
    ControlRight: "ctrl",
    ShiftLeft: "shift",
    ShiftRight: "shift",
    AltLeft: "alt",
    AltRight: "alt",
    MetaLeft: "win",
    MetaRight: "win",
  };

  const REPEAT_DELAY_MS = 500;
  const REPEAT_INTERVAL_MS = 65;
  const REPEATABLE_KEYS = new Set([
    "Backspace", "Delete", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
  ]);
  const DOUBLE_TAP_MS = 360;

  // Elements
  const pairScreen = document.getElementById("pair-screen");
  const pairTarget = document.getElementById("pair-target");
  const pairForm = document.getElementById("pair-form");
  const pinInput = document.getElementById("pin-input");
  const pairError = document.getElementById("pair-error");
  const pairStatus = document.getElementById("pair-status");
  let pairing = false;
  const deck = document.getElementById("deck");
  const statusText = document.getElementById("status-text");
  const textBar = document.getElementById("text-bar");
  const textInput = document.getElementById("text-input");
  const textSendEnter = document.getElementById("text-send-enter");
  const btnMenu = document.getElementById("btn-menu");
  const optionsMenu = document.getElementById("options-menu");
  const btnTextBar = document.getElementById("btn-text-bar");
  const btnGlide = document.getElementById("btn-glide");
  const btnSuggest = document.getElementById("btn-suggest");
  const btnPhoto = document.getElementById("btn-photo");
  const btnKbStyle = document.getElementById("btn-kb-style");
  const kbStyleLabel = document.getElementById("kb-style-label");
  const btnFrow = document.getElementById("btn-frow");
  const btnBrightness = document.getElementById("btn-brightness");
  const brightnessLabel = document.getElementById("brightness-label");
  const btnHaptic = document.getElementById("btn-haptic");
  const btnSound = document.getElementById("btn-sound");
  const btnUnlock = document.getElementById("btn-unlock");
  const btnGuide = document.getElementById("btn-guide");
  const welcomeModal = document.getElementById("welcome-modal");
  const btnWelcomeStart = document.getElementById("btn-welcome-start");
  const btnWelcomeGuide = document.getElementById("btn-welcome-guide");
  const guideModal = document.getElementById("guide-modal");
  const btnGuideClose = document.getElementById("btn-guide-close");
  const btnFullscreen = document.getElementById("btn-fullscreen");
  const btnUnpair = document.getElementById("btn-unpair");
  const keysStrip = document.getElementById("keys-strip");
  const touchbarAppBtn = document.getElementById("touchbar-app");
  const touchbarMacrosEl = document.getElementById("touchbar-macros");
  const stripBtnText = document.getElementById("strip-btn-text");
  const stripBtnApps = document.getElementById("strip-btn-apps");
  const appsModal = document.getElementById("apps-modal");
  const appsList = document.getElementById("apps-list");
  const btnAppsTaskView = document.getElementById("btn-apps-taskview");
  const btnAppsRefresh = document.getElementById("btn-apps-refresh");
  const btnAppsClose = document.getElementById("btn-apps-close");
  const stripBtnFn = document.getElementById("strip-btn-fn");
  const glideBar = document.getElementById("glide-bar");
  const viewKeys = document.getElementById("view-keys");
  const viewPad = document.getElementById("view-pad");
  const viewNum = document.getElementById("view-num");
  const viewDeck = document.getElementById("view-deck");
  const deckPagesEl = document.getElementById("deck-pages");
  const deckGridEl = document.getElementById("deck-grid");
  const viewVibe = document.getElementById("view-vibe");
  const viewSend = document.getElementById("view-send");
  const vibeProfilesEl = document.getElementById("vibe-profiles");
  const vibePromptForm = document.getElementById("vibe-prompt-form");
  const vibePromptInput = document.getElementById("vibe-prompt-input");
  const vibeNlBtn = document.getElementById("vibe-nl-btn");
  const vibeActionsEl = document.getElementById("vibe-actions");
  const vibePromptsEl = document.getElementById("vibe-prompts");
  const vibeNavEl = document.getElementById("vibe-nav");
  const trackpadSurface = document.getElementById("trackpad-surface");
  const clipForm = document.getElementById("clip-form");
  const clipInput = document.getElementById("clip-input");
  const clipCount = document.getElementById("clip-count");
  const btnClipClear = document.getElementById("btn-clip-clear");
  const btnClipCopy = document.getElementById("btn-clip-copy");
  const btnClipPaste = document.getElementById("btn-clip-paste");
  const clipStatus = document.getElementById("clip-status");

  const syncClipCount = () => {
    if (clipCount && clipInput) {
      clipCount.textContent = `${clipInput.value.length.toLocaleString()} / 50,000`;
    }
  };
  if (clipInput) clipInput.addEventListener("input", syncClipCount);
  if (btnClipClear && clipInput) {
    btnClipClear.addEventListener("click", () => {
      buzz();
      clipInput.value = "";
      syncClipCount();
      if (clipStatus) {
        clipStatus.textContent = "";
        clipStatus.className = "send-status";
      }
      clipInput.focus();
    });
  }
  const fileInput = document.getElementById("file-input");
  const uploadStatus = document.getElementById("upload-status");
  const uploadList = document.getElementById("upload-list");

  function k(label, code, opts = {}) {
    return { label, code, ...opts };
  }

  const KEYBOARD_ROWS = [
    {
      fn: true,
      keys: [
        k("esc", "Escape", { w: 1.35, cls: "key-fn key-left" }),
        k("F1", "F1", { cls: "key-fn" }),
        k("F2", "F2", { cls: "key-fn" }),
        k("F3", "F3", { cls: "key-fn" }),
        k("F4", "F4", { cls: "key-fn" }),
        k("F5", "F5", { cls: "key-fn" }),
        k("F6", "F6", { cls: "key-fn" }),
        k("F7", "F7", { cls: "key-fn" }),
        k("F8", "F8", { cls: "key-fn" }),
        k("F9", "F9", { cls: "key-fn" }),
        k("F10", "F10", { cls: "key-fn" }),
        k("F11", "F11", { cls: "key-fn" }),
        k("F12", "F12", { cls: "key-fn" }),
        k("prtsc", "PrintScreen", { w: 0.85, cls: "key-fn" }),
        k("del", "Delete", { w: 0.8, cls: "key-fn key-right" }),
      ],
    },
    {
      keys: [
        k("`", "Backquote", { sub: "~" }),
        k("1", "1", { sub: "!" }),
        k("2", "2", { sub: "@" }),
        k("3", "3", { sub: "#" }),
        k("4", "4", { sub: "$" }),
        k("5", "5", { sub: "%" }),
        k("6", "6", { sub: "^" }),
        k("7", "7", { sub: "&" }),
        k("8", "8", { sub: "*" }),
        k("9", "9", { sub: "(" }),
        k("0", "0", { sub: ")" }),
        k("-", "Minus", { sub: "_" }),
        k("=", "Equal", { sub: "+" }),
        k("delete", "Backspace", { w: 2, cls: "key-mod key-right" }),
      ],
    },
    {
      keys: [
        k("tab", "Tab", { w: 1.5, cls: "key-mod key-left" }),
        ..."QWERTYUIOP".split("").map((c) => k(c, c, { alpha: true })),
        k("[", "BracketLeft", { sub: "{" }),
        k("]", "BracketRight", { sub: "}" }),
        k("\\", "Backslash", { w: 1.5, sub: "|" }),
      ],
    },
    {
      keys: [
        k("caps lock", "CapsLock", { w: 1.75, cls: "key-mod key-left key-caps" }),
        ..."ASDFGHJKL".split("").map((c) => k(c, c, { alpha: true })),
        k(";", "Semicolon", { sub: ":" }),
        k("'", "Quote", { sub: '"' }),
        k("return", "Enter", { w: 2.25, cls: "key-accent key-right" }),
      ],
    },
    {
      keys: [
        k("shift", "ShiftLeft", { w: 2.25, cls: "key-mod key-left", mod: "shift" }),
        ..."ZXCVBNM".split("").map((c) => k(c, c, { alpha: true })),
        k(",", "Comma", { sub: "<" }),
        k(".", "Period", { sub: ">" }),
        k("/", "Slash", { sub: "?" }),
        k("shift", "ShiftRight", { w: 2.75, cls: "key-mod key-right", mod: "shift" }),
      ],
    },
    {
      keys: [
        k("fn", "FnToggle", { w: 1, cls: "key-mod key-left", fnToggle: true }),
        k("ctrl", "ControlLeft", { w: 1, cls: "key-mod key-left", mod: "ctrl" }),
        k("alt", "AltLeft", { w: 1, cls: "key-mod key-left", mod: "alt" }),
        k("win", "MetaLeft", { w: 1.25, cls: "key-mod key-left", mod: "win" }),
        k("", "Space", { w: 5.5, cls: "key-space", ariaLabel: "Space" }),
        k("win", "MetaRight", { w: 1.25, cls: "key-mod key-right", mod: "win" }),
        k("alt", "AltRight", { w: 1, cls: "key-mod key-right", mod: "alt" }),
        k("", "ArrowLeft", { w: 1, cls: "key-mod key-arrow", arrow: "left", ariaLabel: "Left arrow" }),
        {
          stack: [
            k("", "ArrowUp", { cls: "key-mod key-half key-arrow", arrow: "up", ariaLabel: "Up arrow" }),
            k("", "ArrowDown", { cls: "key-mod key-half key-arrow", arrow: "down", ariaLabel: "Down arrow" }),
          ],
          w: 1,
        },
        k("", "ArrowRight", { w: 1, cls: "key-mod key-arrow", arrow: "right", ariaLabel: "Right arrow" }),
      ],
    },
  ];

  const KEY_ICON_PATHS = {
    prev: "M4 3v10M12 3.5 6 8l6 4.5z",
    play: "M4.5 3.2 12.2 8l-7.7 4.8z",
    next: "M12 3v10M4 3.5 10 8l-6 4.5z",
    volDown: "M3 6.2h2.6L9 3.5v9L5.6 9.8H3zM11.6 6.2a2.6 2.6 0 0 1 0 3.6",
    volMute: "M3 6.2h2.6L9 3.5v9L5.6 9.8H3zM11.4 6.2l3 3.6M14.4 6.2l-3 3.6",
    volUp: "M3 6.2h2.4L8.6 3.5v9L5.4 9.8H3zM11.1 6.3a2.4 2.4 0 0 1 0 3.4M13.2 4.5a4.8 4.8 0 0 1 0 7",
    backspace: "M13.5 4.2H6L2.4 8 6 11.8h7.5a1 1 0 0 0 1-1V5.2a1 1 0 0 0-1-1zM7.6 6.4l3.2 3.2M10.8 6.4l-3.2 3.2",
    undo: "M4.2 6.4H10a3.1 3.1 0 1 1 0 6.2H7.6M6.4 4 3.8 6.4l2.6 2.4",
    copy: "M6 5.5h6.5a1 1 0 0 1 1 1V13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM3.2 10.5V3.8a1 1 0 0 1 1-1h6.7",
    cut: "M4.8 11.8a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM4.8 7.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM6.2 6.7l6.4 5.1M6.2 9.3l6.4-5.1",
    paste: "M5.5 3.8h5M6 2.6h4a.8.8 0 0 1 .8.8v1.2H5.2V3.4a.8.8 0 0 1 .8-.8zM4.2 4.2H3.8a1 1 0 0 0-1 1v7.8a1 1 0 0 0 1 1h8.4a1 1 0 0 0 1-1V5.2a1 1 0 0 0-1-1h-.4",
    search: "M7.2 11.2a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM10.2 10.2l3 3",
    reload: "M12.5 8A4.5 4.5 0 1 1 11 4.6M12.5 3v2.5H10",
    plus: "M8 3.2v9.6M3.2 8h9.6",
    close: "M4 4l8 8M12 4l-8 8",
    back: "M10.2 3.2 5.4 8l4.8 4.8",
    fwd: "M5.8 3.2 10.6 8l-4.8 4.8",
    save: "M3.4 3.4h7.4l1.8 1.8v7.4H3.4zM5.6 3.4v3h4.2v-3M5.4 12.6V9.2h5.2v3.4",
    trash: "M3.6 4.8h8.8M6.2 4.8V3.2h3.6v1.6M4.8 4.8l.6 8h5.2l.6-8",
    fullscreen: "M3.2 6V3.2H6M10 3.2h2.8V6M12.8 10v2.8H10M6 12.8H3.2V10",
  };

  function makeIconSvg(name, size = 16) {
    const d = KEY_ICON_PATHS[name];
    if (!d) return null;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }

  const NAV_ROWS = [
    [k("Prev", "MediaPrev", { cls: "key-fn", icon: "prev" }), k("Play", "MediaPlayPause", { cls: "key-accent", icon: "play" }), k("Next", "MediaNext", { cls: "key-fn", icon: "next" })],
    [k("Vol-", "VolumeDown", { cls: "key-mod", icon: "volDown" }), k("Mute", "VolumeMute", { cls: "key-mod", icon: "volMute" }), k("Vol+", "VolumeUp", { cls: "key-mod", icon: "volUp" })],
    [k("Ins", "Insert", { cls: "key-mod" }), k("Home", "Home", { cls: "key-mod" }), k("PgUp", "PageUp", { cls: "key-mod" })],
    [k("Del", "Delete", { cls: "key-mod" }), k("End", "End", { cls: "key-mod" }), k("PgDn", "PageDown", { cls: "key-mod" })],
    [{ gap: 1 }, k("Up", "ArrowUp", { cls: "key-mod", arrow: "up" }), { gap: 1 }],
    [k("Left", "ArrowLeft", { cls: "key-mod", arrow: "left" }), k("Down", "ArrowDown", { cls: "key-mod", arrow: "down" }), k("Right", "ArrowRight", { cls: "key-mod", arrow: "right" })],
  ];

  const NUMPAD_ROWS = [
    [k("Num", "NumLock", { cls: "key-mod" }), k("÷", "NumpadDivide", { cls: "key-mod" }), k("×", "NumpadMultiply", { cls: "key-mod" }), k("Backspace", "Backspace", { cls: "key-mod", icon: "backspace" })],
    [k("7", "Numpad7", { cls: "key-num" }), k("8", "Numpad8", { cls: "key-num" }), k("9", "Numpad9", { cls: "key-num" }), k("−", "NumpadSubtract", { cls: "key-mod" })],
    [k("4", "Numpad4", { cls: "key-num" }), k("5", "Numpad5", { cls: "key-num" }), k("6", "Numpad6", { cls: "key-num" }), k("+", "NumpadAdd", { cls: "key-mod" })],
    [k("1", "Numpad1", { cls: "key-num" }), k("2", "Numpad2", { cls: "key-num" }), k("3", "Numpad3", { cls: "key-num" }), k("Tab", "Tab", { cls: "key-mod" })],
    [k("0", "Numpad0", { w: 2, cls: "key-num" }), k(".", "NumpadDecimal", { cls: "key-num" }), k("Enter", "NumpadEnter", { cls: "key-accent" })],
  ];

  const MOD_SOUND_CODES = new Set([
    "Enter", "NumpadEnter", "Backspace", "Tab", "CapsLock", "Escape", "Delete", "FnToggle",
  ]);
  function keySoundKind(code) {
    if (code === "space" || code === "Space") return "space";
    if (code === "mod" || MOD_BY_CODE[code] || MOD_SOUND_CODES.has(code)) return "mod";
    return "alpha";
  }

  function getAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  let audioCtx = null;
  function playKeyClick(kindOrCode) {
    if (!state.sound) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const kind = keySoundKind(kindOrCode);
      const jitter = kind === "alpha" ? 0.96 + Math.random() * 0.08 : 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      if (kind === "space") {
        // Deeper hollow stabilizer thock
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.032);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.042);
      } else if (kind === "mod") {
        // Firmer deeper thud for modifiers and wide action keys
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(74, now + 0.025);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.034);
      } else {
        // Crisp tactile switch down-stroke with organic ±4% pitch variance
        osc.frequency.setValueAtTime(245 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(96 * jitter, now + 0.02);
        gain.gain.setValueAtTime(0.095, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.028);
      }
    } catch {}
  }

  function playKeyRelease(kindOrCode) {
    if (!state.sound) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const kind = keySoundKind(kindOrCode);
      const jitter = kind === "alpha" ? 0.96 + Math.random() * 0.08 : 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const f0 = kind === "space" ? 210 : kind === "mod" ? 280 : 390 * jitter;
      const f1 = kind === "space" ? 145 : kind === "mod" ? 190 : 250 * jitter;
      const vol = kind === "space" ? 0.036 : kind === "mod" ? 0.032 : 0.028;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.011);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.012);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.014);
    } catch {}
  }

  function buzz() {
    if (!state.haptic) return;
    if (window.TabKeysNative && typeof window.TabKeysNative.haptic === "function") {
      try {
        window.TabKeysNative.haptic();
        return;
      } catch {}
    }
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(7);
    }
  }

  function setStatus(text, kind = "") {
    statusText.textContent = text;
    statusText.className = "status-text" + (kind ? ` is-${kind}` : "");
  }

  function showPairScreen(message = "") {
    state.online = false;
    stopHeartbeat();
    closeSocket();
    deck.hidden = true;
    pairScreen.hidden = false;
    if (message) {
      pairError.textContent = message;
      pairError.hidden = false;
    } else {
      pairError.hidden = true;
    }
    pinInput.focus();
  }

  function showDeck() {
    pairScreen.hidden = true;
    deck.hidden = false;
    state.online = true;
    updateModStatus();
    connectSocket();
    startHeartbeat();
    if (knownPcVersion) {
      syncPeerVersion(knownPcVersion);
    } else if (window.TabKeysNative) {
      fetch("/api/health", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((info) => {
          if (info && typeof info.version === "string" && info.version.trim()) {
            knownPcVersion = info.version.trim();
            syncPeerVersion(knownPcVersion);
          }
        })
        .catch(() => {});
    }
  }

  let heartbeatTimer = null;
  let ws = null;
  let wsRetryTimer = null;
  let wsRetryMs = 500;

  function closeSocket() {
    if (wsRetryTimer) {
      clearTimeout(wsRetryTimer);
      wsRetryTimer = null;
    }
    if (ws) {
      const old = ws;
      ws = null;
      try { old.close(); } catch {}
    }
  }

  function connectSocket() {
    if (deck.hidden || typeof WebSocket === "undefined") return;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    let sock;
    try {
      sock = new WebSocket(`${proto}//${location.host}/ws`);
    } catch {
      return;
    }
    ws = sock;
    sock.addEventListener("open", () => {
      if (ws !== sock) return;
      wsRetryMs = 250;
      state.online = true;
      updateModStatus();
    });
    sock.addEventListener("message", (ev) => {
      if (ws !== sock) return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg && msg.type === "unpaired") {
        state.token = "";
        sessionStorage.removeItem(TOKEN_KEY);
        resetModVisuals();
        showPairScreen("Session ended. Enter the pairing PIN again.");
      } else if (msg && msg.type === "pong") {
        if (msg.app) setTouchBarApp(msg.app);
        if (msg.vibe) setAutoVibeProfile(msg.vibe);
      } else if (msg && msg.type === "error" && msg.error) {
        setStatus(msg.error, "error");
      }
    });
    sock.addEventListener("close", () => {
      if (ws !== sock) return;
      ws = null;
      resetModVisuals();
      if (!deck.hidden) {
        setStatus("Reconnecting…", "");
        if (wsRetryTimer) clearTimeout(wsRetryTimer);
        wsRetryTimer = setTimeout(() => {
          wsRetryTimer = null;
          connectSocket();
        }, wsRetryMs);
        wsRetryMs = Math.min(4000, wsRetryMs * 2);
      }
    });
  }

  async function pingSession() {
    if (deck.hidden || document.hidden) return;
    if (typeof refreshTouchbarTaskbar === "function") refreshTouchbarTaskbar();
    // Skip HTTP polling while WebSocket is live (instant ping keeps session warm).
    if (ws && ws.readyState === WebSocket.OPEN) {
      try { ws.send('{"type":"ping"}'); } catch {}
      return;
    }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 3000);
    try {
      const headers = {};
      if (state.token) headers["X-TabKeys-Token"] = state.token;
      const res = await fetch("/api/session", {
        headers,
        credentials: "same-origin",
        cache: "no-store",
        signal: ac.signal,
      });
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      if (!data.paired) {
        state.token = "";
        sessionStorage.removeItem(TOKEN_KEY);
        resetModVisuals();
        showPairScreen("Session ended. Enter the pairing PIN again.");
        return;
      }
      if (!state.online) {
        state.online = true;
        updateModStatus();
      }
      if (data.app) setTouchBarApp(data.app);
      if (data.vibe) setAutoVibeProfile(data.vibe);
    } catch {
      state.online = false;
      setStatus("Offline", "error");
    } finally {
      clearTimeout(timer);
    }
  }

  const BRIGHTNESS_KEY = "tabkeys_brightness";
  const BRIGHTNESS_PRESETS = [
    { id: "comfort", label: "Comfort", value: 0.35 },
    { id: "night", label: "Night", value: 0.15 },
    { id: "balanced", label: "Balanced", value: 0.6 },
    { id: "system", label: "System", value: -1 },
  ];
  let brightnessIdx = Math.max(
    0,
    BRIGHTNESS_PRESETS.findIndex((p) => p.id === (localStorage.getItem(BRIGHTNESS_KEY) || "comfort"))
  );
  let screenDimmed = false;

  function applyAppBrightness(value) {
    if (window.TabKeysNative && typeof window.TabKeysNative.setBrightness === "function") {
      try {
        window.TabKeysNative.setBrightness(value);
      } catch {}
    }
  }

  function syncBrightnessUi() {
    const preset = BRIGHTNESS_PRESETS[brightnessIdx];
    if (brightnessLabel) brightnessLabel.textContent = preset.label;
    if (!screenDimmed) applyAppBrightness(preset.value);
  }

  syncBrightnessUi();
  if (btnBrightness) {
    btnBrightness.addEventListener("click", () => {
      buzz();
      brightnessIdx = (brightnessIdx + 1) % BRIGHTNESS_PRESETS.length;
      localStorage.setItem(BRIGHTNESS_KEY, BRIGHTNESS_PRESETS[brightnessIdx].id);
      screenDimmed = false;
      syncBrightnessUi();
    });
  }

  let lastUserActivityMs = Date.now();
  let lastHeartbeatMs = 0;

  document.addEventListener("pointerdown", () => {
    lastUserActivityMs = Date.now();
    if (screenDimmed) {
      screenDimmed = false;
      applyAppBrightness(BRIGHTNESS_PRESETS[brightnessIdx].value);
    }
  }, { passive: true });

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      const now = Date.now();
      const idleMs = now - lastUserActivityMs;
      // Auto-dim to 8% after 45s untouched to save battery, screen, and eyes.
      if (!deck.hidden && !document.hidden && idleMs > 45_000 && !screenDimmed) {
        screenDimmed = true;
        applyAppBrightness(0.08);
      }
      const idle = idleMs > 60_000;
      if (idle && now - lastHeartbeatMs < 15_000) return;
      lastHeartbeatMs = now;
      pingSession();
    }, 4000);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  window.addEventListener("online", pingSession);
  window.addEventListener("offline", () => {
    state.online = false;
    if (!deck.hidden) setStatus("Offline", "error");
  });

  async function apiPost(path, body) {
    const headers = { "Content-Type": "application/json" };
    if (state.token) {
      headers["X-TabKeys-Token"] = state.token;
    }
    const res = await fetch(path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      credentials: "same-origin",
      keepalive: body.type === "release_all",
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== "/api/pair") {
      state.token = "";
      sessionStorage.removeItem(TOKEN_KEY);
      resetModVisuals();
      showPairScreen("Session ended. Enter the pairing PIN again.");
      return null;
    }
    return { status: res.status, data };
  }

  // Coalescing FIFO queue: first key sends immediately, queued keys batch into one HTTP round-trip.
  const pendingQueue = [];
  let flushingQueue = false;

  async function flushInputQueue() {
    if (flushingQueue) return;
    flushingQueue = true;
    try {
      while (pendingQueue.length > 0) {
        const chunk = pendingQueue.splice(0, 32);
        const body =
          chunk.length === 1
            ? chunk[0].payload
            : { type: "batch", actions: chunk.map((item) => item.payload) };
        let ok = false;
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify(body));
            ok = true;
            state.online = true;
            updateModStatus();
          } catch {
            ok = false;
          }
        }
        if (!ok) {
          try {
            const result = await apiPost("/api/input", body);
            if (result && result.data.ok) {
              ok = true;
              state.online = true;
              updateModStatus();
            } else if (result) {
              setStatus(result.data.error || "Send error", "error");
            }
          } catch {
            state.online = false;
            setStatus("Offline", "error");
          }
        }
        for (const item of chunk) {
          item.resolve(ok);
        }
      }
    } finally {
      flushingQueue = false;
    }
  }

  function sendInput(payload) {
    return new Promise((resolve) => {
      pendingQueue.push({ payload, resolve });
      flushInputQueue();
    });
  }

  function activeArmedMods() {
    return Object.entries(state.mods)
      .filter(([, s]) => s === "armed")
      .map(([m]) => m);
  }

  function lockedMods() {
    return Object.entries(state.mods)
      .filter(([, s]) => s === "locked")
      .map(([m]) => m);
  }

  function updateModStatus() {
    if (!state.online) {
      setStatus("Offline", "error");
      return;
    }
    const locked = lockedMods();
    const armed = activeArmedMods();
    if (locked.length) {
      setStatus(`Lock: ${locked.join("+").toUpperCase()}`, "locked");
    } else if (armed.length) {
      setStatus(`Next: ${armed.join("+").toUpperCase()}`, "locked");
    } else {
      setStatus("Connected", "ok");
    }
  }

  function syncModButtons() {
    document.querySelectorAll(".key[data-mod]").forEach((el) => {
      const m = el.dataset.mod;
      el.dataset.state = state.mods[m] || "off";
    });
    document.querySelectorAll(".key[data-code='CapsLock']").forEach((el) => {
      el.dataset.state = state.caps ? "locked" : "off";
    });
    // MacBook-style: letter caps always show clean uppercase legends.
    document.querySelectorAll(".key[data-alpha='1']").forEach((el) => {
      el.textContent = el.dataset.code.toUpperCase();
    });
    document.querySelectorAll(".key[data-fn-toggle='1']").forEach((el) => {
      el.dataset.state = state.showFrow ? "armed" : "off";
    });
    updateModStatus();
  }

  function toggleFnRow() {
    state.showFrow = !state.showFrow;
    localStorage.setItem(FROW_KEY, state.showFrow ? "1" : "0");
    setToggleState(btnFrow, state.showFrow);
    if (stripBtnFn) stripBtnFn.setAttribute("aria-pressed", String(state.showFrow));
    viewKeys.querySelectorAll(".kb-row.is-fn").forEach((r) => {
      r.hidden = !state.showFrow;
    });
    invalidateKeyRects();
    syncModButtons();
  }

  function resetModVisuals() {
    state.mods = { ctrl: "off", shift: "off", alt: "off", win: "off" };
    syncModButtons();
  }

  function releaseAll() {
    resetModVisuals();
    sendInput({ type: "release_all" });
  }

  function releaseArmedMods() {
    const armed = activeArmedMods();
    if (!armed.length) return;
    for (const m of armed) {
      state.mods[m] = "off";
      sendInput({ type: "mod", code: m, down: false });
    }
    syncModButtons();
  }

  function handleModifierTap(mod) {
    const now = performance.now();
    const dt = now - state.lastModTap[mod];
    if (dt < 45) return; // ignore ghost touch bounce so Ctrl/Shift/Alt/Win never accidentally lock
    const current = state.mods[mod];
    const isDouble = dt < DOUBLE_TAP_MS;
    state.lastModTap[mod] = now;

    if (current === "off") {
      state.mods[mod] = "armed";
      sendInput({ type: "mod", code: mod, down: true });
    } else if (current === "armed") {
      if (isDouble) {
        state.mods[mod] = "locked";
      } else {
        state.mods[mod] = "off";
        sendInput({ type: "mod", code: mod, down: false });
      }
    } else {
      state.mods[mod] = "off";
      sendInput({ type: "mod", code: mod, down: false });
    }
    syncModButtons();
  }

  function clearGlideBar() {
    glideBar.hidden = true;
    glideBar.replaceChildren();
    state.lastGlide = null;
  }

  function applyCase(word, shiftArmed, shiftLocked, caps) {
    if (shiftLocked || caps) return word.toUpperCase();
    if (shiftArmed) return word[0].toUpperCase() + word.slice(1);
    return word;
  }

  const FREQ_KEY = "tabkeys_word_freq";
  const FREQ_MAX_WORDS = 300;
  let wordFreq = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(FREQ_KEY) || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) wordFreq = parsed;
  } catch {}

  const BIGRAM_KEY = "tabkeys_bigrams";
  const BIGRAM_MAX_PREV = 120;
  let userBigrams = {};
  try {
    const bp = JSON.parse(localStorage.getItem(BIGRAM_KEY) || "{}");
    if (bp && typeof bp === "object" && !Array.isArray(bp)) userBigrams = bp;
  } catch {}

  const NEXT_WORD_MAP = {
    // English everyday pairs
    how: ["are", "is", "to"],
    what: ["is", "are", "about"],
    thank: ["you", "so", "for"],
    thanks: ["for", "a", "lot"],
    good: ["morning", "night", "job"],
    let: ["me", "us", "know"],
    i: ["am", "have", "will"],
    can: ["you", "we", "i"],
    please: ["send", "check", "wait"],
    see: ["you", "if", "the"],
    have: ["a", "to", "you"],
    you: ["are", "can", "have"],
    this: ["is", "one", "will"],
    will: ["be", "check", "send"],
    want: ["to", "you", "it"],
    need: ["to", "help", "some"],
    on: ["the", "my", "it"],
    in: ["the", "this", "a"],
    to: ["the", "be", "do"],
    // Hinglish everyday pairs
    kya: ["hua", "hai", "kar"],
    kaise: ["ho", "hai", "kare"],
    kahan: ["ho", "hai", "ja"],
    abhi: ["nahi", "tak", "bhej"],
    bahut: ["accha", "badiya", "zyada"],
    thoda: ["ruk", "time", "wait"],
    koi: ["baat", "problem", "nahi"],
    sab: ["thik", "badhiya", "sahi"],
    accha: ["hai", "tha", "lagta"],
    acha: ["hai", "thik", "bhai"],
    main: ["abhi", "kar", "bhej"],
    mein: ["abhi", "kar", "bhej"],
    tum: ["kaise", "kahan", "kya"],
    aap: ["kaise", "kahan", "batao"],
    bhai: ["kya", "ek", "please"],
    yaar: ["kya", "ek", "sun"],
    chalo: ["thik", "abhi", "chal"],
    kar: ["raha", "do", "diya"],
    bata: ["do", "na", "kya"],
    pata: ["nahi", "hai", "chala"],
    samajh: ["gaya", "nahi", "aaya"],
    jaldi: ["karo", "aao", "bhej"],
    kal: ["milte", "subah", "dekhte"],
    aaj: ["raat", "subah", "ka"],
    nahi: ["hai", "hua", "pata"],
    thik: ["hai", "tha", "ho"],
    theek: ["hai", "tha", "ho"],
    mujhe: ["bhi", "pata", "nahi"],
    baat: ["karo", "hai", "nahi"],
  };

  function learnBigram(prev, next) {
    const p = (prev || "").toLowerCase().trim();
    const n = (next || "").toLowerCase().trim();
    if (!p || n.length < 2 || !/^[a-z]+$/.test(p) || !/^[a-z]+$/.test(n)) return;
    if (!userBigrams[p] || typeof userBigrams[p] !== "object") userBigrams[p] = {};
    userBigrams[p][n] = (userBigrams[p][n] || 0) + 1;
    const keys = Object.keys(userBigrams);
    if (keys.length > BIGRAM_MAX_PREV) delete userBigrams[keys[0]];
    try { localStorage.setItem(BIGRAM_KEY, JSON.stringify(userBigrams)); } catch {}
  }

  function getNextWordSuggestions(prevWord, limit = 3) {
    const p = (prevWord || "").toLowerCase().trim();
    if (!p) return [];
    const out = [];
    const seen = new Set();
    const learned = userBigrams[p];
    if (learned && typeof learned === "object") {
      const ranked = Object.entries(learned).sort((a, b) => b[1] - a[1]);
      for (const [w] of ranked) {
        if (out.length >= limit) break;
        if (!seen.has(w)) {
          seen.add(w);
          out.push(w);
        }
      }
    }
    const base = NEXT_WORD_MAP[p];
    if (base) {
      for (const w of base) {
        if (out.length >= limit) break;
        if (!seen.has(w)) {
          seen.add(w);
          out.push(w);
        }
      }
    }
    return out;
  }

  function renderNextWordSuggestions(prevWord) {
    if (!state.suggest) {
      clearGlideBar();
      return;
    }
    const nexts = getNextWordSuggestions(prevWord, 3);
    if (!nexts.length) {
      clearGlideBar();
      return;
    }
    glideBar.replaceChildren();
    state.lastGlide = null;
    nexts.forEach((word, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "glide-chip" + (idx === 0 ? " is-top" : "");
      chip.setAttribute("role", "option");
      chip.setAttribute("aria-selected", String(idx === 0));
      chip.textContent = word;
      chip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        buzz();
        bumpWordFreq(word);
        learnBigram(prevWord, word);
        state.lastWord = word;
        state.currentWord = "";
        state.wordCapMode = "lower";
        sendInput({ type: "text", text: word + " " });
        renderNextWordSuggestions(word);
      });
      glideBar.appendChild(chip);
    });
    glideBar.hidden = false;
  }

  function bumpWordFreq(word) {
    const w = (word || "").toLowerCase().trim();
    if (w.length < 2 || !/^[a-z]+$/.test(w)) return;
    wordFreq[w] = (wordFreq[w] || 0) + 1;
    const keys = Object.keys(wordFreq);
    if (keys.length > FREQ_MAX_WORDS) {
      keys.sort((a, b) => (wordFreq[a] || 0) - (wordFreq[b] || 0));
      for (let i = 0; i < keys.length - FREQ_MAX_WORDS; i += 1) delete wordFreq[keys[i]];
    }
    try { localStorage.setItem(FREQ_KEY, JSON.stringify(wordFreq)); } catch {}
  }

  function isOneEditOrSwap(a, b) {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la === lb) {
      let diff = -1;
      for (let i = 0; i < la; i += 1) {
        if (a[i] !== b[i]) {
          if (diff === -1) {
            diff = i;
          } else if (i === diff + 1 && a[diff] === b[i] && a[i] === b[diff]) {
            // Single adjacent transposition (e.g. "teh" -> "the")
            return a.slice(i + 1) === b.slice(i + 1);
          } else {
            return false;
          }
        }
      }
      return diff !== -1;
    }
    const s = la < lb ? a : b;
    const l = la < lb ? b : a;
    let i = 0;
    let j = 0;
    let skipped = false;
    while (i < s.length && j < l.length) {
      if (s[i] === l[j]) {
        i += 1;
        j += 1;
      } else if (!skipped) {
        skipped = true;
        j += 1;
      } else {
        return false;
      }
    }
    return true;
  }

  const HINGLISH_SHORTCUTS = {
    nhi: "nahi",
    bht: "bahut",
    kch: "kuch",
    mtlb: "matlab",
    mjhe: "mujhe",
    tjh: "tujhe",
    smjh: "samajh",
    kro: "karo",
    krna: "karna",
    rha: "raha",
    rhi: "rahi",
    rhe: "rahe",
    gya: "gaya",
    gyi: "gayi",
    gye: "gaye",
    thk: "thik",
    jld: "jaldi",
    zyda: "zyada",
    lkn: "lekin",
    bta: "bata",
    pta: "pata",
    btao: "batao",
    skta: "sakta",
    skti: "sakti",
    chhiye: "chahiye",
    dkn: "dekhna",
    yr: "yaar",
    hn: "haan",
    fr: "phir",
    sb: "sab",
    bt: "baat",
    jb: "jab",
    tb: "tab",
    kb: "kab",
    tm: "tum",
    hm: "hum",
    plz: "please",
    sr: "sorry",
  };

  function getPrefixSuggestions(prefix, limit = 3) {
    const words = window.TABKEYS_WORDS;
    if (!words || prefix.length < 2) return [];
    const low = prefix.toLowerCase();
    const seen = new Set();
    const exact = [];
    const fuzzy = [];

    const shortcut = HINGLISH_SHORTCUTS[low];
    if (shortcut) {
      seen.add(shortcut);
      exact.push({ w: shortcut, score: 1e9, replace: true });
    }

    for (let rank = 0; rank < words.length; rank += 1) {
      const w = words[rank];
      if (w.length > low.length && w.startsWith(low) && !seen.has(w)) {
        seen.add(w);
        const uf = wordFreq[w] || 0;
        const lenGap = w.length - low.length;
        // Personal frequency dominates, then common rank, then shorter completions.
        const score = uf * 10000 - Math.min(rank, 1500) - lenGap * 18;
        exact.push({ w, score, replace: false });
      }
    }

    exact.sort((a, b) => b.score - a.score);
    const out = exact.slice(0, limit);

    if (out.length < limit && low.length >= 3) {
      for (let rank = 0; rank < Math.min(words.length, 3500); rank += 1) {
        const w = words[rank];
        if (seen.has(w) || w === low) continue;
        if (isOneEditOrSwap(low, w)) {
          seen.add(w);
          const uf = wordFreq[w] || 0;
          fuzzy.push({ w, score: uf * 10000 - rank, replace: true });
        }
      }
      fuzzy.sort((a, b) => b.score - a.score);
      for (const item of fuzzy) {
        if (out.length >= limit) break;
        out.push(item);
      }
    }
    return out;
  }

  function formatByWordCase(word, mode) {
    if (mode === "upper") return word.toUpperCase();
    if (mode === "title") return word[0].toUpperCase() + word.slice(1);
    return word;
  }

  let suggestRaf = 0;
  function scheduleTypingSuggestions() {
    if (suggestRaf) return;
    suggestRaf = requestAnimationFrame(() => {
      suggestRaf = 0;
      renderTypingSuggestions();
    });
  }

  function renderTypingSuggestions() {
    if (!state.suggest || state.currentWord.length < 2) {
      clearGlideBar();
      return;
    }
    const matches = getPrefixSuggestions(state.currentWord, 3);
    if (!matches.length) {
      clearGlideBar();
      return;
    }
    const typedLen = state.currentWord.length;
    glideBar.replaceChildren();
    state.lastGlide = null;
    matches.forEach(({ w: rawWord, replace }, idx) => {
      const display = formatByWordCase(rawWord, state.wordCapMode);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "glide-chip" + (idx === 0 ? " is-top" : "");
      chip.setAttribute("role", "option");
      chip.setAttribute("aria-selected", String(idx === 0));
      chip.textContent = display;
      chip.addEventListener("pointerdown", async (e) => {
        e.preventDefault();
        buzz();
        bumpWordFreq(rawWord);
        learnBigram(state.lastWord, rawWord);
        state.lastWord = rawWord.toLowerCase();
        state.currentWord = "";
        state.wordCapMode = "lower";
        clearGlideBar();
        if (replace) {
          for (let i = 0; i < typedLen; i += 1) {
            await sendInput({ type: "key", code: "Backspace", mods: [] });
          }
          await sendInput({ type: "text", text: display + " " });
        } else {
          sendInput({ type: "text", text: display.slice(typedLen) + " " });
        }
        renderNextWordSuggestions(rawWord);
      });
      glideBar.appendChild(chip);
    });
    glideBar.hidden = false;
  }

  function fireKey(code) {
    state.justGlided = false;
    const isAlpha = code.length === 1 && code >= "A" && code <= "Z";
    const mods = activeArmedMods();
    const hasShortcutMod = hasNonShiftMod();

    if (code === "CapsLock") {
      state.caps = !state.caps;
      sendInput({ type: "key", code, mods: [] });
      syncModButtons();
      return;
    }

    const lastTap = state._lastTap || { code: "", at: 0 };
    const now = performance.now();
    if (lastTap.code === code && now - lastTap.at < 40) return;
    state._lastTap = { code, at: now };

    sendInput({ type: "key", code, mods });
    if (mods.length) {
      releaseArmedMods();
    }

    if (hasShortcutMod || !state.suggest) {
      state.currentWord = "";
      state.wordCapMode = "lower";
      clearGlideBar();
      return;
    }

    if (isAlpha) {
      if (state.currentWord.length === 0) {
        if (state.caps || mods.includes("shift") || state.mods.shift === "locked") {
          state.wordCapMode = state.caps || state.mods.shift === "locked" ? "upper" : "title";
        } else {
          state.wordCapMode = "lower";
        }
      }
      state.currentWord += code.toLowerCase();
      scheduleTypingSuggestions();
    } else if (code === "Backspace") {
      if (state.currentWord.length > 0) {
        state.currentWord = state.currentWord.slice(0, -1);
        scheduleTypingSuggestions();
      } else {
        clearGlideBar();
      }
    } else if (code === "Space") {
      const finished = state.currentWord;
      state.currentWord = "";
      state.wordCapMode = "lower";
      if (finished) {
        bumpWordFreq(finished);
        learnBigram(state.lastWord, finished);
        state.lastWord = finished.toLowerCase();
        renderNextWordSuggestions(finished);
      } else {
        clearGlideBar();
      }
    } else {
      state.currentWord = "";
      state.wordCapMode = "lower";
      clearGlideBar();
    }
  }

  function hasNonShiftMod() {
    return (
      state.mods.ctrl !== "off" ||
      state.mods.alt !== "off" ||
      state.mods.win !== "off"
    );
  }

  let glideCanvas = null;
  let keyPopEl = null;
  let keyPopTimer = null;
  let activeGlide = null;
  let cachedAccent = "";
  let keyRectCache = new WeakMap();
  let viewKeysRect = null;
  let glideRaf = 0;
  const pendingTaps = new Map();

  function invalidateKeyRects() {
    keyRectCache = new WeakMap();
    viewKeysRect = null;
    cachedAccent = "";
  }

  window.addEventListener("resize", invalidateKeyRects, { passive: true });
  window.addEventListener("orientationchange", invalidateKeyRects, { passive: true });

  function getCachedViewRect() {
    if (!viewKeysRect) viewKeysRect = viewKeys.getBoundingClientRect();
    return viewKeysRect;
  }

  function showKeyPop(btn, label) {
    if (!label) return;
    if (!keyPopEl) {
      keyPopEl = document.createElement("div");
      keyPopEl.className = "key-pop";
      keyPopEl.setAttribute("aria-hidden", "true");
    }
    if (keyPopEl.parentElement !== viewKeys) {
      viewKeys.appendChild(keyPopEl);
    }
    if (keyPopTimer) {
      clearTimeout(keyPopTimer);
      keyPopTimer = null;
    }
    const pr = getCachedViewRect();
    let r = keyRectCache.get(btn);
    if (!r) {
      r = btn.getBoundingClientRect();
      keyRectCache.set(btn, r);
    }
    const x = r.left + r.width / 2 - pr.left;
    const y = r.top - pr.top - 6;
    keyPopEl.textContent = label;
    keyPopEl.style.transform = `translate3d(${x}px, ${y}px, 0) translate3d(-50%, -100%, 0)`;
    keyPopEl.classList.add("is-visible");
  }

  function hideKeyPop(delayMs = 0) {
    if (!keyPopEl) return;
    if (keyPopTimer) clearTimeout(keyPopTimer);
    if (delayMs > 0) {
      keyPopTimer = setTimeout(() => {
        keyPopEl?.classList.remove("is-visible");
        keyPopTimer = null;
      }, delayMs);
    } else {
      keyPopEl.classList.remove("is-visible");
      keyPopTimer = null;
    }
  }

  function flushPendingTaps() {
    for (const g of pendingTaps.values()) {
      if (g.repeatDelay) {
        clearTimeout(g.repeatDelay);
        g.repeatDelay = null;
      }
      if (g.repeatTimer) {
        clearInterval(g.repeatTimer);
        g.repeatTimer = null;
      }
      g.startEl.classList.remove("is-down");
      fireKey(g.startCode);
    }
    pendingTaps.clear();
    if (activeGlide && !activeGlide.gliding) {
      if (activeGlide.repeatDelay) {
        clearTimeout(activeGlide.repeatDelay);
        activeGlide.repeatDelay = null;
      }
      if (activeGlide.repeatTimer) {
        clearInterval(activeGlide.repeatTimer);
        activeGlide.repeatTimer = null;
      }
      activeGlide = null;
    }
  }
  let fadeTimer = null;

  function ensureGlideCanvas() {
    if (!glideCanvas) {
      glideCanvas = document.createElement("canvas");
      glideCanvas.className = "glide-canvas";
      glideCanvas.setAttribute("aria-hidden", "true");
    }
    if (glideCanvas.parentElement !== viewKeys) {
      viewKeys.appendChild(glideCanvas);
    }
    return glideCanvas;
  }

  function drawGlideTrail(ptsPx, rect) {
    const cv = ensureGlideCanvas();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
    cv.classList.remove("is-fading");
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    if (ptsPx.length < 2) return;

    if (!cachedAccent) {
      cachedAccent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#e05a2b";
    }
    const start = Math.max(0, ptsPx.length - 56);
    const n = ptsPx.length - 1 - start;
    if (n < 1) return;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = cachedAccent;

    // Two passes: soft ambient accent glow, then crisp tapered core with quadratic midpoint smoothing.
    const drawRibbon = (glow) => {
      for (let i = start + 1; i < ptsPx.length; i += 1) {
        const t = (i - start) / n;
        const ease = t * t;
        const p0 = ptsPx[i - 1];
        const p1 = ptsPx[i];
        const p2 = i + 1 < ptsPx.length ? ptsPx[i + 1] : p1;
        const m0x = i === start + 1 ? p0.x : (p0.x + p1.x) * 0.5;
        const m0y = i === start + 1 ? p0.y : (p0.y + p1.y) * 0.5;
        const m1x = i + 1 < ptsPx.length ? (p1.x + p2.x) * 0.5 : p1.x;
        const m1y = i + 1 < ptsPx.length ? (p1.y + p2.y) * 0.5 : p1.y;

        ctx.globalAlpha = glow ? 0.16 * ease : 0.92 * Math.pow(t, 1.35);
        ctx.lineWidth = glow ? 6 + 14 * ease : 1.5 + 8.5 * ease;
        ctx.beginPath();
        ctx.moveTo(m0x, m0y);
        ctx.quadraticCurveTo(p1.x, p1.y, m1x, m1y);
        ctx.stroke();
      }
    };
    drawRibbon(true);
    drawRibbon(false);

    // Crisp fingertip anchor dot at the active head of the trail.
    const head = ptsPx[ptsPx.length - 1];
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = cachedAccent;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = "#fffaf5";
    ctx.beginPath();
    ctx.arc(head.x, head.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function fadeGlideTrail() {
    if (!glideCanvas) return;
    glideCanvas.classList.add("is-fading");
    if (fadeTimer) clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      if (glideCanvas) {
        const ctx = glideCanvas.getContext("2d");
        ctx.clearRect(0, 0, glideCanvas.width, glideCanvas.height);
        glideCanvas.classList.remove("is-fading");
      }
      fadeTimer = null;
    }, 230);
  }

  function getAlphaCenters(rect) {
    const centers = {};
    viewKeys.querySelectorAll(".key[data-alpha='1']").forEach((el) => {
      const r = el.getBoundingClientRect();
      centers[el.dataset.code.toLowerCase()] = {
        x: (r.left + r.width / 2 - rect.left) / rect.width,
        y: (r.top + r.height / 2 - rect.top) / rect.height,
      };
    });
    return centers;
  }

  function renderGlideSuggestions(candidates, prefixSpace) {
    glideBar.replaceChildren();
    if (!candidates.length) {
      glideBar.hidden = true;
      return;
    }
    candidates.forEach((word, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "glide-chip" + (idx === 0 ? " is-top" : "");
      chip.setAttribute("role", "option");
      chip.setAttribute("aria-selected", String(idx === 0));
      chip.textContent = word;
      chip.addEventListener("click", async () => {
        if (!state.lastGlide || word === state.lastGlide.word) return;
        buzz();
        const prevLen = state.lastGlide.sent.length;
        const nextSent = (prefixSpace ? " " : "") + word;
        for (let i = 0; i < prevLen; i += 1) {
          await sendInput({ type: "key", code: "Backspace", mods: [] });
        }
        await sendInput({ type: "text", text: nextSent });
        bumpWordFreq(word);
        state.lastGlide = { word, sent: nextSent };
        state.justGlided = true;
        glideBar.querySelectorAll(".glide-chip").forEach((c) => {
          const active = c === chip;
          c.classList.toggle("is-top", active);
          c.setAttribute("aria-selected", String(active));
        });
      });
      glideBar.appendChild(chip);
    });
    glideBar.hidden = false;
  }

  async function finishGlide(g) {
    fadeGlideTrail();
    const normPts = g.points.map((p) => ({ x: p.x / g.rect.width, y: p.y / g.rect.height }));
    const centers = getAlphaCenters(g.rect);
    const matches =
      window.TabKeysGlide && window.TABKEYS_WORDS
        ? window.TabKeysGlide.matchGlide(normPts, centers, window.TABKEYS_WORDS, 3, wordFreq)
        : [];
    if (!matches.length) {
      setStatus("No word match");
      return;
    }

    const shiftArmed = state.mods.shift === "armed";
    const shiftLocked = state.mods.shift === "locked";
    const cased = matches.map((w) => applyCase(w, shiftArmed, shiftLocked, state.caps));
    const prefixSpace = state.justGlided;
    const sent = (prefixSpace ? " " : "") + cased[0];

    if (shiftArmed) {
      state.mods.shift = "off";
      sendInput({ type: "mod", code: "shift", down: false });
      syncModButtons();
    }
    const ok = await sendInput({ type: "text", text: sent });
    if (ok) {
      bumpWordFreq(cased[0]);
      state.currentWord = "";
      state.wordCapMode = "lower";
      state.lastGlide = { word: cased[0], sent };
      state.justGlided = true;
      renderGlideSuggestions(cased, prefixSpace);
      buzz();
    }
  }

  function createKeyElement(def) {
    if (def.gap) {
      const gap = document.createElement("div");
      gap.className = "key-gap";
      gap.style.setProperty("--w", String(def.gap));
      return gap;
    }
    if (def.stack) {
      const wrap = document.createElement("div");
      wrap.className = "key-stack";
      wrap.style.setProperty("--w", String(def.w || 1));
      for (const subDef of def.stack) {
        wrap.appendChild(createKeyElement(subDef));
      }
      return wrap;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "key" + (def.cls ? ` ${def.cls}` : "");
    btn.style.setProperty("--w", String(def.w || 1));
    btn.dataset.code = def.code;
    if (def.ariaLabel) {
      btn.setAttribute("aria-label", def.ariaLabel);
    }
    if (def.fnToggle) {
      btn.dataset.fnToggle = "1";
      btn.dataset.state = state.showFrow ? "armed" : "off";
    }
    if (def.mod) {
      btn.dataset.mod = def.mod;
      btn.dataset.state = "off";
    }
    if (def.arrow) {
      const d = {
        left: "M9 2L4 6l5 4",
        right: "M5 2l5 4-5 4",
        up: "M2 8l4-4 4 4",
        down: "M2 4l4 4 4-4",
      }[def.arrow];
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 12 12");
      svg.setAttribute("width", def.arrow === "up" || def.arrow === "down" ? "11" : "13");
      svg.setAttribute("height", def.arrow === "up" || def.arrow === "down" ? "11" : "13");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.6");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
      btn.appendChild(svg);
    } else if (def.icon) {
      btn.setAttribute("aria-label", def.label || def.code);
      const svg = makeIconSvg(def.icon, 16);
      if (svg) btn.appendChild(svg);
    } else if (def.alpha) {
      btn.dataset.alpha = "1";
      btn.textContent = def.label.toUpperCase();
    } else if (def.sub) {
      const sub = document.createElement("span");
      sub.className = "key-sub";
      sub.textContent = def.sub;
      const main = document.createElement("span");
      main.textContent = def.label;
      btn.append(sub, main);
    } else if (def.label) {
      btn.textContent = def.label;
    }

    let repeatDelay = null;
    let repeatTimer = null;

    const clearRepeat = () => {
      if (repeatDelay) {
        clearTimeout(repeatDelay);
        repeatDelay = null;
      }
      if (repeatTimer) {
        clearInterval(repeatTimer);
        repeatTimer = null;
      }
      btn.classList.remove("is-down");
    };

    const soundKind = keySoundKind(def.code);
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      btn.classList.add("is-down");
      queueMicrotask(() => {
        buzz();
        playKeyClick(soundKind);
      });

      if (def.fnToggle) {
        flushPendingTaps();
        toggleFnRow();
        return;
      }

      const mod = MOD_BY_CODE[def.code];
      if (mod) {
        flushPendingTaps();
        handleModifierTap(mod);
        return;
      }

      // Flush any earlier waiting letter tap in press order (true rollover, zero drops/swaps).
      if (pendingTaps.size > 0) {
        flushPendingTaps();
      }

      const previewLabel = def.alpha
        ? (state.mods.shift !== "off" || state.caps ? def.label.toUpperCase() : def.label.toLowerCase())
        : def.sub && state.mods.shift !== "off"
          ? def.sub
          : def.label.length === 1
            ? def.label
            : "";

      if (previewLabel && btn.closest("#view-keys")) {
        showKeyPop(btn, previewLabel);
      }

      if (def.alpha && state.glide && !hasNonShiftMod()) {
        const rect = getCachedViewRect();
        let startRect = keyRectCache.get(btn);
        if (!startRect) {
          startRect = btn.getBoundingClientRect();
          keyRectCache.set(btn, startRect);
        }
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const entry = {
          pointerId: e.pointerId,
          startCode: def.code,
          startEl: btn,
          startRect,
          startX: e.clientX,
          startY: e.clientY,
          rect,
          points: [{ x: px, y: py }],
          gliding: false,
          repeatDelay: null,
          repeatTimer: null,
        };
        pendingTaps.set(e.pointerId, entry);
        activeGlide = entry;
        return;
      }

      try {
        btn.setPointerCapture?.(e.pointerId);
      } catch {}

      fireKey(def.code);
      if (REPEATABLE_KEYS.has(def.code)) {
        repeatDelay = setTimeout(() => {
          repeatTimer = setInterval(() => fireKey(def.code), REPEAT_INTERVAL_MS);
        }, REPEAT_DELAY_MS);
      }
    });

    const releaseBtn = (e) => {
      const wasDown = btn.classList.contains("is-down");
      clearRepeat();
      if (wasDown) queueMicrotask(() => playKeyRelease(soundKind));
      const pid = e?.pointerId;
      const entry = pendingTaps.get(pid) || (activeGlide && activeGlide.pointerId === pid ? activeGlide : null);
      if (entry) entry.released = true;
      if (entry?.repeatDelay) {
        clearTimeout(entry.repeatDelay);
        entry.repeatDelay = null;
      }
      if (entry?.repeatTimer) {
        clearInterval(entry.repeatTimer);
        entry.repeatTimer = null;
      }
      hideKeyPop(65);
    };
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("pointerup", releaseBtn);
    btn.addEventListener("pointercancel", releaseBtn);
    btn.addEventListener("lostpointercapture", clearRepeat);
    return btn;
  }

  let hwClockTimer = null;

  function formatOledTime(now) {
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function formatOledDate(now) {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}`;
  }

  function makeCoiledCableSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "tk-coiled-cable");
    svg.setAttribute("viewBox", "0 0 120 18");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", "M2 9 H18 C22 2 26 2 28 9 C30 16 34 16 36 9 C38 2 42 2 44 9 C46 16 50 16 52 9 C54 2 58 2 60 9 C62 16 66 16 68 9 C70 2 74 2 76 9 C78 16 82 16 84 9 C86 2 90 2 92 9 H118");
    path.setAttribute("stroke", "#f2c12e");
    path.setAttribute("stroke-width", "2.2");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  function buildHardwareChrome() {
    if (hwClockTimer) {
      clearInterval(hwClockTimer);
      hwClockTimer = null;
    }

    const mechaBar = document.createElement("div");
    mechaBar.className = "tk-mecha-bar";
    mechaBar.setAttribute("aria-hidden", "true");
    const tag = document.createElement("span");
    tag.className = "tk-mecha-tag";
    tag.textContent = "RX-93";
    const leds = document.createElement("span");
    leds.className = "tk-leds";
    for (const c of ["is-red", "is-amber", "is-blue"]) {
      const dot = document.createElement("span");
      dot.className = `tk-led ${c}`;
      leds.appendChild(dot);
    }
    mechaBar.append(tag, leds, makeCoiledCableSvg());

    const hwRail = document.createElement("div");
    hwRail.className = "tk-hw-rail";
    hwRail.setAttribute("aria-label", "Hardware controls");

    const oled = document.createElement("div");
    oled.className = "tk-oled";
    oled.setAttribute("aria-live", "off");
    const oledDate = document.createElement("span");
    oledDate.className = "tk-oled-date";
    const oledTime = document.createElement("span");
    oledTime.className = "tk-oled-time";
    const updateClock = () => {
      const now = new Date();
      oledTime.textContent = formatOledTime(now);
      oledDate.textContent = formatOledDate(now);
    };
    updateClock();
    hwClockTimer = setInterval(updateClock, 30_000);
    oled.append(oledDate, oledTime);

    const knobs = document.createElement("div");
    knobs.className = "tk-knobs";
    const knobDefs = [
      { id: "vol-down", code: "VolumeDown", label: "Volume down", dir: -1 },
      { id: "vol-up", code: "VolumeUp", label: "Volume up", dir: 1 },
    ];
    for (const kd of knobDefs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tk-knob";
      btn.dataset.knob = kd.id;
      btn.setAttribute("aria-label", kd.label);
      let angle = 0;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        buzz();
        angle += kd.dir * 24;
        btn.style.setProperty("--knob-angle", `${angle}deg`);
        btn.style.transform = `rotate(${angle}deg)`;
        fireKey(kd.code);
      });
      btn.addEventListener("click", (e) => {
        if (e.detail === 0) {
          buzz();
          angle += kd.dir * 24;
          btn.style.setProperty("--knob-angle", `${angle}deg`);
          btn.style.transform = `rotate(${angle}deg)`;
          fireKey(kd.code);
        }
      });
      knobs.appendChild(btn);
    }

    hwRail.append(oled, knobs);
    return [mechaBar, hwRail];
  }

  function buildKeyboard() {
    viewKeys.replaceChildren();
    for (const chrome of buildHardwareChrome()) {
      viewKeys.appendChild(chrome);
    }
    for (const row of KEYBOARD_ROWS) {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row" + (row.fn ? " is-fn" : "");
      if (row.fn) {
        rowEl.hidden = !state.showFrow;
      }
      for (const def of row.keys) {
        rowEl.appendChild(createKeyElement(def));
      }
      viewKeys.appendChild(rowEl);
    }

    viewNum.replaceChildren();
    const navCol = document.createElement("div");
    navCol.className = "num-col num-col-nav";
    for (const keys of NAV_ROWS) {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      for (const def of keys) rowEl.appendChild(createKeyElement(def));
      navCol.appendChild(rowEl);
    }
    const padCol = document.createElement("div");
    padCol.className = "num-col num-col-pad";
    for (const keys of NUMPAD_ROWS) {
      const rowEl = document.createElement("div");
      rowEl.className = "kb-row";
      for (const def of keys) rowEl.appendChild(createKeyElement(def));
      padCol.appendChild(rowEl);
    }
    viewNum.append(navCol, padCol);
    ensureGlideCanvas();
    invalidateKeyRects();
    syncModButtons();
  }

  function findNearestKeyInGrid(x, y) {
    let best = null;
    let bestDist = 10;
    const keys = viewKeys.querySelectorAll(".key[data-code]:not(.key-gap)");
    for (const el of keys) {
      let r = keyRectCache.get(el);
      if (!r) {
        r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        keyRectCache.set(el, r);
      }
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = el;
      }
    }
    return best;
  }

  function setupGlideListeners() {
    // Snap narrow dead-gap taps to the closest key within 10px (never during an active glide).
    viewKeys.addEventListener("pointerdown", (e) => {
      if (activeGlide) return;
      if (e.target !== viewKeys && !e.target.classList?.contains("kb-row")) return;
      const nearest = findNearestKeyInGrid(e.clientX, e.clientY);
      if (!nearest) return;
      e.preventDefault();
      const code = nearest.dataset.code;
      if (!code) return;
      flushPendingTaps();
      nearest.classList.add("is-down");
      const nearKind = keySoundKind(code);
      queueMicrotask(() => {
        buzz();
        playKeyClick(nearKind);
      });
      setTimeout(() => {
        nearest.classList.remove("is-down");
        queueMicrotask(() => playKeyRelease(nearKind));
      }, 85);
      const mod = MOD_BY_CODE[code];
      if (mod) {
        handleModifierTap(mod);
        return;
      }
      const label = nearest.dataset.alpha === "1"
        ? (state.mods.shift !== "off" || state.caps ? code.slice(-1).toUpperCase() : code.slice(-1).toLowerCase())
        : "";
      if (label) showKeyPop(nearest, label);
      fireKey(code);
      if (label) hideKeyPop(65);
    });

    viewKeys.addEventListener("pointermove", (e) => {
      if (!activeGlide || e.pointerId !== activeGlide.pointerId) return;
      const px = e.clientX - activeGlide.rect.left;
      const py = e.clientY - activeGlide.rect.top;
      activeGlide.points.push({ x: px, y: py });
      if (!activeGlide.gliding) {
        const sr = activeGlide.startRect;
        const leftKey =
          e.clientX < sr.left || e.clientX > sr.right || e.clientY < sr.top || e.clientY > sr.bottom;
        const moved = Math.hypot(e.clientX - activeGlide.startX, e.clientY - activeGlide.startY);
        if (moved > 14 && (leftKey || moved > 22)) {
          activeGlide.gliding = true;
          try {
            viewKeys.setPointerCapture?.(e.pointerId);
          } catch {}
          if (activeGlide.repeatDelay) {
            clearTimeout(activeGlide.repeatDelay);
            activeGlide.repeatDelay = null;
          }
          if (activeGlide.repeatTimer) {
            clearInterval(activeGlide.repeatTimer);
            activeGlide.repeatTimer = null;
          }
          pendingTaps.delete(e.pointerId);
          activeGlide.startEl.classList.remove("is-down");
          hideKeyPop();
        }
      }
      if (activeGlide.gliding) {
        e.preventDefault();
        if (!glideRaf) {
          const gRef = activeGlide;
          glideRaf = requestAnimationFrame(() => {
            glideRaf = 0;
            if (activeGlide === gRef) {
              drawGlideTrail(gRef.points, gRef.rect);
            }
          });
        }
      }
    });

    const endGlide = (e) => {
      const pending = pendingTaps.get(e.pointerId);
      if (pending) {
        if (pending.repeatDelay) {
          clearTimeout(pending.repeatDelay);
          pending.repeatDelay = null;
        }
        if (pending.repeatTimer) {
          clearInterval(pending.repeatTimer);
          pending.repeatTimer = null;
        }
        pendingTaps.delete(e.pointerId);
        pending.startEl.classList.remove("is-down");
        if (activeGlide && activeGlide.pointerId === e.pointerId) {
          activeGlide = null;
        }
        fireKey(pending.startCode);
        hideKeyPop(65);
        return;
      }
      if (!activeGlide || e.pointerId !== activeGlide.pointerId) return;
      const g = activeGlide;
      activeGlide = null;
      if (g.repeatDelay) {
        clearTimeout(g.repeatDelay);
        g.repeatDelay = null;
      }
      if (g.repeatTimer) {
        clearInterval(g.repeatTimer);
        g.repeatTimer = null;
      }
      g.startEl.classList.remove("is-down");
      if (g.repeating) {
        hideKeyPop(65);
        return;
      }
      if (!g.gliding) {
        fireKey(g.startCode);
      } else {
        finishGlide(g);
      }
    };

    viewKeys.addEventListener("pointerup", endGlide);
    viewKeys.addEventListener("pointercancel", (e) => {
      const pending = pendingTaps.get(e.pointerId);
      if (pending) {
        if (pending.repeatDelay) {
          clearTimeout(pending.repeatDelay);
          pending.repeatDelay = null;
        }
        if (pending.repeatTimer) {
          clearInterval(pending.repeatTimer);
          pending.repeatTimer = null;
        }
        pending.startEl.classList.remove("is-down");
        pendingTaps.delete(e.pointerId);
      }
      hideKeyPop();
      if (!activeGlide || e.pointerId !== activeGlide.pointerId) return;
      if (activeGlide.repeatDelay) {
        clearTimeout(activeGlide.repeatDelay);
        activeGlide.repeatDelay = null;
      }
      if (activeGlide.repeatTimer) {
        clearInterval(activeGlide.repeatTimer);
        activeGlide.repeatTimer = null;
      }
      activeGlide.startEl.classList.remove("is-down");
      activeGlide = null;
      fadeGlideTrail();
    });
  }

  // Trackpad pointer handling (1-finger accel/tap/hold-drag, 2-finger scroll/right-click, 3-finger gestures)
  function setupTrackpad() {
    const padHint = document.getElementById("pad-hint");
    const defaultHint = padHint ? padHint.textContent : "";
    const pointers = new Map();
    let lastX = 0;
    let lastY = 0;
    let lastScrollY = 0;
    let gestureStartX = 0;
    let gestureStartY = 0;
    let gestureFired = false;
    let moved = false;
    let maxPointers = 0;
    let accumX = 0;
    let accumY = 0;
    let moveRaf = 0;
    let holdTimer = null;
    let dragging = false;
    const HOLD_DRAG_MS = 220;

    const accelFactor = (dist) => Math.min(3.2, 1.15 + dist * 0.085);

    const setDragUi = (on) => {
      dragging = on;
      trackpadSurface.classList.toggle("is-dragging", on);
      if (padHint) padHint.textContent = on ? "Dragging — lift to release" : defaultHint;
    };

    const clearHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    const flushMove = () => {
      moveRaf = 0;
      const dx = Math.max(-500, Math.min(500, Math.trunc(accumX)));
      const dy = Math.max(-500, Math.min(500, Math.trunc(accumY)));
      accumX -= dx;
      accumY -= dy;
      if (dx !== 0 || dy !== 0) {
        sendInput({ type: "mouse_move", dx, dy });
      }
    };

    const avgPos = () => {
      let sx = 0;
      let sy = 0;
      for (const p of pointers.values()) {
        sx += p.x;
        sy += p.y;
      }
      return { x: sx / pointers.size, y: sy / pointers.size };
    };

    trackpadSurface.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try {
        trackpadSurface.setPointerCapture?.(e.pointerId);
      } catch {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      maxPointers = Math.max(maxPointers, pointers.size);
      trackpadSurface.classList.add("is-touching");
      if (pointers.size === 1) {
        lastX = e.clientX;
        lastY = e.clientY;
        moved = false;
        gestureFired = false;
        setDragUi(false);
        clearHold();
        holdTimer = setTimeout(() => {
          holdTimer = null;
          if (pointers.size === 1 && !moved) {
            moved = true;
            buzz();
            setDragUi(true);
            sendInput({ type: "mouse_down", button: "left" });
          }
        }, HOLD_DRAG_MS);
      } else if (pointers.size === 2) {
        clearHold();
        if (dragging) {
          setDragUi(false);
          sendInput({ type: "mouse_up", button: "left" });
        }
        lastScrollY = avgPos().y;
      } else if (pointers.size === 3) {
        clearHold();
        const pos = avgPos();
        gestureStartX = pos.x;
        gestureStartY = pos.y;
        gestureFired = false;
      }
    });

    trackpadSurface.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      e.preventDefault();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        const rawDx = e.clientX - lastX;
        const rawDy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const dist = Math.hypot(rawDx, rawDy);
        const mult = accelFactor(dist);
        const dx = rawDx * mult;
        const dy = rawDy * mult;
        if (dist > 1.2) {
          moved = true;
          if (!dragging) clearHold();
        }
        accumX += dx;
        accumY += dy;
        if (!moveRaf) moveRaf = requestAnimationFrame(flushMove);
      } else if (pointers.size === 2) {
        const curY = avgPos().y;
        const delta = Math.trunc((curY - lastScrollY) * 2.8);
        if (Math.abs(delta) >= 20) {
          moved = true;
          lastScrollY = curY;
          sendInput({ type: "mouse_scroll", dy: Math.max(-1000, Math.min(1000, delta)) });
        }
      } else if (pointers.size === 3 && !gestureFired) {
        const pos = avgPos();
        const dx = pos.x - gestureStartX;
        const dy = pos.y - gestureStartY;
        if (Math.hypot(dx, dy) >= 42) {
          gestureFired = true;
          moved = true;
          buzz();
          if (Math.abs(dy) > Math.abs(dx)) {
            if (dy < 0) sendInput({ type: "key", code: "Tab", mods: ["win"] });
            else sendInput({ type: "key", code: "D", mods: ["win"] });
          } else {
            sendInput({ type: "key", code: dx < 0 ? "ArrowRight" : "ArrowLeft", mods: ["ctrl", "win"] });
          }
        }
      }
    });

    const onEnd = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        clearHold();
        trackpadSurface.classList.remove("is-touching");
        if (dragging) {
          setDragUi(false);
          sendInput({ type: "mouse_up", button: "left" });
          releaseArmedMods();
        } else if (!moved) {
          buzz();
          const btn = maxPointers >= 3 ? "middle" : maxPointers === 2 ? "right" : "left";
          sendInput({ type: "mouse_click", button: btn });
          releaseArmedMods();
        }
        maxPointers = 0;
        moved = false;
        gestureFired = false;
      }
    };

    trackpadSurface.addEventListener("pointerup", onEnd);
    trackpadSurface.addEventListener("pointercancel", onEnd);
    trackpadSurface.addEventListener("lostpointercapture", onEnd);
  }

  function detectDeviceName() {
    const ua = navigator.userAgent || "";
    const m = ua.match(/TabKeysDevice\/([^\s;)]+)/);
    if (m) {
      try {
        return decodeURIComponent(m[1]).trim().slice(0, 48);
      } catch {
        // fall through to generic UA detection
      }
    }
    if (/iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iPad";
    if (/iPhone/i.test(ua)) return "iPhone";
    if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "Android Phone" : "Android Tablet";
    if (/CrOS/i.test(ua)) return "Chromebook";
    if (/Windows/i.test(ua)) return "Windows PC";
    if (/Mac/i.test(ua)) return "Mac";
    if (/Linux/i.test(ua)) return "Linux";
    return "Tablet";
  }

  const pinSlotsWrap = document.getElementById("pin-slots");
  const pinSlots = pinSlotsWrap ? Array.from(pinSlotsWrap.querySelectorAll(".pin-slot")) : [];
  const btnSwitchPc = document.getElementById("btn-switch-pc");
  if (btnSwitchPc && /TabKeysDisconnect\/1/.test(navigator.userAgent || "")) {
    btnSwitchPc.hidden = false;
    btnSwitchPc.addEventListener("click", () => {
      window.location.href = "tabkeys://disconnect";
    });
  }

  let peerSyncDone = false;
  let knownPcVersion = "";

  function cmpSemver(a, b) {
    const pa = String(a || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i += 1) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
  }

  function syncPeerVersion(pcVersion) {
    if (peerSyncDone || !pcVersion) return;
    if (!window.TabKeysNative || typeof window.TabKeysNative.getAppVersion !== "function") return;
    let apkVersion = "";
    try { apkVersion = window.TabKeysNative.getAppVersion(); } catch { return; }
    if (!apkVersion) return;
    const diff = cmpSemver(pcVersion, apkVersion);
    if (diff === 0) return;
    peerSyncDone = true;
    if (diff > 0 && typeof window.TabKeysNative.triggerUpdateCheck === "function") {
      try { window.TabKeysNative.triggerUpdateCheck(); } catch {}
    } else if (diff < 0) {
      const headers = { "Content-Type": "application/json" };
      if (state.token) headers["X-TabKeys-Token"] = state.token;
      fetch("/api/update-check", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: "{}",
      }).catch(() => {});
    }
  }

  async function loadPairTarget() {
    if (!pairTarget) return;
    const host = location.hostname || "";
    let mode = host.startsWith("192.168.137.")
      ? "Hotspot"
      : host.startsWith("192.168.42.") || host.startsWith("192.168.43.")
        ? "USB / Hotspot"
        : host === "127.0.0.1" || host === "localhost"
          ? "Local"
          : "Wi-Fi";
    let pcName = host || "PC";
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        const info = await res.json();
        if (info && typeof info.name === "string" && info.name.trim()) {
          pcName = info.name.trim();
        }
        if (info && typeof info.mode === "string" && info.mode.trim()) {
          mode = info.mode.trim();
        }
        if (info && typeof info.version === "string" && info.version.trim()) {
          knownPcVersion = info.version.trim();
        }
      }
    } catch {}
    pairTarget.textContent = host ? `${pcName} · ${mode} · ${host}` : `${pcName} · ${mode}`;
    pairTarget.hidden = false;
  }

  loadPairTarget();

  function renderPinSlots(digits, isError = false) {
    if (!pinSlotsWrap) return;
    pinSlotsWrap.classList.toggle("is-error", isError);
    pinSlots.forEach((slot, i) => {
      const ch = digits[i] || "";
      slot.textContent = ch;
      slot.classList.toggle("is-filled", ch !== "");
      slot.classList.toggle("is-active", !isError && i === Math.min(digits.length, 5));
    });
  }

  function shakePinSlots() {
    if (!pinSlotsWrap) return;
    pinSlotsWrap.classList.remove("is-shake");
    void pinSlotsWrap.offsetWidth;
    pinSlotsWrap.classList.add("is-shake");
    pinSlotsWrap.classList.add("is-error");
  }

  // Pairing
  async function tryPair(pin) {
    pairing = true;
    pairStatus.hidden = false;
    pairError.hidden = true;
    try {
      const res = await apiPost("/api/pair", { pin, device: detectDeviceName() });
      if (!res || !res.data.ok) {
        pairError.textContent = (res && res.data.error) || "Incorrect PIN — try again.";
        pairError.hidden = false;
        shakePinSlots();
        pinInput.value = "";
        setTimeout(() => {
          if (pinInput.value === "" && !pairScreen.hidden) renderPinSlots("", false);
        }, 380);
        return;
      }
      state.token = res.data.token || "";
      if (state.token) {
        sessionStorage.setItem(TOKEN_KEY, state.token);
      }
      pinInput.value = "";
      renderPinSlots("", false);
      showDeck();
    } catch {
      pairError.textContent = "Cannot reach PC server. Check Wi-Fi.";
      pairError.hidden = false;
      shakePinSlots();
    } finally {
      pairing = false;
      pairStatus.hidden = true;
    }
  }

  pairForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pin = pinInput.value.replace(/\D/g, "");
    if (pin.length !== 6) {
      pairError.textContent = "Enter all 6 digits.";
      pairError.hidden = false;
      shakePinSlots();
      return;
    }
    tryPair(pin);
  });

  function updatePinDigits(next) {
    const digits = next.replace(/\D/g, "").slice(0, 6);
    pinInput.value = digits;
    if (digits.length > 0 && !pairError.hidden) {
      pairError.hidden = true;
    }
    renderPinSlots(digits, false);
    if (digits.length === 6 && !pairing) {
      tryPair(digits);
    }
  }

  renderPinSlots("", false);
  pinInput.addEventListener("input", () => updatePinDigits(pinInput.value));

  const pinPad = document.getElementById("pin-pad");
  if (pinPad) {
    pinPad.addEventListener("click", (e) => {
      const btn = e.target.closest(".pin-key");
      if (!btn || pairing) return;
      buzz();
      const digit = btn.dataset.digit;
      const action = btn.dataset.pinAction;
      if (digit !== undefined) {
        updatePinDigits(pinInput.value + digit);
      } else if (action === "back") {
        updatePinDigits(pinInput.value.slice(0, -1));
      } else if (action === "clear") {
        pinInput.value = "";
        pairError.hidden = true;
        renderPinSlots("", false);
      }
    });
  }

  // Still allow typing the PIN with a physical keyboard on desktop.
  document.addEventListener("keydown", (e) => {
    if (pairScreen.hidden || pairing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      updatePinDigits(pinInput.value + e.key);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      updatePinDigits(pinInput.value.slice(0, -1));
    } else if (e.key === "Escape") {
      e.preventDefault();
      pinInput.value = "";
      pairError.hidden = true;
      renderPinSlots("", false);
    } else if (e.key === "Enter" && pinInput.value.length === 6) {
      e.preventDefault();
      tryPair(pinInput.value);
    }
  });

  // Top bar controls
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.view;
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      viewKeys.hidden = view !== "keys";
      if (keysStrip) keysStrip.hidden = view !== "keys";
      viewPad.hidden = view !== "pad";
      viewNum.hidden = view !== "num";
      if (viewDeck) viewDeck.hidden = view !== "deck";
      viewVibe.hidden = view !== "vibe";
      viewSend.hidden = view !== "send";
      invalidateKeyRects();
    });
  });

  function setToggleState(el, on) {
    el.setAttribute("aria-pressed", String(on));
    el.setAttribute("aria-checked", String(on));
  }

  function closeOptionsMenu() {
    optionsMenu.hidden = true;
    btnMenu.setAttribute("aria-expanded", "false");
  }

  btnMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = optionsMenu.hidden;
    optionsMenu.hidden = !open;
    btnMenu.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("pointerdown", (e) => {
    if (!optionsMenu.hidden && !optionsMenu.contains(e.target) && !btnMenu.contains(e.target)) {
      closeOptionsMenu();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (appsModal && !appsModal.hidden) {
        closeAppsModal();
        stripBtnApps?.focus();
        return;
      }
      if (!optionsMenu.hidden) {
        closeOptionsMenu();
        btnMenu.focus();
      }
      return;
    }
    if (!optionsMenu.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End")) {
      const items = [...optionsMenu.querySelectorAll(".menu-item:not(:disabled)")];
      if (!items.length) return;
      e.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const next =
        e.key === "Home" ? 0
        : e.key === "End" ? items.length - 1
        : e.key === "ArrowDown" ? (idx + 1) % items.length
        : (idx - 1 + items.length) % items.length;
      items[next].focus();
    }
  });

  btnTextBar.addEventListener("click", () => {
    const show = textBar.hidden;
    textBar.hidden = !show;
    setToggleState(btnTextBar, show);
    if (stripBtnText) stripBtnText.setAttribute("aria-pressed", String(show));
    closeOptionsMenu();
    if (show) textInput.focus();
  });

  function closeAppsModal() {
    if (appsModal) appsModal.hidden = true;
  }

  const touchbarTaskbar = document.getElementById("touchbar-taskbar");
  let lastTaskbarSig = "";

  const APP_ICON_DEFS = [
    { re: /chrome|edge|firefox|brave|opera|arc/i, bg: "#1f3a5f", fg: "#7cc4ff", d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 0v18M3 12h18" },
    { re: /antigravity|cursor|windsurf|visual studio|vscode|sublime|intellij|pycharm|webstorm|neovim/i, bg: "#2e2442", fg: "#c4b5fd", d: "M8 7l-4 5 4 5M16 7l4 5-4 5M13.5 5l-3 14" },
    { re: /powershell|windows terminal|command prompt|cmd\.exe|bash|wsl|terminal/i, bg: "#1d2c28", fg: "#6ee7b7", d: "M4 6h16v12H4zM8 10l2.5 2L8 14M13 14h3" },
    { re: /file explorer|windows explorer/i, bg: "#3b2f1c", fg: "#fcd34d", d: "M3 7h6l2 2h10v9H3z" },
    { re: /claude|chatgpt|perplexity|gemini/i, bg: "#3f2419", fg: "#fdba74", d: "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" },
    { re: /spotify|vlc|media player|music|netflix|youtube/i, bg: "#193629", fg: "#4ade80", d: "M9 17V7l9-2v10M9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm9-2a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" },
    { re: /discord|slack|telegram|whatsapp|teams|zoom/i, bg: "#1e2e4a", fg: "#93c5fd", d: "M4 5h16v11H9l-5 4z" },
    { re: /notepad|word|docs|excel|sheets|powerpoint|pdf|acrobat/i, bg: "#2b2a27", fg: "#e5dfd3", d: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h6M9 16h4" },
    { re: /settings|control panel/i, bg: "#292724", fg: "#d6cfc4", d: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2M12 19v2M3 12h2M19 12h2" },
    { re: /figma|photoshop|affinity|blender|canva/i, bg: "#3d2230", fg: "#f9a8d4", d: "M12 3l8 4.5v9L12 21l-8-4.5v-9z" },
  ];

  function makeAppIconBadge(title, hwnd) {
    const badge = document.createElement("span");
    badge.className = "app-row-icon";
    badge.setAttribute("aria-hidden", "true");
    const match = APP_ICON_DEFS.find((def) => def.re.test(title || ""));
    if (match) {
      badge.style.background = match.bg;
      badge.style.color = match.fg;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("width", "15");
      svg.setAttribute("height", "15");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.8");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", match.d);
      svg.appendChild(path);
      badge.appendChild(svg);
    } else {
      const ch = (String(title || "?").trim().replace(/^[^a-zA-Z0-9]+/, "")[0] || "A").toUpperCase();
      badge.textContent = ch;
    }
    if (hwnd != null) {
      const iconHeaders = {};
      if (state.token) iconHeaders["X-TabKeys-Token"] = state.token;
      fetch(`/api/window-icon?hwnd=${encodeURIComponent(String(hwnd))}`, {
        headers: iconHeaders,
        credentials: "same-origin",
      })
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!blob || !blob.size) return;
          const objUrl = URL.createObjectURL(blob);
          const img = document.createElement("img");
          img.className = "app-row-img";
          img.alt = "";
          img.decoding = "async";
          img.src = objUrl;
          img.addEventListener("load", () => {
            badge.classList.add("has-img");
            badge.style.background = "transparent";
            badge.replaceChildren(img);
            setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
          });
          img.addEventListener("error", () => {
            URL.revokeObjectURL(objUrl);
            img.remove();
          });
        })
        .catch(() => {});
    }
    return badge;
  }

  async function focusPcWindow(hwnd) {
    try {
      const fh = { "Content-Type": "application/json" };
      if (state.token) fh["X-TabKeys-Token"] = state.token;
      const fr = await fetch("/api/focus", {
        method: "POST",
        headers: fh,
        credentials: "same-origin",
        body: JSON.stringify({ hwnd }),
      });
      if (!fr.ok) setStatus("Could not switch window", "error");
    } catch {
      setStatus("Could not switch window", "error");
    }
  }

  async function refreshTouchbarTaskbar() {
    if (!touchbarTaskbar || deck.hidden || viewKeys.hidden || document.hidden) return;
    try {
      const headers = {};
      if (state.token) headers["X-TabKeys-Token"] = state.token;
      const res = await fetch("/api/windows", { headers, credentials: "same-origin", cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const wins = (Array.isArray(data.windows) ? data.windows : []).slice(0, 8);
      if (!wins.length) {
        touchbarTaskbar.hidden = true;
        lastTaskbarSig = "";
        return;
      }
      const sig = wins.map((w) => `${w.hwnd}:${w.active ? 1 : 0}`).join(",");
      if (sig === lastTaskbarSig) return;
      lastTaskbarSig = sig;
      touchbarTaskbar.replaceChildren();
      for (const w of wins) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "taskbar-btn" + (w.active ? " is-active" : "");
        btn.title = w.title;
        btn.setAttribute("aria-label", `Switch to ${w.title}`);
        btn.appendChild(makeAppIconBadge(w.title, w.hwnd));
        btn.addEventListener("click", async () => {
          buzz();
          await focusPcWindow(w.hwnd);
          setTimeout(refreshTouchbarTaskbar, 250);
          setTimeout(pingSession, 300);
        });
        touchbarTaskbar.appendChild(btn);
      }
      touchbarTaskbar.hidden = false;
    } catch {}
  }

  async function loadOpenApps() {
    if (!appsList) return;
    appsList.replaceChildren();
    const loading = document.createElement("p");
    loading.className = "apps-empty";
    loading.textContent = "Loading open PC windows…";
    appsList.appendChild(loading);
    try {
      const headers = {};
      if (state.token) headers["X-TabKeys-Token"] = state.token;
      const res = await fetch("/api/windows", { headers, credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error("failed");
      const data = await res.json();
      const wins = Array.isArray(data.windows) ? data.windows : [];
      appsList.replaceChildren();
      if (!wins.length) {
        const empty = document.createElement("p");
        empty.className = "apps-empty";
        empty.textContent = "No open PC apps detected. Try Task View.";
        appsList.appendChild(empty);
        return;
      }
      for (const w of wins) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "app-row" + (w.active ? " is-active" : "");
        const icon = makeAppIconBadge(w.title, w.hwnd);
        const dot = document.createElement("span");
        dot.className = "app-row-dot";
        dot.setAttribute("aria-hidden", "true");
        const title = document.createElement("span");
        title.className = "app-row-title";
        title.textContent = w.title;
        row.append(icon, title, dot);
        row.addEventListener("click", async () => {
          buzz();
          await focusPcWindow(w.hwnd);
          closeAppsModal();
          setTimeout(refreshTouchbarTaskbar, 250);
          setTimeout(pingSession, 300);
        });
        appsList.appendChild(row);
      }
    } catch {
      appsList.replaceChildren();
      const err = document.createElement("p");
      err.className = "apps-empty";
      err.textContent = "Could not load windows. Use Task View or Alt+Tab.";
      appsList.appendChild(err);
    }
  }

  if (stripBtnApps && appsModal) {
    stripBtnApps.addEventListener("click", () => {
      buzz();
      appsModal.hidden = false;
      loadOpenApps();
    });
  }
  if (btnAppsClose) btnAppsClose.addEventListener("click", closeAppsModal);
  if (btnAppsRefresh) btnAppsRefresh.addEventListener("click", () => { buzz(); loadOpenApps(); });
  if (btnAppsTaskView) {
    btnAppsTaskView.addEventListener("click", () => {
      buzz();
      sendInput({ type: "key", code: "Tab", mods: ["win"] });
      closeAppsModal();
    });
  }
  if (appsModal) {
    appsModal.addEventListener("click", (e) => {
      if (e.target === appsModal) closeAppsModal();
    });
  }

  if (stripBtnText) {
    stripBtnText.addEventListener("click", () => {
      buzz();
      btnTextBar.click();
    });
  }
  if (stripBtnFn) {
    stripBtnFn.setAttribute("aria-pressed", String(state.showFrow));
    stripBtnFn.addEventListener("click", () => {
      buzz();
      toggleFnRow();
    });
  }

  textBar.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = textInput.value;
    if (!text) return;
    const ok = await sendInput({ type: "text", text });
    if (ok) {
      if (textSendEnter.checked) {
        await sendInput({ type: "key", code: "Enter", mods: [] });
      }
      textInput.value = "";
    }
  });

  setToggleState(btnGlide, state.glide);
  btnGlide.addEventListener("click", () => {
    state.glide = !state.glide;
    localStorage.setItem(GLIDE_KEY, state.glide ? "1" : "0");
    setToggleState(btnGlide, state.glide);
    if (!state.glide && state.currentWord.length < 2) clearGlideBar();
  });

  setToggleState(btnSuggest, state.suggest);
  btnSuggest.addEventListener("click", () => {
    state.suggest = !state.suggest;
    localStorage.setItem(SUGGEST_KEY, state.suggest ? "1" : "0");
    setToggleState(btnSuggest, state.suggest);
    if (!state.suggest) {
      state.currentWord = "";
      clearGlideBar();
    }
  });

  function applyRealism() {
    document.documentElement.dataset.realism = state.photo ? "photo" : "matte";
  }

  applyRealism();
  setToggleState(btnPhoto, state.photo);
  btnPhoto.addEventListener("click", () => {
    state.photo = !state.photo;
    localStorage.setItem(PHOTO_KEY, state.photo ? "1" : "0");
    setToggleState(btnPhoto, state.photo);
    applyRealism();
  });

  const KB_STYLE_KEY = "tabkeys_kb_style";
  const KB_STYLES = [
    { id: "default", label: "Default" },
    { id: "retro", label: "Retro" },
    { id: "mono", label: "Mono" },
    { id: "mecha", label: "Mecha" },
    { id: "cyber", label: "Cyber" },
    { id: "matcha", label: "Matcha" },
    { id: "card", label: "Card" },
  ];
  let kbStyleIdx = Math.max(
    0,
    KB_STYLES.findIndex((s) => s.id === (localStorage.getItem(KB_STYLE_KEY) || "default"))
  );
  function applyKbStyle() {
    const preset = KB_STYLES[kbStyleIdx] || KB_STYLES[0];
    if (preset.id === "default") {
      delete document.documentElement.dataset.kbStyle;
    } else {
      document.documentElement.dataset.kbStyle = preset.id;
    }
    if (kbStyleLabel) kbStyleLabel.textContent = preset.label;
  }
  applyKbStyle();
  if (btnKbStyle) {
    btnKbStyle.addEventListener("click", () => {
      buzz();
      kbStyleIdx = (kbStyleIdx + 1) % KB_STYLES.length;
      localStorage.setItem(KB_STYLE_KEY, KB_STYLES[kbStyleIdx].id);
      applyKbStyle();
      if (window.TabKeys3D) window.TabKeys3D.setStyle(KB_STYLES[kbStyleIdx].id);
    });
  }

  let showcase3dLoading = null;

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  // Optional live Three.js 3D keycaps mode inside #view-keys (demand-driven rendering, 0% idle GPU)
  const LIVE_3D_KEY = "tabkeys_live_3d";
  const btnLive3d = document.getElementById("btn-live-3d");
  let live3dOn = localStorage.getItem(LIVE_3D_KEY) === "1";
  let live3dLayer = null;

  async function applyLive3d() {
    setToggleState(btnLive3d, live3dOn);
    if (!live3dOn) {
      viewKeys.classList.remove("is-3d");
      if (live3dLayer) live3dLayer.hidden = true;
      if (window.TabKeys3D) window.TabKeys3D.unmountLive();
      return;
    }
    if (!live3dLayer) {
      live3dLayer = document.createElement("div");
      live3dLayer.id = "keys-3d-layer";
      live3dLayer.className = "keys-3d-layer";
      viewKeys.appendChild(live3dLayer);
    }
    live3dLayer.hidden = false;
    viewKeys.classList.add("is-3d");
    if (!window.TabKeys3D) {
      live3dLayer.textContent = "Loading 3D Keycaps…";
      try {
        if (!showcase3dLoading) {
          showcase3dLoading = loadScriptOnce("/vendor/three.min.js")
            .then(() => loadScriptOnce("/showcase3d.js"));
        }
        await showcase3dLoading;
      } catch {
        showcase3dLoading = null;
        live3dOn = false;
        localStorage.setItem(LIVE_3D_KEY, "0");
        setToggleState(btnLive3d, false);
        viewKeys.classList.remove("is-3d");
        live3dLayer.hidden = true;
        setStatus("3D Keycaps unavailable on this device", "error");
        return;
      }
    }
    const ok = window.TabKeys3D.mountLive(live3dLayer, KB_STYLES[kbStyleIdx]?.id || "default", (code) => {
      queueMicrotask(() => {
        buzz();
        playKeyClick(keySoundKind(code));
      });
      if (code === "FnToggle") {
        toggleFnRow();
        return;
      }
      const mod = MOD_BY_CODE[code];
      if (mod) {
        handleModifierTap(mod);
        return;
      }
      fireKey(code);
    });
    if (!ok) {
      live3dOn = false;
      localStorage.setItem(LIVE_3D_KEY, "0");
      setToggleState(btnLive3d, false);
      viewKeys.classList.remove("is-3d");
      live3dLayer.hidden = true;
    }
  }

  if (btnLive3d) {
    setToggleState(btnLive3d, live3dOn);
    if (live3dOn) applyLive3d();
    btnLive3d.addEventListener("click", () => {
      buzz();
      live3dOn = !live3dOn;
      localStorage.setItem(LIVE_3D_KEY, live3dOn ? "1" : "0");
      closeOptionsMenu();
      applyLive3d();
    });
  }

  setToggleState(btnFrow, state.showFrow);
  btnFrow.addEventListener("click", toggleFnRow);

  setToggleState(btnHaptic, state.haptic);
  btnHaptic.addEventListener("click", () => {
    state.haptic = !state.haptic;
    localStorage.setItem(HAPTIC_KEY, state.haptic ? "1" : "0");
    setToggleState(btnHaptic, state.haptic);
    if (state.haptic) buzz();
  });

  if (btnSound) {
    setToggleState(btnSound, state.sound);
    btnSound.addEventListener("click", () => {
      state.sound = !state.sound;
      localStorage.setItem(SOUND_KEY, state.sound ? "1" : "0");
      setToggleState(btnSound, state.sound);
      if (state.sound) playKeyClick("space");
    });
  }

  btnUnlock.addEventListener("click", () => {
    buzz();
    releaseAll();
    closeOptionsMenu();
  });

  const openGuide = () => {
    closeOptionsMenu();
    if (guideModal) guideModal.hidden = false;
  };
  const closeGuide = () => {
    if (guideModal) guideModal.hidden = true;
  };
  if (btnGuide) btnGuide.addEventListener("click", openGuide);
  if (btnGuideClose) btnGuideClose.addEventListener("click", closeGuide);
  if (guideModal) {
    guideModal.addEventListener("click", (e) => {
      if (e.target === guideModal) closeGuide();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && guideModal && !guideModal.hidden) closeGuide();
  });

  const WELCOME_KEY = "tabkeys_welcomed";
  const dismissWelcome = (thenOpenGuide = false) => {
    localStorage.setItem(WELCOME_KEY, "1");
    if (welcomeModal) welcomeModal.hidden = true;
    if (thenOpenGuide) openGuide();
  };
  if (welcomeModal && localStorage.getItem(WELCOME_KEY) !== "1") {
    welcomeModal.hidden = false;
  }
  if (btnWelcomeStart) btnWelcomeStart.addEventListener("click", () => dismissWelcome(false));
  if (btnWelcomeGuide) btnWelcomeGuide.addEventListener("click", () => dismissWelcome(true));

  const isNativeOrStandalone =
    /\bwv\b/i.test(navigator.userAgent) ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  if (isNativeOrStandalone || !document.fullscreenEnabled) {
    btnFullscreen.hidden = true;
  } else {
    btnFullscreen.addEventListener("click", async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // Fullscreen may be unsupported on some iOS Safari versions.
      }
    });
  }

  btnUnpair.addEventListener("click", async () => {
    btnUnpair.disabled = true;
    buzz();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1500);
      try {
        const headers = { "Content-Type": "application/json" };
        if (state.token) headers["X-TabKeys-Token"] = state.token;
        await fetch("/api/unpair", {
          method: "POST",
          headers,
          body: "{}",
          credentials: "same-origin",
          signal: ctrl.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Disconnect locally even if the PC is offline or restarted.
    } finally {
      btnUnpair.disabled = false;
      state.token = "";
      sessionStorage.removeItem(TOKEN_KEY);
      pinInput.value = "";
      resetModVisuals();
      if (/TabKeysDisconnect\/1/.test(navigator.userAgent || "")) {
        window.location.href = "tabkeys://disconnect";
      } else {
        showPairScreen();
      }
    }
  });

  function setSendStatus(el, text, kind = "") {
    el.textContent = text;
    el.className = "send-status" + (kind ? ` is-${kind}` : "");
  }

  function formatBytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function sendClipboard(paste) {
    const text = clipInput.value;
    if (!text) {
      setSendStatus(clipStatus, "Enter or paste some text first.", "error");
      return;
    }
    btnClipCopy.disabled = true;
    btnClipPaste.disabled = true;
    setSendStatus(clipStatus, paste ? "Sending & pasting..." : "Copying to PC...");
    try {
      const res = await apiPost("/api/clipboard", { text, paste });
      if (!res) return;
      if (!res.data.ok) {
        setSendStatus(clipStatus, res.data.error || "Failed to send text.", "error");
        return;
      }
      buzz();
      setSendStatus(
        clipStatus,
        paste ? `Pasted ${res.data.length} chars to PC.` : `Copied ${res.data.length} chars to PC clipboard.`,
        "ok"
      );
      clipInput.value = "";
      syncClipCount();
    } catch {
      setSendStatus(clipStatus, "PC unreachable. Check connection.", "error");
    } finally {
      btnClipCopy.disabled = false;
      btnClipPaste.disabled = false;
    }
  }

  btnClipCopy.addEventListener("click", () => sendClipboard(false));
  clipForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendClipboard(true);
  });

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    fileInput.disabled = true;
    const uploaded = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file.size) {
          setSendStatus(uploadStatus, `Skipped empty file: ${file.name}`, "error");
          continue;
        }
        setSendStatus(uploadStatus, `Sending ${i + 1}/${files.length}: ${file.name} (${formatBytes(file.size)})...`);
        const headers = {
          "Content-Type": "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
        };
        if (state.token) {
          headers["X-TabKeys-Token"] = state.token;
        }
        const res = await fetch("/api/upload", {
          method: "POST",
          headers,
          body: file,
          credentials: "same-origin",
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          state.token = "";
          sessionStorage.removeItem(TOKEN_KEY);
          resetModVisuals();
          showPairScreen("Session ended. Enter the pairing PIN again.");
          return;
        }
        if (!data.ok) {
          setSendStatus(uploadStatus, `${file.name}: ${data.error || "Upload failed"}`, "error");
          continue;
        }
        uploaded.push(data.filename);
        const li = document.createElement("li");
        const nameSpan = document.createElement("span");
        nameSpan.textContent = data.filename;
        const sizeSpan = document.createElement("span");
        sizeSpan.textContent = formatBytes(data.size);
        li.append(nameSpan, sizeSpan);
        uploadList.prepend(li);
        setSendStatus(uploadStatus, `Saved to received\\${data.filename}`, "ok");
        buzz();
      }
      if (uploaded.length) {
        const clipRes = await apiPost("/api/clipboard/files", { files: uploaded });
        if (clipRes && clipRes.data.ok) {
          const msg =
            uploaded.length === 1
              ? `Saved & copied ${uploaded[0]} to PC clipboard (Ctrl+V).`
              : `Saved & copied ${uploaded.length} files to PC clipboard (Ctrl+V).`;
          setSendStatus(uploadStatus, msg, "ok");
        }
      }
    } catch {
      setSendStatus(uploadStatus, "Upload failed — check connection.", "error");
    } finally {
      fileInput.disabled = false;
      fileInput.value = "";
    }
  }

  fileInput.addEventListener("change", () => uploadFiles(fileInput.files));

  const TOUCHBAR_ORDER = ["general", "browser", "code", "files", "terminal", "media", "office"];
  const TOUCHBAR_LABELS = {
    general: "General",
    browser: "Browser",
    code: "Code",
    files: "Files",
    terminal: "Terminal",
    media: "Media",
    office: "Office",
  };
  const TOUCHBAR_PROFILES = {
    general: [
      ["Undo", "ControlLeft+Z", "Ctrl+Z"],
      ["Copy", "ControlLeft+C", "Ctrl+C"],
      ["Cut", "ControlLeft+X", "Ctrl+X"],
      ["Paste", "ControlLeft+V", "Ctrl+V"],
      ["Select All", "ControlLeft+A", "Ctrl+A"],
      ["Alt+Tab", "AltLeft+Tab", "Alt+Tab"],
      ["Desktop", "MetaLeft+D", "Win+D"],
    ],
    browser: [
      ["Back", "AltLeft+ArrowLeft", "Alt+Left"],
      ["Fwd", "AltLeft+ArrowRight", "Alt+Right"],
      ["New Tab", "ControlLeft+T", "Ctrl+T"],
      ["Close Tab", "ControlLeft+W", "Ctrl+W"],
      ["Reopen", "ControlLeft+ShiftLeft+T", "Ctrl+Shift+T"],
      ["Find", "ControlLeft+F", "Ctrl+F"],
      ["Reload", "ControlLeft+R", "Ctrl+R"],
    ],
    code: [
      ["Palette", "ControlLeft+ShiftLeft+P", "Ctrl+Shift+P"],
      ["Files", "ControlLeft+P", "Ctrl+P"],
      ["Find", "ControlLeft+F", "Ctrl+F"],
      ["Comment", "ControlLeft+Slash", "Ctrl+/"],
      ["Terminal", "ControlLeft+Backquote", "Ctrl+`"],
      ["Run", "F5", "F5"],
      ["Format", "ShiftLeft+AltLeft+F", "Shift+Alt+F"],
    ],
    files: [
      ["Back", "AltLeft+ArrowLeft", "Alt+Left"],
      ["Up", "AltLeft+ArrowUp", "Alt+Up"],
      ["New Folder", "ControlLeft+ShiftLeft+N", "Ctrl+Shift+N"],
      ["Rename", "F2", "F2"],
      ["Delete", "Delete", "Delete"],
      ["Copy", "ControlLeft+C", "Ctrl+C"],
      ["Paste", "ControlLeft+V", "Ctrl+V"],
    ],
    terminal: [
      ["Clear", "ControlLeft+L", "Ctrl+L"],
      ["Break", "ControlLeft+C", "Ctrl+C"],
      ["Search", "ControlLeft+R", "Ctrl+R"],
      ["New Tab", "ControlLeft+ShiftLeft+T", "Ctrl+Shift+T"],
      ["Close", "ControlLeft+ShiftLeft+W", "Ctrl+Shift+W"],
      ["Copy", "ControlLeft+ShiftLeft+C", "Ctrl+Shift+C"],
      ["Paste", "ControlLeft+ShiftLeft+V", "Ctrl+Shift+V"],
    ],
    media: [
      ["Prev", "MediaPrev", "Previous track"],
      ["Play/Pause", "MediaPlayPause", "Play / Pause"],
      ["Next", "MediaNext", "Next track"],
      ["Mute", "VolumeMute", "Mute audio"],
      ["Vol -", "VolumeDown", "Volume down"],
      ["Vol +", "VolumeUp", "Volume up"],
      ["Fullscreen", "F11", "Fullscreen"],
    ],
    office: [
      ["Undo", "ControlLeft+Z", "Ctrl+Z"],
      ["Bold", "ControlLeft+B", "Ctrl+B"],
      ["Italic", "ControlLeft+I", "Ctrl+I"],
      ["Link", "ControlLeft+K", "Ctrl+K"],
      ["Find", "ControlLeft+F", "Ctrl+F"],
      ["Save", "ControlLeft+S", "Ctrl+S"],
      ["Print", "ControlLeft+P", "Ctrl+P"],
    ],
  };

  let touchbarApp = "general";
  let touchbarManual = false;

  function fireMacro(macro) {
    buzz();
    const parts = macro.split("+");
    const code = parts.pop();
    const mods = parts.map((p) => MOD_BY_CODE[p]).filter(Boolean);
    const lastTap = state._lastTap || { code: "", at: 0 };
    const now = performance.now();
    if (lastTap.code === code && now - lastTap.at < 40) return;
    state._lastTap = { code, at: now };

    sendInput({ type: "key", code, mods });
    releaseArmedMods();
  }

  const TOUCHBAR_ICONS = {
    Undo: "undo",
    Copy: "copy",
    Cut: "cut",
    Paste: "paste",
    Back: "back",
    Fwd: "fwd",
    "New Tab": "plus",
    "Close Tab": "close",
    Find: "search",
    Search: "search",
    Reload: "reload",
    Delete: "trash",
    Prev: "prev",
    "Play/Pause": "play",
    Next: "next",
    Mute: "volMute",
    "Vol -": "volDown",
    "Vol +": "volUp",
    Fullscreen: "fullscreen",
    Save: "save",
  };

  function renderTouchBar(app) {
    const key = TOUCHBAR_PROFILES[app] ? app : "general";
    touchbarApp = key;
    if (touchbarAppBtn) {
      touchbarAppBtn.textContent = TOUCHBAR_LABELS[key];
      touchbarAppBtn.classList.toggle("is-context", key !== "general");
    }
    if (!touchbarMacrosEl) return;
    touchbarMacrosEl.replaceChildren();
    for (const [label, macro, tip] of TOUCHBAR_PROFILES[key]) {
      const b = document.createElement("button");
      b.type = "button";
      const iconName = TOUCHBAR_ICONS[label];
      b.className = "macro-btn strip-btn" + (iconName ? " strip-btn-icon" : "");
      b.dataset.macro = macro;
      b.title = tip || label;
      b.setAttribute("aria-label", label);
      if (iconName) {
        const svg = makeIconSvg(iconName, 18);
        if (svg) b.appendChild(svg);
      } else {
        b.textContent = label;
      }
      b.addEventListener("click", () => fireMacro(macro));
      touchbarMacrosEl.appendChild(b);
    }
  }

  function setAutoVibeProfile(id) {
    if (typeof window.__tabkeysSetAutoVibe === "function") {
      window.__tabkeysSetAutoVibe(id);
    }
  }

  function setTouchBarApp(app) {
    if (touchbarManual) return;
    const next = TOUCHBAR_PROFILES[app] ? app : "general";
    if (next !== touchbarApp) renderTouchBar(next);
  }

  if (touchbarAppBtn) {
    touchbarAppBtn.addEventListener("click", () => {
      buzz();
      const idx = (TOUCHBAR_ORDER.indexOf(touchbarApp) + 1) % TOUCHBAR_ORDER.length;
      const next = TOUCHBAR_ORDER[idx];
      touchbarManual = next !== "general";
      renderTouchBar(next);
    });
  }

  document.querySelectorAll(".macro-btn").forEach((btn) => {
    btn.addEventListener("click", () => fireMacro(btn.dataset.macro));
  });

  document.querySelectorAll(".mouse-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      buzz();
      sendInput({ type: "mouse_click", button: btn.dataset.mouse });
      releaseArmedMods();
    });
  });

  // Never leave modifiers stuck if tab goes hidden, loses focus, or closes
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !deck.hidden && (lockedMods().length || activeArmedMods().length)) {
      releaseAll();
    } else if (!document.hidden && !deck.hidden) {
      wsRetryMs = 250;
      connectSocket();
      pingSession();
    }
  });
  window.addEventListener("blur", () => {
    if (!deck.hidden && (lockedMods().length || activeArmedMods().length)) {
      releaseAll();
    }
  });
  window.addEventListener("online", () => {
    if (!deck.hidden) {
      wsRetryMs = 250;
      connectSocket();
      pingSession();
    }
  });
  window.addEventListener("pagehide", () => {
    if (!deck.hidden && (lockedMods().length || activeArmedMods().length)) {
      releaseAll();
    }
  });

  const COMMON_EDIT_ACTIONS = [
    { label: "Save", sub: "Ctrl+S", code: "S", mods: ["ctrl"] },
    { label: "Undo", sub: "Ctrl+Z", code: "Z", mods: ["ctrl"] },
    { label: "Redo", sub: "Ctrl+Sh+Z", code: "Z", mods: ["ctrl", "shift"] },
    { label: "Comment", sub: "Ctrl+/", code: "Slash", mods: ["ctrl"] },
    { label: "Format", sub: "Sh+Alt+F", code: "F", mods: ["shift", "alt"] },
    { label: "Copy", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
    { label: "Paste", sub: "Ctrl+V", code: "V", mods: ["ctrl"], cls: "key-mod" },
    { label: "Cut", sub: "Ctrl+X", code: "X", mods: ["ctrl"], cls: "key-mod" },
    { label: "Find", sub: "Ctrl+F", code: "F", mods: ["ctrl"], cls: "key-mod" },
    { label: "Select All", sub: "Ctrl+A", code: "A", mods: ["ctrl"], cls: "key-mod" },
  ];

  const VIBE_PROFILES = {
    cursor: {
      name: "Cursor",
      actions: [
        { label: "Accept", sub: "Ctrl+Ent", code: "Enter", mods: ["ctrl"], cls: "key-accent" },
        { label: "Reject", sub: "Esc", code: "Escape", mods: [], cls: "key-mod" },
        { label: "Complete", sub: "Tab", code: "Tab", mods: [], cls: "key-mod" },
        { label: "Newline", sub: "Shift+Ent", code: "Enter", mods: ["shift"], cls: "key-mod" },
        { label: "Stop / ^C", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "AI Chat", sub: "Ctrl+L", code: "L", mods: ["ctrl"] },
        { label: "Composer", sub: "Ctrl+I", code: "I", mods: ["ctrl"] },
        { label: "Inline AI", sub: "Ctrl+K", code: "K", mods: ["ctrl"] },
        { label: "Open File", sub: "Ctrl+P", code: "P", mods: ["ctrl"] },
        { label: "Terminal", sub: "Ctrl+`", code: "Backquote", mods: ["ctrl"] },
        ...COMMON_EDIT_ACTIONS,
      ],
      prompts: [
        "Fix the error",
        "Explain this",
        "Refactor cleanly",
        "Write tests",
        "Keep it minimal",
        "git status",
        "git diff",
      ],
    },
    windsurf: {
      name: "Windsurf",
      actions: [
        { label: "Accept", sub: "Alt+Ent", code: "Enter", mods: ["alt"], cls: "key-accent" },
        { label: "Reject", sub: "Esc", code: "Escape", mods: [], cls: "key-mod" },
        { label: "Complete", sub: "Tab", code: "Tab", mods: [], cls: "key-mod" },
        { label: "Newline", sub: "Shift+Ent", code: "Enter", mods: ["shift"], cls: "key-mod" },
        { label: "Stop / ^C", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "Cascade", sub: "Ctrl+L", code: "L", mods: ["ctrl"] },
        { label: "Inline AI", sub: "Ctrl+I", code: "I", mods: ["ctrl"] },
        { label: "Palette", sub: "Ctrl+Sh+P", code: "P", mods: ["ctrl", "shift"] },
        { label: "Open File", sub: "Ctrl+P", code: "P", mods: ["ctrl"] },
        { label: "Terminal", sub: "Ctrl+`", code: "Backquote", mods: ["ctrl"] },
        ...COMMON_EDIT_ACTIONS,
      ],
      prompts: [
        "Fix the error",
        "Explain this flow",
        "Refactor cleanly",
        "Write tests",
        "Continue",
        "git status",
        "git diff",
      ],
    },
    antigravity: {
      name: "Antigravity",
      actions: [
        { label: "Send / OK", sub: "Enter", code: "Enter", mods: [], cls: "key-accent" },
        { label: "Cancel", sub: "Esc", code: "Escape", mods: [], cls: "key-mod" },
        { label: "Complete", sub: "Tab", code: "Tab", mods: [], cls: "key-mod" },
        { label: "Newline", sub: "Shift+Ent", code: "Enter", mods: ["shift"], cls: "key-mod" },
        { label: "Stop / ^C", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "Chat", sub: "Ctrl+L", code: "L", mods: ["ctrl"] },
        { label: "Inline AI", sub: "Ctrl+I", code: "I", mods: ["ctrl"] },
        { label: "Palette", sub: "Ctrl+Sh+P", code: "P", mods: ["ctrl", "shift"] },
        { label: "Open File", sub: "Ctrl+P", code: "P", mods: ["ctrl"] },
        { label: "Terminal", sub: "Ctrl+`", code: "Backquote", mods: ["ctrl"] },
        ...COMMON_EDIT_ACTIONS,
      ],
      prompts: [
        "Fix it",
        "Continue",
        "/plan",
        "/compact",
        "/goal",
        "Keep it minimal",
        "Write tests",
      ],
    },
    claude: {
      name: "Claude Code",
      actions: [
        { label: "Approve", sub: "Enter", code: "Enter", mods: [], cls: "key-accent" },
        { label: "Interrupt", sub: "Esc", code: "Escape", mods: [], cls: "key-mod" },
        { label: "Mode", sub: "Shift+Tab", code: "Tab", mods: ["shift"], cls: "key-mod" },
        { label: "Newline", sub: "Shift+Ent", code: "Enter", mods: ["shift"], cls: "key-mod" },
        { label: "Stop / ^C", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "Clear", sub: "Ctrl+L", code: "L", mods: ["ctrl"] },
        { label: "History", sub: "Ctrl+R", code: "R", mods: ["ctrl"] },
        { label: "Transcript", sub: "Ctrl+O", code: "O", mods: ["ctrl"] },
        { label: "Background", sub: "Ctrl+B", code: "B", mods: ["ctrl"] },
        { label: "Exit CLI", sub: "Ctrl+D", code: "D", mods: ["ctrl"] },
        { label: "Complete", sub: "Tab", code: "Tab", mods: [] },
        { label: "Prev", sub: "ArrowUp", code: "ArrowUp", mods: [] },
        { label: "Next", sub: "ArrowDown", code: "ArrowDown", mods: [] },
        { label: "Yes", sub: "Y", code: "Y", mods: [] },
        { label: "No", sub: "N", code: "N", mods: [] },
        { label: "Copy", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "Paste", sub: "Ctrl+V", code: "V", mods: ["ctrl"], cls: "key-mod" },
        { label: "Undo", sub: "Ctrl+Z", code: "Z", mods: ["ctrl"], cls: "key-mod" },
        { label: "Find", sub: "Ctrl+F", code: "F", mods: ["ctrl"], cls: "key-mod" },
        { label: "Select All", sub: "Ctrl+A", code: "A", mods: ["ctrl"], cls: "key-mod" },
      ],
      prompts: [
        "/plan",
        "/compact",
        "/clear",
        "/help",
        "/model",
        "Fix the error",
        "Run tests",
        "git status",
        "git diff",
      ],
    },
    vscode: {
      name: "VS Code / CLI",
      actions: [
        { label: "Run / Debug", sub: "F5", code: "F5", mods: [], cls: "key-accent" },
        { label: "Stop / ^C", sub: "Ctrl+C", code: "C", mods: ["ctrl"], cls: "key-mod" },
        { label: "Complete", sub: "Tab", code: "Tab", mods: [], cls: "key-mod" },
        { label: "Newline", sub: "Shift+Ent", code: "Enter", mods: ["shift"], cls: "key-mod" },
        { label: "Cancel", sub: "Esc", code: "Escape", mods: [], cls: "key-mod" },
        { label: "Copilot", sub: "Ctrl+Alt+I", code: "I", mods: ["ctrl", "alt"] },
        { label: "Inline Chat", sub: "Ctrl+I", code: "I", mods: ["ctrl"] },
        { label: "Palette", sub: "Ctrl+Sh+P", code: "P", mods: ["ctrl", "shift"] },
        { label: "Open File", sub: "Ctrl+P", code: "P", mods: ["ctrl"] },
        { label: "Terminal", sub: "Ctrl+`", code: "Backquote", mods: ["ctrl"] },
        { label: "Explorer", sub: "Ctrl+Sh+E", code: "E", mods: ["ctrl", "shift"] },
        { label: "Git Panel", sub: "Ctrl+Sh+G", code: "G", mods: ["ctrl", "shift"] },
        { label: "Sidebar", sub: "Ctrl+B", code: "B", mods: ["ctrl"] },
        { label: "Bottom", sub: "Ctrl+J", code: "J", mods: ["ctrl"] },
        { label: "Format", sub: "Sh+Alt+F", code: "F", mods: ["shift", "alt"] },
        ...COMMON_EDIT_ACTIONS.slice(0, 3),
        { label: "Paste", sub: "Ctrl+V", code: "V", mods: ["ctrl"], cls: "key-mod" },
        { label: "Find", sub: "Ctrl+F", code: "F", mods: ["ctrl"], cls: "key-mod" },
      ],
      prompts: [
        "codex",
        "gemini",
        "Fix the error",
        "Explain this",
        "Write tests",
        "git status",
        "git diff",
      ],
    },
  };

  function renderVibeProfile() {
    const profile = VIBE_PROFILES[state.vibeProfile] || VIBE_PROFILES.cursor;
    vibeProfilesEl.querySelectorAll(".vibe-prof-btn").forEach((b) => {
      const active = b.dataset.profile === state.vibeProfile;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });

    vibeActionsEl.replaceChildren();
    for (const act of profile.actions) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key vibe-key" + (act.cls ? ` ${act.cls}` : "");
      const main = document.createElement("span");
      main.textContent = act.label;
      const sub = document.createElement("span");
      sub.className = "key-sub";
      sub.textContent = act.sub;
      btn.append(main, sub);
      const actKind = keySoundKind(act.code);
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        btn.classList.add("is-down");
        queueMicrotask(() => {
          buzz();
          playKeyClick(actKind);
        });
        sendInput({ type: "key", code: act.code, mods: act.mods });
        releaseArmedMods();
      });
      const up = () => {
        const wasDown = btn.classList.contains("is-down");
        btn.classList.remove("is-down");
        if (wasDown) queueMicrotask(() => playKeyRelease(actKind));
      };
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      vibeActionsEl.appendChild(btn);
    }

    vibePromptsEl.replaceChildren();
    for (const prompt of profile.prompts) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "vibe-chip";
      chip.textContent = prompt;
      chip.addEventListener("click", () => {
        buzz();
        sendInput({ type: "text", text: prompt });
      });
      vibePromptsEl.appendChild(chip);
    }
  }

  function buildVibePanel() {
    if (!VIBE_PROFILES[state.vibeProfile]) {
      state.vibeProfile = "cursor";
    }
    let vibeAuto = localStorage.getItem("tabkeys_vibe_auto") !== "0";

    const syncAutoBtn = () => {
      const ab = vibeProfilesEl.querySelector("[data-vibe-auto]");
      if (ab) {
        ab.classList.toggle("is-active", vibeAuto);
        ab.setAttribute("aria-pressed", String(vibeAuto));
      }
    };

    window.__tabkeysSetAutoVibe = (id) => {
      if (!vibeAuto || !VIBE_PROFILES[id] || state.vibeProfile === id) return;
      state.vibeProfile = id;
      localStorage.setItem(VIBE_PROFILE_KEY, id);
      renderVibeProfile();
      syncAutoBtn();
    };

    vibeProfilesEl.replaceChildren();
    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.className = "vibe-prof-btn";
    autoBtn.dataset.vibeAuto = "1";
    autoBtn.setAttribute("aria-pressed", String(vibeAuto));
    autoBtn.title = "Auto-detect active AI IDE on PC";
    autoBtn.textContent = "Auto";
    autoBtn.addEventListener("click", () => {
      buzz();
      vibeAuto = !vibeAuto;
      localStorage.setItem("tabkeys_vibe_auto", vibeAuto ? "1" : "0");
      syncAutoBtn();
    });
    vibeProfilesEl.appendChild(autoBtn);

    for (const [id, prof] of Object.entries(VIBE_PROFILES)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "vibe-prof-btn";
      btn.dataset.profile = id;
      btn.setAttribute("role", "tab");
      btn.textContent = prof.name;
      btn.addEventListener("click", () => {
        buzz();
        vibeAuto = false;
        localStorage.setItem("tabkeys_vibe_auto", "0");
        state.vibeProfile = id;
        localStorage.setItem(VIBE_PROFILE_KEY, id);
        renderVibeProfile();
        syncAutoBtn();
      });
      vibeProfilesEl.appendChild(btn);
    }
    syncAutoBtn();

    renderVibeProfile();

    vibeNavEl.replaceChildren();
    const navDefs = [
      k("esc", "Escape", { w: 1, cls: "key-mod" }),
      k("tab", "Tab", { w: 1, cls: "key-mod" }),
      k("delete", "Backspace", { w: 1.2, cls: "key-mod" }),
      k("", "ArrowLeft", { w: 0.9, cls: "key-mod key-arrow", arrow: "left", ariaLabel: "Left arrow" }),
      k("", "ArrowUp", { w: 0.9, cls: "key-mod key-arrow", arrow: "up", ariaLabel: "Up arrow" }),
      k("", "ArrowDown", { w: 0.9, cls: "key-mod key-arrow", arrow: "down", ariaLabel: "Down arrow" }),
      k("", "ArrowRight", { w: 0.9, cls: "key-mod key-arrow", arrow: "right", ariaLabel: "Right arrow" }),
      k("space", "Space", { w: 1.6 }),
      k("return", "Enter", { w: 1.4, cls: "key-accent" }),
    ];
    for (const def of navDefs) {
      vibeNavEl.appendChild(createKeyElement(def));
    }
  }

  vibeNlBtn.addEventListener("click", () => {
    buzz();
    sendInput({ type: "key", code: "Enter", mods: ["shift"] });
  });

  vibePromptForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = vibePromptInput.value;
    if (!text) return;
    buzz();
    let ok = false;
    if (text.length <= 200) {
      ok = await sendInput({ type: "text", text });
    } else {
      try {
        const res = await apiPost("/api/clipboard", { text, paste: true });
        ok = Boolean(res && res.data.ok);
      } catch {
        setStatus("PC unreachable", "error");
      }
    }
    if (ok) {
      sendInput({ type: "key", code: "Enter", mods: [] });
      vibePromptInput.value = "";
    }
  });

  // Boot
  if (window.isSecureContext && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  const DECK_PAGES = {
    System: [
      { label: "Lock PC", macro: "MetaLeft+L", icon: "close", accent: true },
      { label: "Screenshot", macro: "MetaLeft+ShiftLeft+S", icon: "fullscreen" },
      { label: "Task Mgr", macro: "ControlLeft+ShiftLeft+Escape", icon: "save" },
      { label: "Settings", macro: "MetaLeft+I", icon: "search" },
      { label: "Task View", macro: "MetaLeft+Tab", icon: "copy" },
      { label: "Desktop", macro: "MetaLeft+D", icon: "fullscreen" },
      { label: "Explorer", macro: "MetaLeft+E", icon: "paste" },
      { label: "Run", macro: "MetaLeft+R", icon: "fwd" },
      { label: "Copy", macro: "ControlLeft+C", icon: "copy" },
      { label: "Paste", macro: "ControlLeft+V", icon: "paste" },
      { label: "Undo", macro: "ControlLeft+Z", icon: "undo" },
      { label: "Redo", macro: "ControlLeft+Y", icon: "reload" },
    ],
    Media: [
      { label: "Prev", macro: "MediaPrev", icon: "prev" },
      { label: "Play/Pause", macro: "MediaPlayPause", icon: "play", accent: true },
      { label: "Next", macro: "MediaNext", icon: "next" },
      { label: "Stop", macro: "MediaStop", icon: "close" },
      { label: "Vol −", macro: "VolumeDown", icon: "volDown" },
      { label: "Mute", macro: "VolumeMute", icon: "volMute" },
      { label: "Vol +", macro: "VolumeUp", icon: "volUp" },
      { label: "Fullscreen", macro: "F11", icon: "fullscreen" },
      { label: "Back 5s", macro: "ArrowLeft", icon: "back" },
      { label: "Fwd 5s", macro: "ArrowRight", icon: "fwd" },
      { label: "Captions", macro: "C", icon: "save" },
      { label: "Theater", macro: "T", icon: "fullscreen" },
    ],
    Browser: [
      { label: "Back", macro: "AltLeft+ArrowLeft", icon: "back" },
      { label: "Forward", macro: "AltLeft+ArrowRight", icon: "fwd" },
      { label: "Reload", macro: "ControlLeft+R", icon: "reload" },
      { label: "New Tab", macro: "ControlLeft+T", icon: "plus", accent: true },
      { label: "Close Tab", macro: "ControlLeft+W", icon: "close" },
      { label: "Reopen", macro: "ControlLeft+ShiftLeft+T", icon: "undo" },
      { label: "Prev Tab", macro: "ControlLeft+ShiftLeft+Tab", icon: "prev" },
      { label: "Next Tab", macro: "ControlLeft+Tab", icon: "next" },
      { label: "Address", macro: "ControlLeft+L", icon: "search" },
      { label: "Find", macro: "ControlLeft+F", icon: "search" },
      { label: "History", macro: "ControlLeft+H", icon: "reload" },
      { label: "Downloads", macro: "ControlLeft+J", icon: "save" },
    ],
    Code: [
      { label: "Palette", macro: "ControlLeft+ShiftLeft+P", icon: "search", accent: true },
      { label: "Quick Open", macro: "ControlLeft+P", icon: "copy" },
      { label: "Find", macro: "ControlLeft+F", icon: "search" },
      { label: "Replace", macro: "ControlLeft+H", icon: "reload" },
      { label: "Comment", macro: "ControlLeft+Slash", icon: "cut" },
      { label: "Format", macro: "ShiftLeft+AltLeft+F", icon: "save" },
      { label: "Terminal", macro: "ControlLeft+Backquote", icon: "fwd" },
      { label: "Run / Debug", macro: "F5", icon: "play" },
      { label: "Save", macro: "ControlLeft+S", icon: "save" },
      { label: "Sidebar", macro: "ControlLeft+B", icon: "copy" },
      { label: "Split", macro: "ControlLeft+Backslash", icon: "plus" },
      { label: "Close Tab", macro: "ControlLeft+W", icon: "close" },
    ],
  };

  let activeDeckPage = "System";

  function renderDeck(page) {
    if (!deckPagesEl || !deckGridEl || !DECK_PAGES[page]) return;
    activeDeckPage = page;
    deckPagesEl.replaceChildren();
    for (const name of Object.keys(DECK_PAGES)) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "deck-page-btn" + (name === activeDeckPage ? " is-active" : "");
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(name === activeDeckPage));
      tab.textContent = name;
      tab.addEventListener("click", () => {
        buzz();
        renderDeck(name);
      });
      deckPagesEl.appendChild(tab);
    }
    deckGridEl.replaceChildren();
    for (const item of DECK_PAGES[activeDeckPage]) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "deck-tile" + (item.accent ? " is-accent" : "");
      const svg = makeIconSvg(item.icon, 22);
      if (svg) tile.appendChild(svg);
      const label = document.createElement("span");
      label.textContent = item.label;
      tile.appendChild(label);
      tile.addEventListener("click", () => {
        fireMacro(item.macro);
        tile.classList.add("is-fired");
        setTimeout(() => tile.classList.remove("is-fired"), 180);
      });
      deckGridEl.appendChild(tile);
    }
  }

  buildKeyboard();
  renderTouchBar("general");
  renderDeck("System");
  buildVibePanel();
  setupGlideListeners();
  setupTrackpad();

  const params = new URLSearchParams(window.location.search);
  const urlPin = params.get("pin");
  if (urlPin) {
    // Strip PIN from URL bar immediately so it isn't left in history.
    history.replaceState(null, "", window.location.pathname);
    tryPair(urlPin.replace(/\D/g, ""));
  } else {
    fetch("/api/session", { credentials: "same-origin" })
      .then((r) => r.json())
      .then((d) => {
        if (d.paired) showDeck();
        else showPairScreen();
      })
      .catch(() => showPairScreen());
  }
})();
