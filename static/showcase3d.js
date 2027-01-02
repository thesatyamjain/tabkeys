/* TabKeys 3D Keycaps & Showcase — lazy-loaded Three.js 0.149.0 (demand-driven, 0% idle GPU) */
(() => {
  "use strict";

  const PALETTES = {
    default: {
      name: "Default",
      bg: 0x161513,
      caseColor: 0x262320,
      caseRough: 0.54,
      caseMetal: 0.24,
      plateColor: 0x11100e,
      capRough: 0.72,
      profile: "cherry",
      base: [0x3c3833, 0xf2ede4],
      mod: [0x302d29, 0xd8d1c7],
      fn: [0x2a2723, 0xcdc6bb],
      accent: [0xe05a2b, 0xfff8f5],
      keys: {},
    },
    retro: {
      name: "Retro",
      bg: 0x9ecae6,
      caseColor: 0xe6e4dc,
      caseRough: 0.62,
      caseMetal: 0.04,
      plateColor: 0x1c2026,
      capRough: 0.78,
      profile: "cherry",
      base: [0x1c519a, 0xf7fafe],
      mod: [0x1c519a, 0xf7fafe],
      fn: [0x24738e, 0xf7fafe],
      accent: [0xe69222, 0xf7fafe],
      keys: {
        F5: 0x1c519a, F6: 0x1c519a, F7: 0x1c519a, F8: 0x1c519a,
        F9: 0xd63024, F10: 0xd63024, F11: 0xd63024, F12: 0xd63024,
        PRINT: 0x24738e, DEL: 0xd63024, ESC: 0xe69222,
        "`": 0x24738e, "1": 0x24738e, "2": 0x24738e, "3": 0x24738e, "4": 0x24738e, "5": 0x24738e,
        "6": 0x24738e, "7": 0x24738e, "8": 0x24738e, "9": 0x24738e, "0": 0x24738e, "-": 0x24738e, "=": 0x24738e,
        BKSP: 0xe69222, "\\": 0xe69222, RET: 0xe69222, RSH: 0xe69222,
        RALT: 0xe69222, RWIN: 0xe69222,
        W: 0xd63024, Y: 0xd63024, U: 0xd63024, I: 0xd63024, A: 0xd63024, S: 0xd63024, D: 0xd63024, J: 0xd63024,
        E: 0xe69222, R: 0xe69222, T: 0xe69222, F: 0xe69222, G: 0xe69222, H: 0xe69222, V: 0xe69222, B: 0xe69222, N: 0xe69222,
        O: 0x24738e, P: 0x24738e, K: 0x24738e, L: 0x24738e, M: 0x24738e, SPACE: 0x24738e,
        LEFT: 0xd63024, UP: 0xd63024, DOWN: 0xd63024, RIGHT: 0xd63024,
      },
      // Reference photo 1 uses crisp white legends across all colorblock caps including amber
      darkText: [],
    },
    mono: {
      name: "Mono",
      bg: 0xd6d6d2,
      caseColor: 0xb9bab5,
      caseRough: 0.34,
      caseMetal: 0.56,
      plateColor: 0x20201e,
      capRough: 0.78,
      profile: "pebble",
      base: [0xeeede9, 0x252622],
      mod: [0xe1e0db, 0x252622],
      fn: [0xe1e0db, 0x252622],
      accent: [0xdc4a1d, 0xfff8f5],
      keys: {
        ESC: 0xdc4a1d, LEFT: 0xdc4a1d, UP: 0xdc4a1d, DOWN: 0xdc4a1d, RIGHT: 0xdc4a1d,
      },
      darkText: [],
    },
    mecha: {
      name: "Mecha",
      bg: 0xc9d9ec,
      caseColor: 0xf1f3f8,
      caseRough: 0.48,
      caseMetal: 0.06,
      plateColor: 0x2a3140,
      capRough: 0.68,
      profile: "cherry",
      base: [0xfbfcfe, 0x1d2945],
      mod: [0x245cc2, 0xf6f9ff],
      fn: [0xfbfcfe, 0x1d2945],
      accent: [0xcf2924, 0xfff6f5],
      keys: {
        ESC: 0x222638, PRINT: 0xcf2924, DEL: 0x245cc2,
        WIN: 0xcf2924, RWIN: 0xcf2924,
        LEFT: 0xcf2924, UP: 0xcf2924, DOWN: 0xcf2924, RIGHT: 0xcf2924,
        F5: 0xf6c218, F6: 0xf6c218, F7: 0xf6c218, F8: 0xf6c218,
        CAPS: 0xf6c218, SPACE: 0xf6c218,
        BKSP: 0x245cc2, RET: 0xcf2924,
      },
      darkText: ["F5", "F6", "F7", "F8", "CAPS", "SPACE"],
    },
    cyber: {
      name: "Cyber",
      bg: 0xdce1e8,
      caseColor: 0xc4c9d2,
      caseRough: 0.42,
      caseMetal: 0.38,
      plateColor: 0x181e28,
      capRough: 0.62,
      profile: "cherry",
      base: [0x1f5ec7, 0xf5f9ff],
      mod: [0xf5f7fb, 0x1a263c],
      fn: [0x1f5ec7, 0xf5f9ff],
      accent: [0xd92727, 0xfff6f6],
      keys: {
        "`": 0xf5c518, "1": 0xf5c518, "2": 0xf5c518, "3": 0xf5c518, "4": 0xf5c518,
        F1: 0xf5c518, F2: 0xf5c518, F3: 0xf5c518, F4: 0xf5c518, CTRL: 0xf5c518, FN: 0xf5c518,
        "5": 0xf5f7fb, "6": 0xf5f7fb, "7": 0xf5f7fb, "8": 0xf5f7fb,
        F5: 0xf5f7fb, F6: 0xf5f7fb, F7: 0xf5f7fb, F8: 0xf5f7fb,
        "9": 0xd92727, "0": 0xd92727, "-": 0xd92727, "=": 0xd92727,
        F9: 0xd92727, F10: 0xd92727, F11: 0xd92727, F12: 0xd92727, DEL: 0xd92727,
        ESC: 0xd92727, ALT: 0xd92727, RALT: 0xd92727, WIN: 0xd92727, RWIN: 0xd92727,
        PRINT: 0xf5f7fb, BKSP: 0xf5f7fb,
        LEFT: 0x1f5ec7, UP: 0x1f5ec7, DOWN: 0x1f5ec7, RIGHT: 0x1f5ec7,
      },
      darkText: ["`", "1", "2", "3", "4", "F1", "F2", "F3", "F4", "CTRL", "FN", "5", "6", "7", "8", "F5", "F6", "F7", "F8", "TAB", "CAPS", "LSH", "RSH", "BKSP", "PRINT"],
    },
    matcha: {
      name: "Matcha",
      bg: 0x333a2e,
      caseColor: 0xece5d8,
      caseRough: 0.62,
      caseMetal: 0.03,
      plateColor: 0x3a3e30,
      capRough: 0.80,
      profile: "moa",
      base: [0xf4efe3, 0x2c3622],
      mod: [0x89a65e, 0x1b2412],
      fn: [0x89a65e, 0x1b2412],
      accent: [0xdeb23c, 0x261f08],
      keys: {
        LSH: 0xdeb23c, RSH: 0xdeb23c, RET: 0xdeb23c,
      },
      darkText: ["LSH", "RSH", "RET"],
    },
    card: {
      name: "Card",
      bg: 0x211b17,
      caseColor: 0xeae2d3,
      caseRough: 0.60,
      caseMetal: 0.04,
      plateColor: 0x1b1714,
      capRough: 0.74,
      profile: "cherry",
      base: [0xebddc0, 0x1a1511],
      mod: [0x1c1f24, 0xf5e8cb],
      fn: [0x1c1f24, 0xf5e8cb],
      accent: [0xb0232b, 0xfdf5e6],
      keys: {
        "`": 0xb0232b, "1": 0xb0232b, "2": 0xb0232b, "3": 0xb0232b, "4": 0xb0232b, "5": 0xb0232b,
        "6": 0xb0232b, "7": 0xb0232b, "8": 0xb0232b, "9": 0xb0232b, "0": 0xb0232b, "-": 0xb0232b, "=": 0xb0232b,
        RSH: 0xb0232b, LSH: 0x1a1d22, SPACE: 0x1a1d22,
        F1: 0x1c1f24, F2: 0x1c1f24, F3: 0x1c1f24, F4: 0x1c1f24,
        F5: 0x1c1f24, F6: 0x1c1f24, F7: 0x1c1f24, F8: 0x1c1f24,
        F9: 0x1c1f24, F10: 0x1c1f24, F11: 0x1c1f24, F12: 0x1c1f24,
      },
      darkText: [],
    },
  };

  // [id, widthUnits, role, realCode, stack?]
  // Bottom arrow column stacks UP + DOWN inside the same 1u slot (matching TabKeys' real layout)
  const LAYOUT = [
    [["ESC", 1.2, "fn", "Escape"], ["F1", 1, "fn", "F1"], ["F2", 1, "fn", "F2"], ["F3", 1, "fn", "F3"], ["F4", 1, "fn", "F4"], ["F5", 1, "fn", "F5"], ["F6", 1, "fn", "F6"], ["F7", 1, "fn", "F7"], ["F8", 1, "fn", "F8"], ["F9", 1, "fn", "F9"], ["F10", 1, "fn", "F10"], ["F11", 1, "fn", "F11"], ["F12", 1, "fn", "F12"], ["PRINT", 0.9, "fn", "PrintScreen"], ["DEL", 0.9, "fn", "Delete"]],
    [["`", 1, "base", "Backquote"], ["1", 1, "base", "1"], ["2", 1, "base", "2"], ["3", 1, "base", "3"], ["4", 1, "base", "4"], ["5", 1, "base", "5"], ["6", 1, "base", "6"], ["7", 1, "base", "7"], ["8", 1, "base", "8"], ["9", 1, "base", "9"], ["0", 1, "base", "0"], ["-", 1, "base", "Minus"], ["=", 1, "base", "Equal"], ["BKSP", 2, "mod", "Backspace"]],
    [["TAB", 1.5, "mod", "Tab"], ["Q", 1, "base", "Q"], ["W", 1, "base", "W"], ["E", 1, "base", "E"], ["R", 1, "base", "R"], ["T", 1, "base", "T"], ["Y", 1, "base", "Y"], ["U", 1, "base", "U"], ["I", 1, "base", "I"], ["O", 1, "base", "O"], ["P", 1, "base", "P"], ["[", 1, "base", "BracketLeft"], ["]", 1, "base", "BracketRight"], ["\\", 1.5, "base", "Backslash"]],
    [["CAPS", 1.75, "mod", "CapsLock"], ["A", 1, "base", "A"], ["S", 1, "base", "S"], ["D", 1, "base", "D"], ["F", 1, "base", "F"], ["G", 1, "base", "G"], ["H", 1, "base", "H"], ["J", 1, "base", "J"], ["K", 1, "base", "K"], ["L", 1, "base", "L"], [";", 1, "base", "Semicolon"], ["'", 1, "base", "Quote"], ["RET", 2.25, "accent", "Enter"]],
    [["LSH", 2.25, "mod", "ShiftLeft"], ["Z", 1, "base", "Z"], ["X", 1, "base", "X"], ["C", 1, "base", "C"], ["V", 1, "base", "V"], ["B", 1, "base", "B"], ["N", 1, "base", "N"], ["M", 1, "base", "M"], [",", 1, "base", "Comma"], [".", 1, "base", "Period"], ["/", 1, "base", "Slash"], ["RSH", 2.75, "mod", "ShiftRight"]],
    [["FN", 1, "mod", "FnToggle"], ["CTRL", 1, "mod", "ControlLeft"], ["ALT", 1, "mod", "AltLeft"], ["WIN", 1.25, "mod", "MetaLeft"], ["SPACE", 5.5, "base", "Space"], ["RWIN", 1.25, "mod", "MetaRight"], ["RALT", 1, "mod", "AltRight"], ["LEFT", 1, "mod", "ArrowLeft"], ["UPDOWN", 1, "mod", null, [["UP", "ArrowUp"], ["DOWN", "ArrowDown"]]], ["RIGHT", 1, "mod", "ArrowRight"]],
  ];

  const DUAL = {
    "`": ["~", "`"], "1": ["!", "1"], "2": ["@", "2"], "3": ["#", "3"], "4": ["$", "4"],
    "5": ["%", "5"], "6": ["^", "6"], "7": ["&", "7"], "8": ["*", "8"], "9": ["(", "9"],
    "0": [")", "0"], "-": ["_", "-"], "=": ["+", "="],
    "[": ["{", "["], "]": ["}", "]"], "\\": ["|", "\\"],
    ";": [":", ";"], "'": ["\"", "'"], ",": ["<", ","], ".": [">", "."], "/": ["?", "/"],
  };

  const CYBER_FN_SUB = {
    "1": "F1", "2": "F2", "3": "F3", "4": "F4", "5": "F5", "6": "F6",
    "7": "F7", "8": "F8", "9": "F9", "0": "F10", "-": "F11", "=": "F12",
  };

  const CARD_SUITS = ["♥", "♦", "♣", "♠"];
  const CARD_SUIT_MAP = {};
  "QWERTYUIOPASDFGHJKLZXCVBNM".split("").forEach((ch, idx) => {
    CARD_SUIT_MAP[ch] = { suit: CARD_SUITS[idx % 4], red: idx % 2 === 0 };
  });

  // Row profile specs: [height, tiltX (radians), dishDepth]
  const PROFILES = {
    cherry: [
      [0.58, 0.08, 0.055],  // R1 F-row
      [0.55, 0.07, 0.055],  // R1 num row
      [0.50, 0.02, 0.050],  // R2 QWERTY
      [0.48, -0.02, 0.050], // R3 home row
      [0.50, -0.06, 0.048], // R4 ZXCV
      [0.51, -0.05, 0.042], // R5 bottom row
    ],
    pebble: [
      [0.34, 0.0, 0.038],
      [0.34, 0.0, 0.038],
      [0.34, 0.0, 0.038],
      [0.34, 0.0, 0.038],
      [0.34, 0.0, 0.038],
      [0.34, 0.0, 0.038],
    ],
    moa: [
      [0.50, 0.0, 0.042],
      [0.50, 0.0, 0.042],
      [0.50, 0.0, 0.042],
      [0.50, 0.0, 0.042],
      [0.50, 0.0, 0.042],
      [0.50, 0.0, 0.042],
    ],
  };

  let state = null;
  let liveState = null;

  // Shared procedural Canvas2D PBT micro-grain bump texture (tiny overhead, created once)
  let pbtBumpTex = null;
  function getPbtBumpTexture() {
    if (pbtBumpTex) return pbtBumpTex;
    const size = 256;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(size, size);
    const d = img.data;
    // Deterministic PRNG for clean repeatable matte PBT grain
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(118 + (rand() - 0.5) * 44);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    pbtBumpTex = new THREE.CanvasTexture(c);
    pbtBumpTex.wrapS = THREE.RepeatWrapping;
    pbtBumpTex.wrapT = THREE.RepeatWrapping;
    pbtBumpTex.repeat.set(2, 2);
    return pbtBumpTex;
  }

  // Subtle brushed aluminum texture for Mono chassis
  let brushedTex = null;
  function getBrushedTexture() {
    if (brushedTex) return brushedTex;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#b9bab5";
    ctx.fillRect(0, 0, 256, 64);
    let seed = 9001;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let y = 0; y < 64; y++) {
      const a = 0.02 + rand() * 0.05;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(40,42,40,${a})`;
      ctx.fillRect(0, y, 256, 1);
    }
    brushedTex = new THREE.CanvasTexture(c);
    brushedTex.encoding = THREE.sRGBEncoding;
    brushedTex.wrapS = THREE.RepeatWrapping;
    brushedTex.wrapT = THREE.RepeatWrapping;
    brushedTex.repeat.set(4, 2);
    return brushedTex;
  }

  let blueprintTex = null;
  function getBlueprintTexture() {
    if (blueprintTex) return blueprintTex;
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#c9d9ec";
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(42, 78, 122, 0.14)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += 16) {
      ctx.beginPath(); ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i + 0.5); ctx.lineTo(512, i + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(42, 78, 122, 0.28)";
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i + 0.5, 0); ctx.lineTo(i + 0.5, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i + 0.5); ctx.lineTo(512, i + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(42, 78, 122, 0.24)";
    ctx.lineWidth = 1.25;
    for (const r of [64, 128, 192]) {
      ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(256, 40); ctx.lineTo(256, 472);
    ctx.moveTo(40, 256); ctx.lineTo(472, 256);
    ctx.stroke();
    blueprintTex = new THREE.CanvasTexture(c);
    blueprintTex.encoding = THREE.sRGBEncoding;
    blueprintTex.needsUpdate = true;
    return blueprintTex;
  }

  let rxBadgeTex = null;
  function getRxBadgeTexture() {
    if (rxBadgeTex) return rxBadgeTex;
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = "#c82722";
    ctx.font = "900 40px 'Arial Black', Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("RX-93", 8, 34);
    rxBadgeTex = new THREE.CanvasTexture(c);
    rxBadgeTex.encoding = THREE.sRGBEncoding;
    rxBadgeTex.anisotropy = 4;
    return rxBadgeTex;
  }

  function makeOledTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, "#fff4d9");
    g.addColorStop(0.76, "#f3a940");
    g.addColorStop(0.92, "#191512");
    g.addColorStop(1, "#12100d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 64);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    ctx.fillStyle = "#1d1812";
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(`${hh}:${mm}`, 206, 33);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  // Soft radial contact-shadow texture under each keycap on the switch plate
  let aoShadowTex = null;
  function getAoShadowTexture() {
    if (aoShadowTex) return aoShadowTex;
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 10, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,0.62)");
    g.addColorStop(0.65, "rgba(0,0,0,0.34)");
    g.addColorStop(1, "rgba(0,0,0,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    aoShadowTex = new THREE.CanvasTexture(c);
    return aoShadowTex;
  }

  // Sculpted rounded-rect keycap perimeter point (parameter u in [0, 1))
  function roundedRectPoint(hw, hd, r, t) {
    const cr = Math.min(r, hw * 0.92, hd * 0.92);
    const iw = Math.max(0, hw - cr);
    const id = Math.max(0, hd - cr);
    const perim = 4 * (iw + id) + 2 * Math.PI * cr;
    let s = ((t % 1) + 1) % 1 * perim;
    const arc = 0.5 * Math.PI * cr;

    // Start at top-right (+iw, -hd), go clockwise around top (+z is front, -z is back)
    // Segment 1: right edge (-id to +id)
    const rightLen = 2 * id;
    if (s < arc) {
      const a = -Math.PI / 2 + (s / cr);
      return [iw + Math.cos(a) * cr, -id + Math.sin(a) * cr];
    }
    s -= arc;
    if (s < rightLen) {
      return [hw, -id + s];
    }
    s -= rightLen;
    if (s < arc) {
      const a = s / cr;
      return [iw + Math.cos(a) * cr, id + Math.sin(a) * cr];
    }
    s -= arc;
    const botLen = 2 * iw;
    if (s < botLen) {
      return [iw - s, hd];
    }
    s -= botLen;
    if (s < arc) {
      const a = Math.PI / 2 + (s / cr);
      return [-iw + Math.cos(a) * cr, id + Math.sin(a) * cr];
    }
    s -= arc;
    if (s < rightLen) {
      return [-hw, id - s];
    }
    s -= rightLen;
    if (s < arc) {
      const a = Math.PI + (s / cr);
      return [-iw + Math.cos(a) * cr, -id + Math.sin(a) * cr];
    }
    s -= arc;
    return [-iw + Math.min(botLen, s), -hd];
  }

  /**
   * Build sculpted beveled, tapered keycap with genuine concave top finger dish.
   * Group 0 = side skirts & bevel shoulder (solid matte PBT material)
   * Group 1 = concave top dish face (high-res Canvas2D legend texture)
   */
  function makeSculptedKeycapGeo(w, h, d, profile, tiltX, dishDepth) {
    const isPebble = profile === "pebble";
    const isMoa = profile === "moa";

    const hwBase = w * 0.5;
    const hdBase = d * 0.5;
    // Top face tapers inward — wider side skirts for Cherry, softer dome for MOA/Pebble
    const taperX = isPebble ? Math.min(0.08, w * 0.08) : isMoa ? Math.min(0.11, w * 0.11) : Math.min(0.135, w * 0.14);
    const taperZ = isPebble ? d * 0.09 : isMoa ? d * 0.12 : d * 0.16;
    const hwTop = hwBase - taperX;
    const hdTop = hdBase - taperZ;

    const rBase = isMoa ? Math.min(0.22, w * 0.24, d * 0.24) : isPebble ? Math.min(0.18, w * 0.20, d * 0.20) : Math.min(0.09, w * 0.11, d * 0.11);
    const rTop = isMoa ? Math.min(0.21, hwTop * 0.42, hdTop * 0.42) : isPebble ? Math.min(0.17, hwTop * 0.36, hdTop * 0.36) : Math.min(0.075, hwTop * 0.22, hdTop * 0.22);

    const segP = isMoa || isPebble ? 40 : 32;
    const segV = 5;

    const positions = [];
    const uvs = [];
    const sideIndices = [];
    const topIndices = [];

    // 1. Skirt + curved top shoulder rings (y from 0 to h)
    const ringCount = segV + 1;
    const stride = segP + 1;
    for (let v = 0; v <= segV; v++) {
      const f = v / segV; // 0 = base, 1 = top dish lip
      // Slight convex flare on skirt, smooth shoulder roll near top
      const ease = f < 0.78
        ? (f / 0.78) * 0.86
        : 0.86 + 0.14 * Math.sin(((f - 0.78) / 0.22) * (Math.PI / 2));
      const yBase = isMoa
        ? h * (f < 0.65 ? (f / 0.65) * 0.72 : 0.72 + 0.28 * Math.sin(((f - 0.65) / 0.35) * (Math.PI / 2)))
        : h * (f < 0.80 ? (f / 0.80) * 0.88 : 0.88 + 0.12 * Math.sin(((f - 0.80) / 0.20) * (Math.PI / 2)));

      const curHW = hwBase + (hwTop - hwBase) * ease;
      const curHD = hdBase + (hdTop - hdBase) * ease;
      const curR = rBase + (rTop - rBase) * ease;

      // Extra bevel lip squeeze on last ring
      const lipSqueeze = v === segV ? (isMoa ? 0.94 : isPebble ? 0.95 : 0.97) : 1.0;

      for (let i = 0; i <= segP; i++) {
        const u = i / segP;
        const [x0, z0] = roundedRectPoint(curHW * lipSqueeze, curHD * lipSqueeze, curR * lipSqueeze, u);
        // Apply subtle row profile tilt to upper rings only so bottom sits flat on switch plate
        const tiltOff = Math.sin(tiltX) * z0 * f;
        // Shift slightly backward on Cherry so front skirt is taller & sloped
        const zShift = !isPebble && !isMoa ? -f * 0.025 : 0;
        positions.push(x0, yBase + tiltOff, z0 + zShift);
        uvs.push(u * Math.max(1, w * 0.8), f);
      }
    }

    for (let v = 0; v < segV; v++) {
      for (let i = 0; i < segP; i++) {
        const a = v * stride + i;
        const b = a + 1;
        const c = (v + 1) * stride + i;
        const e = c + 1;
        // CCW outward normals around perimeter going clockwise in XZ (x+, z+)
        sideIndices.push(a, c, b);
        sideIndices.push(b, c, e);
      }
    }

    // 2. Genuine concave spherical/ellipsoidal top finger dish grid mapped cleanly to UV [0..1]
    const topStart = positions.length / 3;
    const gx = Math.max(8, Math.round(w * 7));
    const gz = 8;
    const topHW = hwTop * (isMoa ? 0.94 : isPebble ? 0.95 : 0.97);
    const topHD = hdTop * (isMoa ? 0.94 : isPebble ? 0.95 : 0.97);
    const topCorner = rTop * (isMoa ? 0.94 : isPebble ? 0.95 : 0.97);
    const zTopShift = !isPebble && !isMoa ? -0.025 : 0;

    // Project a normalized [-1..1] square point onto a smooth rounded rectangle interior
    const mapDishXY = (nx, nz) => {
      const ix = Math.max(0.001, topHW - topCorner);
      const iz = Math.max(0.001, topHD - topCorner);
      let x = nx * topHW;
      let z = nz * topHD;
      const ax = Math.abs(x);
      const az = Math.abs(z);
      if (ax > ix && az > iz) {
        const dx = ax - ix;
        const dz = az - iz;
        const len = Math.hypot(dx, dz);
        if (len > topCorner) {
          const s = topCorner / len;
          x = Math.sign(x) * (ix + dx * s);
          z = Math.sign(z) * (iz + dz * s);
        }
      }
      return [x, z];
    };

    for (let j = 0; j <= gz; j++) {
      const vz = j / gz; // 0 (back, -z) to 1 (front, +z)
      const nz = vz * 2 - 1;
      for (let i = 0; i <= gx; i++) {
        const ux = i / gx; // 0 (left, -x) to 1 (right, +x)
        const nx = ux * 2 - 1;
        const [x, z] = mapDishXY(nx, nz);

        // Concave dish: deepest at center (nx=0, nz=0), rising smoothly to rim
        const dxNorm = nx * (w > 1.8 ? 0.72 : 1.0);
        const dzNorm = nz;
        const r2 = Math.min(1.0, dxNorm * dxNorm * 0.72 + dzNorm * dzNorm * 0.95);
        const dish = (1 - r2) * dishDepth;
        // Edge drop so grid meets lip ring cleanly
        const tiltOff = Math.sin(tiltX) * z;
        const y = h - dish + tiltOff;

        positions.push(x, y, z + zTopShift);
        // Flip V so Canvas2D top (y=0) maps to back of keycap (-z)
        uvs.push(ux, 1 - vz);
      }
    }

    const gStride = gx + 1;
    for (let j = 0; j < gz; j++) {
      for (let i = 0; i < gx; i++) {
        const a = topStart + j * gStride + i;
        const b = a + 1;
        const c = topStart + (j + 1) * gStride + i;
        const e = c + 1;
        // CCW facing +Y
        topIndices.push(a, c, b);
        topIndices.push(b, c, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const allIndices = sideIndices.concat(topIndices);
    geo.setIndex(allIndices);
    geo.addGroup(0, sideIndices.length, 0);
    geo.addGroup(sideIndices.length, topIndices.length, 1);
    geo.computeVertexNormals();
    return geo;
  }

  // Recessed 4-wall beveled chassis frame using ExtrudeGeometry with outer rounded rect + inner key-well hole
  function makeCaseFrameGeo(totalW, totalD, wallPad, depth, cornerR) {
    const ow = totalW / 2 + wallPad;
    const od = totalD / 2 + wallPad;
    const iw = totalW / 2 + 0.09;
    const id = totalD / 2 + 0.09;
    const r = cornerR;

    const outer = new THREE.Shape();
    outer.moveTo(-ow + r, -od);
    outer.lineTo(ow - r, -od);
    outer.quadraticCurveTo(ow, -od, ow, -od + r);
    outer.lineTo(ow, od - r);
    outer.quadraticCurveTo(ow, od, ow - r, od);
    outer.lineTo(-ow + r, od);
    outer.quadraticCurveTo(-ow, od, -ow, od - r);
    outer.lineTo(-ow, -od + r);
    outer.quadraticCurveTo(-ow, -od, -ow + r, -od);

    const hole = new THREE.Path();
    const hr = 0.14;
    hole.moveTo(-iw + hr, -id);
    hole.lineTo(iw - hr, -id);
    hole.quadraticCurveTo(iw, -id, iw, -id + hr);
    hole.lineTo(iw, id - hr);
    hole.quadraticCurveTo(iw, id, iw - hr, id);
    hole.lineTo(-iw + hr, id);
    hole.quadraticCurveTo(-iw, id, -iw, id - hr);
    hole.lineTo(-iw, -id + hr);
    hole.quadraticCurveTo(-iw, -id, -iw + hr, -id);
    outer.holes.push(hole);

    const geo = new THREE.ExtrudeGeometry(outer, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 10,
    });
    // Rotate so extrusion lies along Y (from bottom upward)
    geo.rotateX(Math.PI / 2);
    return geo;
  }

  function hexStr(n) {
    return "#" + n.toString(16).padStart(6, "0");
  }

  function drawStarOutline(ctx, cx, cy, outerR, innerR, color, lw) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }

  // Tiny hardware icons for Mono F1–F12 row
  function drawMonoFnIcon(ctx, id, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (id === "F1" || id === "F2") {
      const r = id === "F1" ? 9 : 11;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      const rays = 8;
      const len = id === "F1" ? 6 : 9;
      for (let i = 0; i < rays; i++) {
        const a = (i * Math.PI * 2) / rays;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5));
        ctx.lineTo(cx + Math.cos(a) * (r + 5 + len), cy + Math.sin(a) * (r + 5 + len));
        ctx.stroke();
      }
    } else if (id === "F3") {
      ctx.strokeRect(cx - 22, cy - 12, 18, 13);
      ctx.strokeRect(cx + 2, cy - 14, 20, 14);
      ctx.strokeRect(cx - 10, cy + 5, 22, 10);
    } else if (id === "F4") {
      for (let r = -1; r <= 1; r++) {
        for (let col = -1; col <= 1; col++) {
          ctx.fillRect(cx + col * 12 - 3, cy + r * 12 - 3, 6, 6);
        }
      }
    } else if (id === "F5") {
      ctx.beginPath(); ctx.arc(cx, cy, 10, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 20, cy + 6); ctx.lineTo(cx + 20, cy + 6); ctx.stroke();
    } else if (id === "F6") {
      ctx.beginPath(); ctx.arc(cx, cy + 2, 12, Math.PI, 0); ctx.stroke();
      for (const a of [-2.4, -1.57, -0.74]) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 16, cy + 2 + Math.sin(a) * 16);
        ctx.lineTo(cx + Math.cos(a) * 23, cy + 2 + Math.sin(a) * 23);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(cx - 20, cy + 8); ctx.lineTo(cx + 20, cy + 8); ctx.stroke();
    } else if (id === "F7") {
      ctx.beginPath(); ctx.moveTo(cx - 2, cy); ctx.lineTo(cx + 12, cy - 11); ctx.lineTo(cx + 12, cy + 11); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 18, cy); ctx.lineTo(cx - 4, cy - 11); ctx.lineTo(cx - 4, cy + 11); ctx.closePath(); ctx.fill();
    } else if (id === "F8") {
      ctx.beginPath(); ctx.moveTo(cx - 18, cy - 11); ctx.lineTo(cx - 18, cy + 11); ctx.lineTo(cx - 2, cy); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx + 5, cy - 11, 5, 22);
      ctx.fillRect(cx + 14, cy - 11, 5, 22);
    } else if (id === "F9") {
      ctx.beginPath(); ctx.moveTo(cx + 2, cy); ctx.lineTo(cx - 12, cy - 11); ctx.lineTo(cx - 12, cy + 11); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 18, cy); ctx.lineTo(cx + 4, cy - 11); ctx.lineTo(cx + 4, cy + 11); ctx.closePath(); ctx.fill();
    } else if (id === "F10" || id === "F11" || id === "F12") {
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 6); ctx.lineTo(cx - 8, cy - 6); ctx.lineTo(cx + 2, cy - 15);
      ctx.lineTo(cx + 2, cy + 15); ctx.lineTo(cx - 8, cy + 6); ctx.lineTo(cx - 16, cy + 6);
      ctx.closePath(); ctx.fill();
      if (id === "F10") {
        ctx.beginPath();
        ctx.moveTo(cx + 9, cy - 7); ctx.lineTo(cx + 21, cy + 7);
        ctx.moveTo(cx + 21, cy - 7); ctx.lineTo(cx + 9, cy + 7);
        ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(cx + 3, cy, 11, -0.7, 0.7); ctx.stroke();
        if (id === "F12") {
          ctx.beginPath(); ctx.arc(cx + 3, cy, 18, -0.7, 0.7); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Cute minimalist botanical / citrus accent pip for Matcha theme
  function drawMatchaBotanical(ctx, id, w, h) {
    ctx.save();
    if (id === "ESC") {
      // Soft citrus slice
      const cx = w * 0.68, cy = h * 0.68, r = 34;
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff8e8";
      ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f5d06a";
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r - 10, a + 0.12, a + Math.PI / 3 - 0.12);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === "CAPS" || id === "TAB" || id === "BKSP") {
      // Minimalist two-leaf sprout
      const cx = w * 0.78, cy = h * 0.62;
      ctx.fillStyle = "#f6f2e8";
      ctx.beginPath(); ctx.ellipse(cx - 12, cy - 4, 22, 11, -0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6c8c42";
      ctx.beginPath(); ctx.ellipse(cx + 12, cy + 4, 18, 9, 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#2b381d";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 26, cy + 6); ctx.quadraticCurveTo(cx - 12, cy - 4, cx + 2, cy - 10); ctx.stroke();
    } else if (id === "LSH" || id === "RSH" || id === "RET") {
      // Warm little citrus bud / leaf accent
      const cx = w * 0.80, cy = h * 0.56;
      ctx.fillStyle = "#6e8e44";
      ctx.beginPath(); ctx.ellipse(cx, cy, 18, 9, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff6de";
      ctx.beginPath(); ctx.arc(cx - 16, cy + 8, 9, 0, Math.PI * 2); ctx.fill();
    } else if (id === "CTRL" || id === "ALT" || id === "WIN" || id === "FN" || id === "PRINT" || id === "DEL") {
      const cx = w * 0.72, cy = h * 0.70;
      ctx.fillStyle = "#f7f3e9";
      ctx.beginPath(); ctx.ellipse(cx, cy, 18, 10, -0.45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#d99f36";
      ctx.beginPath(); ctx.arc(cx - 1, cy + 1, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // High-res Canvas2D keycap top texture (256x256 for 1u, 512x192 for wide keys)
  function makeLegendTexture(id, widthUnits, bgHex, fgHex, styleId) {
    const isWide = widthUnits >= 1.9;
    const isHalfH = id === "UP" || id === "DOWN";
    const W = isWide ? 512 : 256;
    const H = isHalfH ? 128 : (isWide ? 192 : 256);
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    const bgStr = hexStr(bgHex);
    const fgStr = hexStr(fgHex);

    // 1. Special full-surface patterns
    if (styleId === "card" && id === "SPACE") {
      const cols = 10;
      const rows = 2;
      const cw = W / cols;
      const ch = H / rows;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? "#1a1d22" : "#f2e6c8";
          ctx.fillRect(col * cw, r * ch, cw + 0.5, ch + 0.5);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      return tex;
    }

    if (styleId === "card" && id === "LSH") {
      ctx.fillStyle = "#1c1f24";
      ctx.fillRect(0, 0, W, H);
      // Harlequin diamond pattern
      const dw = 64, dh = 96;
      for (let r = 0; r < 3; r++) {
        for (let col = -1; col <= 8; col++) {
          const cx = col * dw + (r % 2) * (dw / 2);
          const cy = r * (dh / 2) + 20;
          ctx.fillStyle = (r + col) % 2 === 0 ? "#c42932" : "#1f2228";
          ctx.beginPath();
          ctx.moveTo(cx, cy - dh / 2);
          ctx.lineTo(cx + dw / 2, cy);
          ctx.lineTo(cx, cy + dh / 2);
          ctx.lineTo(cx - dw / 2, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = "#f7e8ca";
      ctx.strokeStyle = "#14161a";
      ctx.lineWidth = 8;
      ctx.font = "700 66px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeText("Shift", W / 2, H / 2 + 4);
      ctx.fillText("Shift", W / 2, H / 2 + 4);
      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      return tex;
    }

    // Solid base fill
    ctx.fillStyle = bgStr;
    ctx.fillRect(0, 0, W, H);

    // Crisp matte PBT dish shading + sharper top-edge chamfer highlight (avoid pillowy wash)
    if (styleId !== "mecha" || id !== "ESC") {
      const dish = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.14, W * 0.5, H * 0.5, Math.max(W, H) * 0.58);
      dish.addColorStop(0, "rgba(0,0,0,0.055)");
      dish.addColorStop(0.68, "rgba(0,0,0,0.01)");
      dish.addColorStop(1, "rgba(255,255,255,0.085)");
      ctx.fillStyle = dish;
      ctx.fillRect(0, 0, W, H);

      const rim = ctx.createLinearGradient(0, 0, 0, H);
      rim.addColorStop(0, "rgba(255,255,255,0.16)");
      rim.addColorStop(0.09, "rgba(255,255,255,0)");
      rim.addColorStop(0.90, "rgba(0,0,0,0)");
      rim.addColorStop(1, "rgba(0,0,0,0.18)");
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Theme-specific artwork & legends
    if (styleId === "retro") {
      if (id === "ESC" || id === "PRINT" || id === "DEL") {
        drawStarOutline(ctx, W / 2, H / 2, 62, 26, "#f8fafc", 11);
      } else if (id === "SPACE") {
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 4;
        ctx.strokeRect(20, 20, W - 40, H - 40);
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.fillStyle = "#f8fafc";
        ctx.font = isHalfH ? "700 66px system-ui, sans-serif" : "700 84px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = { LEFT: "←", UP: "↑", DOWN: "↓", RIGHT: "→" }[id];
        ctx.fillText(arr, W / 2, H / 2 + 2);
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "600 54px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][0], 30, 28);
        ctx.font = "700 72px system-ui, -apple-system, sans-serif";
        ctx.fillText(DUAL[id][1], 30, 114);
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "700 86px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(id, 30, 32);
        if (id === "F" || id === "J") {
          ctx.fillRect(W / 2 - 28, H - 46, 56, 8);
        }
      } else {
        const modMap = {
          TAB: "⇥  Tab", CAPS: "Caps lock", BKSP: "←  Backspace",
          RET: "↵  Enter", LSH: "⇧  Shift", RSH: "⇧  Shift",
          CTRL: "Control", WIN: "Code", ALT: "Alt",
          RWIN: "Code", RALT: "Alt", FN: "Fn",
        };
        const label = modMap[id] || id;
        ctx.fillStyle = fgStr;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "600 46px system-ui, sans-serif" : (label.length > 5 ? "600 42px system-ui, sans-serif" : "600 52px system-ui, sans-serif");
        ctx.fillText(label, isWide ? 36 : 24, H / 2);
      }
    } else if (styleId === "mecha") {
      if (id === "ESC") {
        // Glowing blue-pink crystal visor novelty Esc
        const g = ctx.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, 145);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.24, "#6be7ff");
        g.addColorStop(0.55, "#d83384");
        g.addColorStop(1, "#2a1638");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // Mecha visor crest
        ctx.fillStyle = "#e6faff";
        ctx.beginPath();
        ctx.moveTo(W / 2, 46);
        ctx.lineTo(W / 2 + 52, 128);
        ctx.lineTo(W / 2 + 26, 206);
        ctx.lineTo(W / 2 - 26, 206);
        ctx.lineTo(W / 2 - 52, 128);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#29d3ff";
        ctx.fillRect(W / 2 - 36, 120, 72, 24);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 66, 98); ctx.lineTo(W / 2, 126); ctx.lineTo(W / 2 + 66, 98);
        ctx.stroke();
      } else if (id === "BKSP") {
        // Stylized winged blue RX-93 Backspace emblem
        ctx.strokeStyle = "#f8fbff";
        ctx.fillStyle = "#f8fbff";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(64, 124); ctx.lineTo(200, 68); ctx.lineTo(448, 68); ctx.lineTo(410, 92);
        ctx.lineTo(240, 92); ctx.lineTo(390, 118); ctx.lineTo(212, 118); ctx.closePath();
        ctx.fill();
        ctx.font = "900 italic 48px 'Arial Black', Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("RX-93", W / 2 + 8, H / 2 + 22);
      } else if (id === "RET") {
        // Detailed red / white / yellow shield crosshair Enter
        ctx.fillStyle = "#cf2924";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#f7f9fc";
        ctx.beginPath();
        ctx.moveTo(78, 34); ctx.lineTo(434, 34); ctx.lineTo(458, 96);
        ctx.lineTo(434, 158); ctx.lineTo(78, 158); ctx.lineTo(54, 96);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#c92520";
        ctx.beginPath();
        ctx.moveTo(106, 56); ctx.lineTo(406, 56); ctx.lineTo(422, 96);
        ctx.lineTo(406, 136); ctx.lineTo(106, 136); ctx.lineTo(90, 96);
        ctx.closePath(); ctx.fill();
        // Yellow crosshair
        ctx.fillStyle = "#ffd12e";
        ctx.fillRect(108, 90, 296, 12);
        ctx.fillRect(249, 60, 14, 72);
        ctx.strokeStyle = "#f7f9fc";
        ctx.lineWidth = 4;
        ctx.strokeRect(216, 72, 80, 48);
      } else if (id === "SPACE") {
        // Clean vibrant yellow spacebar with subtle recessed panel seam
        ctx.strokeStyle = "rgba(40, 30, 0, 0.14)";
        ctx.lineWidth = 4;
        ctx.strokeRect(32, 34, W - 64, H - 68);
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.fillStyle = "#ffffff";
        ctx.font = isHalfH ? "800 66px system-ui, sans-serif" : "800 84px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = { LEFT: "‹", UP: "⌃", DOWN: "⌄", RIGHT: "›" }[id];
        ctx.fillText(arr, W / 2, H / 2 + (id === "UP" ? 12 : id === "DOWN" ? -10 : 0));
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "700 56px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][0], 34, 28);
        ctx.font = "800 74px system-ui, sans-serif";
        ctx.fillText(DUAL[id][1], 34, 114);
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "800 94px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id, W / 2, H / 2 + 4);
      } else {
        const modMap = {
          TAB: "TAB", CAPS: "CAPS", LSH: "SHIFT", RSH: "SHIFT",
          CTRL: "CTRL", WIN: "WIN", ALT: "ALT", RWIN: "WIN", RALT: "ALT",
          FN: "FN", PRINT: "PRINT", DEL: "DEL",
        };
        const label = modMap[id] || id;
        ctx.fillStyle = fgStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "800 54px system-ui, sans-serif" : (label.length > 4 ? "800 44px system-ui, sans-serif" : "800 58px system-ui, sans-serif");
        ctx.fillText(label, W / 2, H / 2 + 2);
      }
    } else if (styleId === "mono") {
      if (id === "SPACE") {
        // Ultra-clean pebble spacebar
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        if (id === "DOWN") {
          // Subtle raised indicator bar matching reference photo 3
          ctx.fillStyle = "rgba(255,255,255,0.65)";
          ctx.fillRect(W / 2 - 44, H / 2 - 5, 88, 10);
        }
      } else if (id.startsWith("F") && id.length >= 2) {
        ctx.fillStyle = fgStr;
        ctx.font = "500 40px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(id, W / 2, 42);
        drawMonoFnIcon(ctx, id, W / 2, 152, fgStr);
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "500 52px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(DUAL[id][0], W / 2, 78);
        ctx.font = "500 62px system-ui, -apple-system, sans-serif";
        ctx.fillText(DUAL[id][1], W / 2, 166);
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "500 76px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id, W / 2, H / 2 + 2);
        if (id === "F" || id === "J") {
          ctx.fillStyle = "rgba(46,47,43,0.45)";
          ctx.fillRect(W / 2 - 30, H - 52, 60, 10);
        }
      } else {
        const modMap = {
          ESC: "esc", TAB: "tab", CAPS: "caps", BKSP: "backspace",
          RET: "↵", LSH: "shift", RSH: "shift", CTRL: "ctrl",
          WIN: "win", ALT: "alt", RWIN: "win", RALT: "alt", FN: "fn",
          PRINT: "prt", DEL: "del",
        };
        const label = modMap[id] || id.toLowerCase();
        ctx.fillStyle = fgStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = id === "RET" ? "500 72px system-ui, sans-serif" : (isWide ? "500 44px system-ui, sans-serif" : "500 48px system-ui, sans-serif");
        ctx.fillText(label, W / 2, H / 2 + 2);
      }
    } else if (styleId === "cyber") {
      if (id === "SPACE") {
        // Full blueprint circuit / core graphic Spacebar
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = 4;
        // Center reactor core
        const cx = W / 2, cy = H / 2;
        ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
        // Horizontal tech rails
        for (const dy of [-46, -24, 24, 46]) {
          ctx.beginPath();
          ctx.moveTo(24, cy + dy); ctx.lineTo(cx - 56, cy + dy);
          ctx.moveTo(cx + 56, cy + dy); ctx.lineTo(W - 24, cy + dy);
          ctx.stroke();
        }
        // Angled PCB traces & vent bars
        for (let i = 0; i < 6; i++) {
          const lx = 44 + i * 24;
          const rx = W - 44 - i * 24;
          ctx.fillRect(lx, cy - 14, 10, 28);
          ctx.fillRect(rx - 10, cy - 14, 10, 28);
        }
        ctx.strokeRect(18, 18, W - 36, H - 36);
      } else if (id === "ESC") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(W / 2, H / 2, 68, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 48px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("ESC", W / 2, H / 2 + 2);
      } else if (id === "CTRL") {
        // Yellow key with bold diagonal hazard stripe across lower half
        ctx.save();
        ctx.fillStyle = "#1f5ec7";
        for (let x = -40; x < W + 40; x += 56) {
          ctx.beginPath();
          ctx.moveTo(x, H);
          ctx.lineTo(x + 28, H);
          ctx.lineTo(x + 68, H * 0.56);
          ctx.lineTo(x + 40, H * 0.56);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = "#162442";
        ctx.font = "900 56px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText("CTRL", W / 2, 34);
      } else if (id === "RET") {
        // Angled tech red Enter with yellow accent return arrow
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(26, 26); ctx.lineTo(W - 44, 26); ctx.lineTo(W - 26, 44);
        ctx.lineTo(W - 26, H - 26); ctx.lineTo(44, H - 26); ctx.lineTo(26, H - 44);
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#ffdf3b";
        ctx.font = "900 64px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("↵", 54, H / 2 + 2);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 66px system-ui, sans-serif";
        ctx.fillText("ENTER", 136, H / 2 + 2);
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 10;
        ctx.lineJoin = "round";
        const cx = W / 2, cy = H / 2, sz = isHalfH ? 34 : 50;
        ctx.beginPath();
        if (id === "LEFT") { ctx.moveTo(cx - sz, cy); ctx.lineTo(cx + sz * 0.7, cy - sz * 0.75); ctx.lineTo(cx + sz * 0.7, cy + sz * 0.75); }
        else if (id === "RIGHT") { ctx.moveTo(cx + sz, cy); ctx.lineTo(cx - sz * 0.7, cy - sz * 0.75); ctx.lineTo(cx - sz * 0.7, cy + sz * 0.75); }
        else if (id === "UP") { ctx.moveTo(cx, cy - sz * 0.8); ctx.lineTo(cx + sz * 0.9, cy + sz * 0.65); ctx.lineTo(cx - sz * 0.9, cy + sz * 0.65); }
        else { ctx.moveTo(cx, cy + sz * 0.8); ctx.lineTo(cx + sz * 0.9, cy - sz * 0.65); ctx.lineTo(cx - sz * 0.9, cy - sz * 0.65); }
        ctx.closePath(); ctx.stroke();
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "800 60px 'Arial Black', Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][1] + " " + DUAL[id][0], 30, 34);
        if (CYBER_FN_SUB[id]) {
          ctx.font = "700 44px system-ui, sans-serif";
          ctx.globalAlpha = 0.78;
          ctx.fillText(CYBER_FN_SUB[id], 30, 140);
          ctx.globalAlpha = 1;
        }
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "900 108px 'Arial Black', Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id, W / 2, H / 2 + 6);
      } else {
        // Tech corner accent stripe on white mods
        if (bgHex === 0xf5f7fb) {
          ctx.fillStyle = "#d92727";
          ctx.fillRect(28, H - 36, W * 0.34, 12);
          ctx.fillStyle = "#1f5ec7";
          ctx.fillRect(28 + W * 0.36, H - 36, W * 0.22, 12);
        }
        const modMap = {
          TAB: "TAB", CAPS: "CAPS", BKSP: "BACKSPACE",
          LSH: "SHIFT", RSH: "SHIFT", WIN: "WIN",
          RWIN: "WIN", ALT: "ALT", RALT: "ALT", FN: "FN",
          PRINT: "PRTSC", DEL: "DEL",
        };
        const label = modMap[id] || id;
        ctx.fillStyle = fgStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "900 50px 'Arial Black', Arial, sans-serif" : (label.length > 4 ? "900 40px 'Arial Black', Arial, sans-serif" : "900 54px 'Arial Black', Arial, sans-serif");
        ctx.fillText(label, W / 2, H / 2 - (bgHex === 0xf5f7fb ? 8 : 0));
      }
    } else if (styleId === "card") {
      if (id === "ESC") {
        ctx.strokeStyle = "#d9b977";
        ctx.lineWidth = 8;
        ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.fillStyle = "#f2e3c2";
        ctx.font = "italic 700 62px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Esc", W / 2, H / 2 + 2);
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.fillStyle = "#f2e3c2";
        ctx.font = isHalfH ? "700 62px Georgia, serif" : "700 78px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = { LEFT: "◄", UP: "▲", DOWN: "▼", RIGHT: "►" }[id];
        ctx.fillText(arr, W / 2, H / 2);
      } else if (CARD_SUIT_MAP[id]) {
        const info = CARD_SUIT_MAP[id];
        // Vintage serif letter top-left
        ctx.fillStyle = info.red ? "#a31e25" : "#1e1b18";
        ctx.font = "700 86px Georgia, serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(id, 34, 28);
        // Alternating red/black playing-card suit pip bottom-right
        ctx.fillStyle = info.red ? "#c0262e" : "#1c1f24";
        ctx.font = "700 92px Georgia, serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(info.suit, W - 30, H - 20);
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "700 54px Georgia, serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][0], 30, 26);
        ctx.font = "700 72px Georgia, serif";
        ctx.fillText(DUAL[id][1], 30, 112);
        // Tiny gold suit pip on right
        ctx.fillStyle = bgHex === 0xb5262e ? "#f7d486" : "#b5262e";
        ctx.font = "700 62px Georgia, serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(CARD_SUITS[id.charCodeAt(0) % 4], W - 26, H - 24);
      } else {
        const modMap = {
          TAB: "Tab", CAPS: "Caps", BKSP: "Backspace", RET: "Enter",
          RSH: "Shift", CTRL: "Ctrl", WIN: "Win", ALT: "Alt",
          RWIN: "Win", RALT: "Alt", FN: "Fn", PRINT: "Prt", DEL: "Del",
        };
        const label = modMap[id] || id;
        ctx.fillStyle = fgStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "italic 700 52px Georgia, serif" : (label.length > 4 ? "italic 700 44px Georgia, serif" : "italic 700 54px Georgia, serif");
        ctx.fillText(label, W / 2, H / 2);
        // Ornate red/gold suit pip corner accent
        ctx.fillStyle = bgHex === 0xb5262e ? "#f7d486" : "#c0262e";
        ctx.font = "700 42px Georgia, serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(id === "RET" ? "♥" : id === "BKSP" ? "♠" : id === "CAPS" ? "♣" : "♦", W - 22, H - 16);
      }
    } else if (styleId === "matcha") {
      drawMatchaBotanical(ctx, id, W, H);
      if (id === "SPACE") {
        // Minimal clean cream bar
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.fillStyle = fgStr;
        ctx.font = isHalfH ? "700 58px system-ui, sans-serif" : "700 72px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = { LEFT: "←", UP: "↑", DOWN: "↓", RIGHT: "→" }[id];
        ctx.fillText(arr, W / 2, H / 2);
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "600 50px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][0], W / 2, 34);
        ctx.font = "700 70px system-ui, -apple-system, sans-serif";
        ctx.fillText(DUAL[id][1], W / 2, 114);
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "700 88px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id, W / 2, H / 2 + 2);
      } else {
        const modMap = {
          ESC: "Esc", TAB: "Tab", CAPS: "Caps", BKSP: "Backspace",
          RET: "Enter", LSH: "Shift", RSH: "Shift", CTRL: "Ctrl",
          WIN: "Win", ALT: "Alt", RWIN: "Win", RALT: "Alt", FN: "Fn",
          PRINT: "Prt", DEL: "Del",
        };
        const label = modMap[id] || id;
        ctx.fillStyle = fgStr;
        ctx.textAlign = isWide ? "left" : "left";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "700 50px system-ui, sans-serif" : (label.length > 4 ? "700 42px system-ui, sans-serif" : "700 52px system-ui, sans-serif");
        ctx.fillText(label, isWide ? 42 : 28, H / 2 - 12);
      }
    } else {
      // Default graphite theme
      if (id === "SPACE") {
        // Blank minimal spacebar
      } else if (id === "LEFT" || id === "UP" || id === "DOWN" || id === "RIGHT") {
        ctx.fillStyle = fgStr;
        ctx.font = isHalfH ? "600 60px system-ui, sans-serif" : "600 76px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const arr = { LEFT: "←", UP: "↑", DOWN: "↓", RIGHT: "→" }[id];
        ctx.fillText(arr, W / 2, H / 2);
      } else if (DUAL[id]) {
        ctx.fillStyle = fgStr;
        ctx.font = "500 52px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(DUAL[id][0], W / 2, 36);
        ctx.font = "700 68px monospace";
        ctx.fillText(DUAL[id][1], W / 2, 118);
      } else if (id.length === 1) {
        ctx.fillStyle = fgStr;
        ctx.font = "700 88px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(id, W / 2, H / 2 + 2);
      } else {
        const modMap = {
          ESC: "esc", TAB: "tab", CAPS: "caps", BKSP: "del",
          RET: "return", LSH: "shift", RSH: "shift", CTRL: "ctrl",
          WIN: "win", ALT: "alt", RWIN: "win", RALT: "alt", FN: "fn",
          PRINT: "prt", DEL: "del",
        };
        const label = modMap[id] || id.toLowerCase();
        ctx.fillStyle = fgStr;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = isWide ? "600 46px monospace" : (label.length > 4 ? "600 40px monospace" : "600 48px monospace");
        ctx.fillText(label, W / 2, H / 2 + 2);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function applyPaletteTo(inst, styleId) {
    if (!inst) return;
    const p = PALETTES[styleId] || PALETTES.default;
    const profileName = p.profile || "cherry";
    const profileRows = PROFILES[profileName] || PROFILES.cherry;

    // Scene background
    inst.scene.background = styleId === "mecha" ? getBlueprintTexture() : new THREE.Color(p.bg);

    // Case housing finish
    inst.caseMat.color.setHex(p.caseColor);
    inst.caseMat.roughness = p.caseRough;
    inst.caseMat.metalness = p.caseMetal;
    if (styleId === "mono") {
      inst.caseMat.map = getBrushedTexture();
    } else {
      inst.caseMat.map = null;
    }
    inst.caseMat.needsUpdate = true;

    inst.caseBottomMat.color.setHex(p.caseColor).multiplyScalar(0.84);
    inst.plateMat.color.setHex(p.plateColor);

    // Theme-specific hardware details
    if (inst.monoHardware) {
      inst.monoHardware.visible = styleId === "mono";
      if (styleId === "mono" && inst.oledMat) {
        if (inst.oledMat.map) inst.oledMat.map.dispose();
        inst.oledMat.map = makeOledTexture();
        inst.oledMat.needsUpdate = true;
      }
    }
    if (inst.rxBadge) {
      inst.rxBadge.visible = styleId === "mecha";
    }

    // Rebuild cached geometries only when profile family changes
    if (inst.currentProfile !== profileName) {
      inst.currentProfile = profileName;
      for (const k of inst.keys) {
        const [h, tilt, dish] = profileRows[k.row] || profileRows[2];
        const geoKey = `${profileName}:${k.row}:${k.w.toFixed(3)}:${k.d.toFixed(3)}`;
        let geo = inst.geoCache.get(geoKey);
        if (!geo) {
          geo = makeSculptedKeycapGeo(k.w, h, k.d, profileName, tilt, dish);
          inst.geoCache.set(geoKey, geo);
        }
        k.mesh.geometry = geo;
        k.restY = 0.06;
        k.mesh.position.y = k.restY - k.pos * k.maxTravel;
      }
    }

    // Update each keycap's color, PBT roughness & crisp Canvas2D legend texture
    const darkIds = new Set(p.darkText || []);
    const darkBgColors = new Set([
      0x1c519a, 0x24738e, 0xd63024, 0xe05222, 0xdc4a1d, 0xcf2924, 0xd92727,
      0xb5262e, 0xb0232b, 0x1a1d22, 0x1c1f24, 0x1f2228, 0x22252b, 0x245cc2, 0x1f5ec7, 0x222638,
    ]);

    for (const k of inst.keys) {
      const roleArr = k.role === "fn" ? p.fn : k.role === "mod" ? p.mod : k.role === "accent" ? p.accent : p.base;
      const bg = p.keys[k.id] != null ? p.keys[k.id] : roleArr[0];
      let fg = roleArr[1];
      if (styleId === "retro") {
        fg = 0xf7fafe;
      } else if (darkIds.has(k.id)) {
        fg = styleId === "matcha" ? 0x2b230a : 0x1a2234;
      } else if (p.keys[k.id] != null) {
        fg = darkBgColors.has(bg) ? 0xf8fafc : (styleId === "card" ? 0x241d18 : 0x1a2234);
      }

      k.sideMat.color.setHex(bg);
      k.sideMat.roughness = p.capRough;
      k.sideMat.metalness = 0.01;
      // Top finger dish reads slightly drier/more matte than beveled skirt walls
      k.topMat.roughness = Math.min(0.92, p.capRough + 0.03);
      k.topMat.metalness = 0.01;
      if (k.topMat.map) k.topMat.map.dispose();
      k.topMat.map = makeLegendTexture(k.id, k.wu, bg, fg, styleId);
      k.topMat.needsUpdate = true;
    }

    if (inst.requestRender) inst.requestRender();
  }

  function buildScene(container, initialStyle, opts) {
    if (typeof THREE === "undefined") {
      container.textContent = "3D engine unavailable.";
      return null;
    }
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    } catch {
      container.textContent = "WebGL is not supported on this device.";
      return null;
    }
    const w0 = container.clientWidth || 640;
    const h0 = container.clientHeight || 360;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(opts.live ? 26 : 33, w0 / h0, 0.1, 100);
    camera.position.set(0, opts.live ? 16.5 : 11.5, opts.live ? 7.2 : 14.5);

    // Balanced studio lighting so concave dishes & bevel skirts read sharply without blowing out whites
    const hemi = new THREE.HemisphereLight(0xfdfbf7, 0x454a54, 0.42);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ec, 0.78);
    keyLight.position.set(7.5, 16, 11);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 40;
    keyLight.shadow.camera.left = -10;
    keyLight.shadow.camera.right = 10;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rim = new THREE.DirectionalLight(0xd2e4ff, 0.28);
    rim.position.set(-10, 9, -9);
    scene.add(rim);

    const board = new THREE.Group();
    scene.add(board);

    const totalW = 15.0;
    const totalD = 6.0;
    const wallPad = 0.58;

    // Recessed 4-wall beveled chassis frame around the dark switch-plate well
    const frameGeo = makeCaseFrameGeo(totalW, totalD, wallPad, 0.72, 0.24);
    const caseMat = new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.50, metalness: 0.25 });
    const frameMesh = new THREE.Mesh(frameGeo, caseMat);
    frameMesh.position.y = 0.42;
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    board.add(frameMesh);

    // Solid bottom floor beneath the recessed frame
    const caseBottomMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.62, metalness: 0.15 });
    const bottomMesh = new THREE.Mesh(
      new THREE.BoxGeometry(totalW + wallPad * 2 - 0.12, 0.24, totalD + wallPad * 2 - 0.12),
      caseBottomMat
    );
    bottomMesh.position.y = -0.26;
    bottomMesh.receiveShadow = true;
    board.add(bottomMesh);

    // Dark recessed inner switch-plate floor directly under the keycaps
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x12110f, roughness: 0.88, metalness: 0.22 });
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(totalW + 0.22, totalD + 0.22), plateMat);
    plateMesh.rotation.x = -Math.PI / 2;
    plateMesh.position.y = 0.04;
    plateMesh.receiveShadow = true;
    board.add(plateMesh);

    // Mono theme top-right hardware rail: glowing amber-to-white OLED strip + dual dark knurled knobs
    const monoHardware = new THREE.Group();
    monoHardware.visible = false;
    const oledMat = new THREE.MeshStandardMaterial({
      map: makeOledTexture(),
      emissive: 0xfff0d0,
      emissiveIntensity: 0.24,
      roughness: 0.20,
      metalness: 0.05,
    });
    const oledStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.34), oledMat);
    oledStrip.position.set(totalW / 2 - 2.65, 0.46, -totalD / 2 - 0.34);
    monoHardware.add(oledStrip);
    const knobMat = new THREE.MeshStandardMaterial({ color: 0x262624, roughness: 0.42, metalness: 0.68 });
    for (const kx of [totalW / 2 - 0.62, totalW / 2 - 0.06]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.26, 20), knobMat);
      knob.position.set(kx, 0.52, -totalD / 2 - 0.34);
      knob.castShadow = true;
      monoHardware.add(knob);
    }
    board.add(monoHardware);

    // Mecha RX-93 top-left bezel badge
    const rxBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.28),
      new THREE.MeshBasicMaterial({ map: getRxBadgeTexture(), transparent: true, depthWrite: false })
    );
    rxBadge.rotation.x = -Math.PI / 2;
    rxBadge.position.set(-totalW / 2 + 0.58, 0.51, -totalD / 2 - 0.34);
    rxBadge.visible = false;
    board.add(rxBadge);

    const bump = getPbtBumpTexture();
    const aoTex = getAoShadowTexture();
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    const keys = [];
    const meshes = [];
    const geoCache = new Map();
    const gap = 0.085;
    const startZ = -totalD / 2 + 0.5;

    const addKeyMesh = (id, code, wu, role, row, w, d, cx, cz) => {
      const sideMat = new THREE.MeshStandardMaterial({
        color: 0x35322e,
        roughness: 0.72,
        metalness: 0.01,
        bumpMap: bump,
        bumpScale: 0.013,
      });
      const topMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.76,
        metalness: 0.01,
        bumpMap: bump,
        bumpScale: 0.009,
      });
      // Placeholder geometry; applyPaletteTo fills exact profile geometry right after
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), [sideMat, topMat]);
      mesh.position.set(cx, 0.06, cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      board.add(mesh);

      // Soft contact shadow directly under each key on the recessed plate
      const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.14, d + 0.14), aoMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.set(cx, 0.046, cz + 0.02);
      board.add(shadowPlane);

      const isStab = wu >= 1.75 || id === "SPACE" || id === "RET" || id === "BKSP" || id === "LSH" || id === "RSH";
      const isHalfH = id === "UP" || id === "DOWN";
      const maxTravel = isHalfH ? 0.11 : (isStab ? 0.17 : 0.18);
      const rec = {
        id, code, wu, role, row, w, d, mesh, sideMat, topMat,
        restY: 0.06, pos: 0, vel: 0, target: 0,
        isStab, maxTravel, tiltX: 0, tiltZ: 0,
      };
      mesh.userData.keyRec = rec;
      keys.push(rec);
      meshes.push(mesh);
    };

    for (let r = 0; r < LAYOUT.length; r++) {
      const row = LAYOUT[r];
      const rowSum = row.reduce((acc, it) => acc + it[1], 0);
      const scale = totalW / rowSum;
      let cursorX = -totalW / 2;
      const z = startZ + r * 1.0;
      for (const item of row) {
        const [id, wu, role, code, stack] = item;
        const slotW = wu * scale;
        const w = slotW - gap;
        const cx = cursorX + slotW / 2;
        if (stack) {
          // Stacked UP + DOWN arrow keys sharing the 1u column
          const halfD = 0.43;
          addKeyMesh(stack[0][0], stack[0][1], wu, role, r, w, halfD, cx, z - 0.245);
          addKeyMesh(stack[1][0], stack[1][1], wu, role, r, w, halfD, cx, z + 0.245);
        } else {
          addKeyMesh(id, code, wu, role, r, w, 0.91, cx, z);
        }
        cursorX += slotW;
      }
    }

    const fitCamera = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      if (opts.live) {
        const fovRad = (camera.fov * Math.PI) / 180;
        const distW = ((totalW + 1.8) / 2) / (Math.tan(fovRad / 2) * camera.aspect);
        const distH = ((totalD + 2.3) / 2) / Math.tan(fovRad / 2);
        const dist = Math.max(distW, distH) * 1.02;
        camera.position.set(0, dist * 0.90, dist * 0.42);
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const inst = {
      renderer, scene, camera, board,
      caseMat, caseBottomMat, plateMat,
      monoHardware, oledMat, rxBadge,
      keys, meshes, geoCache,
      currentProfile: null,
      onKey: opts.onKey || null,
      raf: 0, running: false, active: false,
    };

    let rotX = opts.live ? 0.06 : 0.32;
    let rotY = opts.live ? 0 : -0.14;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();

    const pickHit = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? { rec: hit.object.userData.keyRec, point: hit.point } : null;
    };

    const setKeyTilt = (rec, point) => {
      if (!rec || rec.isStab || !point) {
        if (rec) { rec.tiltX = 0; rec.tiltZ = 0; }
        return;
      }
      const local = rec.mesh.worldToLocal(point.clone());
      const nx = Math.max(-1, Math.min(1, local.x / (rec.w * 0.5 || 1)));
      const nz = Math.max(-1, Math.min(1, local.z / (rec.d * 0.5 || 1)));
      // Subtle physical micro-tilt (~2.5 deg max) toward the off-center press point
      rec.tiltX = nz * 0.045;
      rec.tiltZ = -nx * 0.045;
    };

    let lastTime = 0;
    let activeLiveKey = null;

    const renderFrame = (now) => {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.032) : (1 / 60);
      lastTime = now || 0;
      let dirty = false;
      if (Math.abs(rotX - board.rotation.x) > 0.001 || Math.abs(rotY - board.rotation.y) > 0.001) {
        board.rotation.x += (rotX - board.rotation.x) * 0.16;
        board.rotation.y += (rotY - board.rotation.y) * 0.16;
        dirty = true;
      }
      for (const k of keys) {
        const settled = Math.abs(k.pos - k.target) < 0.001 && Math.abs(k.vel) < 0.005;
        if (!settled) {
          // Stiff, crisp bottom-out; slightly underdamped spring rebound (zeta ~0.78) on release
          const pressing = k.target > k.pos;
          const omega = pressing ? 46 : 28;
          const zeta = pressing ? 0.95 : 0.78;
          const acc = omega * omega * (k.target - k.pos) - 2 * zeta * omega * k.vel;
          k.vel += acc * dt;
          k.pos += k.vel * dt;
          // Clamp travel so keys never clip through switch plate or overshoot excessively
          if (k.pos > 1.0) {
            k.pos = 1.0;
            if (k.vel > 0) k.vel = 0;
          } else if (k.pos < -0.08) {
            k.pos = -0.08;
            if (k.vel < 0) k.vel = 0;
          }
          if (Math.abs(k.pos - k.target) < 0.001 && Math.abs(k.vel) < 0.005) {
            k.pos = k.target;
            k.vel = 0;
            if (k.target === 0) {
              k.tiltX = 0;
              k.tiltZ = 0;
            }
          } else {
            dirty = true;
          }
          k.mesh.position.y = k.restY - k.pos * k.maxTravel;
          k.mesh.rotation.x = k.tiltX * k.pos;
          k.mesh.rotation.z = k.tiltZ * k.pos;
        } else if (k.pos !== k.target || k.vel !== 0) {
          k.pos = k.target;
          k.vel = 0;
          if (k.target === 0) {
            k.tiltX = 0;
            k.tiltZ = 0;
          }
          k.mesh.position.y = k.restY - k.pos * k.maxTravel;
          k.mesh.rotation.x = k.tiltX * k.pos;
          k.mesh.rotation.z = k.tiltZ * k.pos;
        }
      }
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      if (dirty && inst.active) {
        inst.raf = requestAnimationFrame(renderFrame);
      } else {
        inst.running = false;
        inst.raf = 0;
        lastTime = 0;
      }
    };

    inst.requestRender = () => {
      if (!inst.active) return;
      if (!inst.running) {
        inst.running = true;
        lastTime = 0;
        inst.raf = requestAnimationFrame(renderFrame);
      }
    };

    const el = renderer.domElement;
    el.style.touchAction = "none";

    if (opts.live) {
      const releaseLiveKey = () => {
        if (!activeLiveKey) return;
        activeLiveKey.target = 0;
        activeLiveKey = null;
        inst.requestRender();
      };
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const hit = pickHit(e.clientX, e.clientY);
        if (!hit) return;
        if (activeLiveKey && activeLiveKey !== hit.rec) {
          activeLiveKey.target = 0;
        }
        activeLiveKey = hit.rec;
        setKeyTilt(hit.rec, hit.point);
        hit.rec.target = 1;
        inst.requestRender();
        if (inst.onKey) inst.onKey(hit.rec.code);
      });
      window.addEventListener("pointerup", releaseLiveKey);
      window.addEventListener("pointercancel", releaseLiveKey);
      window.addEventListener("blur", releaseLiveKey);
    } else {
      el.addEventListener("pointerdown", (e) => {
        dragging = true;
        moved = false;
        lastX = e.clientX;
        lastY = e.clientY;
      });
      window.addEventListener("pointermove", (e) => {
        if (!dragging || !inst.active) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(dx, dy) > 2) moved = true;
        rotY += dx * 0.008;
        rotX = Math.max(-0.25, Math.min(1.15, rotX + dy * 0.008));
        lastX = e.clientX;
        lastY = e.clientY;
        inst.requestRender();
      });
      window.addEventListener("pointerup", (e) => {
        if (dragging && !moved && inst.active) {
          const hit = pickHit(e.clientX, e.clientY);
          if (hit) {
            setKeyTilt(hit.rec, hit.point);
            hit.rec.pos = Math.min(1, Math.max(hit.rec.pos, 0.02));
            hit.rec.vel = 9.5;
            hit.rec.target = 0;
            inst.requestRender();
          }
        }
        dragging = false;
      });
      window.addEventListener("pointercancel", () => {
        dragging = false;
      });
    }

    inst.onResize = () => {
      if (!inst.active) return;
      fitCamera();
      inst.requestRender();
    };
    window.addEventListener("resize", inst.onResize);
    fitCamera();
    applyPaletteTo(inst, initialStyle || "default");
    return inst;
  }

  window.TabKeys3D = {
    open(container, styleId) {
      if (!container) return;
      if (!state) {
        state = buildScene(container, styleId, { live: false });
        if (!state) return;
      } else {
        if (state.renderer.domElement.parentNode !== container) {
          container.replaceChildren(state.renderer.domElement);
        }
        applyPaletteTo(state, styleId || "default");
      }
      state.active = true;
      state.onResize();
    },
    setStyle(styleId) {
      if (state) applyPaletteTo(state, styleId || "default");
      if (liveState) applyPaletteTo(liveState, styleId || "default");
    },
    close() {
      if (state) {
        state.active = false;
        state.running = false;
        if (state.raf) cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
    },
    mountLive(container, styleId, onKey) {
      if (!container) return false;
      if (!liveState) {
        liveState = buildScene(container, styleId, { live: true, onKey });
        if (!liveState) return false;
      } else {
        liveState.onKey = onKey || null;
        if (liveState.renderer.domElement.parentNode !== container) {
          container.replaceChildren(liveState.renderer.domElement);
        }
        applyPaletteTo(liveState, styleId || "default");
      }
      liveState.active = true;
      liveState.onResize();
      return true;
    },
    unmountLive() {
      if (liveState) {
        liveState.active = false;
        liveState.running = false;
        if (liveState.raf) cancelAnimationFrame(liveState.raf);
        liveState.raf = 0;
      }
    },
  };
})();
