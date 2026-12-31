/* TabKeys 3D Showcase — lazy-loaded Three.js viewer (zero overhead when closed) */
(() => {
  "use strict";

  const PALETTES = {
    default: {
      name: "Default",
      bg: 0x161513,
      caseColor: 0x24221f,
      base: [0x35322e, 0xf2ede4],
      mod: [0x2a2824, 0xd4cdc2],
      fn: [0x262421, 0xc8c1b6],
      accent: [0xe05a2b, 0xfff8f5],
      keys: {},
    },
    retro: {
      name: "Retro",
      bg: 0x8bbad9,
      caseColor: 0xe6e4dc,
      base: [0x1b529c, 0xf6f9fd],
      mod: [0x1b529c, 0xf6f9fd],
      fn: [0x26748f, 0xf6f9fd],
      accent: [0xeb9b28, 0x1d1408],
      keys: {
        F5: 0x1b529c, F6: 0x1b529c, F7: 0x1b529c, F8: 0x1b529c,
        F9: 0xd93025, F10: 0xd93025, F11: 0xd93025, F12: 0xd93025,
        DEL: 0xd93025, ESC: 0xeb9b28,
        "`": 0x26748f, "1": 0x26748f, "2": 0x26748f, "3": 0x26748f, "4": 0x26748f, "5": 0x26748f,
        "6": 0x26748f, "7": 0x26748f, "8": 0x26748f, "9": 0x26748f, "0": 0x26748f, "-": 0x26748f, "=": 0x26748f,
        BKSP: 0xeb9b28, "\\": 0xeb9b28, RET: 0xeb9b28, RSH: 0xeb9b28,
        RALT: 0xeb9b28, RWIN: 0xeb9b28, FN: 0xeb9b28,
        W: 0xd93025, Y: 0xd93025, U: 0xd93025, I: 0xd93025, A: 0xd93025, S: 0xd93025, D: 0xd93025, J: 0xd93025,
        E: 0xeb9b28, R: 0xeb9b28, T: 0xeb9b28, F: 0xeb9b28, G: 0xeb9b28, H: 0xeb9b28, V: 0xeb9b28, B: 0xeb9b28, N: 0xeb9b28,
        O: 0x26748f, P: 0x26748f, K: 0x26748f, L: 0x26748f, M: 0x26748f, SPACE: 0x26748f,
        LEFT: 0xd93025, UP: 0xd93025, DOWN: 0xd93025, RIGHT: 0xd93025,
      },
      darkText: ["ESC", "BKSP", "\\", "RET", "RSH", "RALT", "RWIN", "FN", "E", "R", "T", "F", "G", "H", "V", "B", "N"],
    },
    mono: {
      name: "Mono",
      bg: 0x262624,
      caseColor: 0xb0b1ad,
      base: [0xf1f1ee, 0x2b2b28],
      mod: [0xe3e3df, 0x2b2b28],
      fn: [0xe3e3df, 0x2b2b28],
      accent: [0xe45727, 0xfff8f5],
      keys: {
        ESC: 0xe45727, LEFT: 0xe45727, UP: 0xe45727, DOWN: 0xe45727, RIGHT: 0xe45727,
      },
    },
    mecha: {
      name: "Mecha",
      bg: 0x9bb3cc,
      caseColor: 0xf1f3f8,
      base: [0xffffff, 0x1f2b48],
      mod: [0x265cc2, 0xf4f8ff],
      fn: [0xffffff, 0x1f2b48],
      accent: [0xdc3228, 0xfff6f5],
      keys: {
        ESC: 0xdc3228, PRINT: 0xdc3228, WIN: 0xdc3228, RWIN: 0xdc3228,
        LEFT: 0xdc3228, UP: 0xdc3228, DOWN: 0xdc3228, RIGHT: 0xdc3228,
        F5: 0xffcf33, F6: 0xffcf33, F7: 0xffcf33, F8: 0xffcf33,
        CAPS: 0xffcf33, SPACE: 0xffcf33,
      },
      darkText: ["F5", "F6", "F7", "F8", "CAPS", "SPACE"],
    },
    cyber: {
      name: "Cyber",
      bg: 0x22252c,
      caseColor: 0xc8ccd4,
      base: [0x2762c9, 0xf4f8ff],
      mod: [0xf7f8fb, 0x1c273d],
      fn: [0x2762c9, 0xf4f8ff],
      accent: [0xdc2e2a, 0xfff6f6],
      keys: {
        "1": 0xffcf33, "2": 0xffcf33, "3": 0xffcf33, "4": 0xffcf33,
        F1: 0xffcf33, F2: 0xffcf33, F3: 0xffcf33, F4: 0xffcf33, CTRL: 0xffcf33, FN: 0xffcf33, "`": 0xffcf33,
        "5": 0xf7f8fb, "6": 0xf7f8fb, "7": 0xf7f8fb, "8": 0xf7f8fb,
        F5: 0xf7f8fb, F6: 0xf7f8fb, F7: 0xf7f8fb, F8: 0xf7f8fb,
        "9": 0xdc2e2a, "0": 0xdc2e2a, "-": 0xdc2e2a, "=": 0xdc2e2a,
        F9: 0xdc2e2a, F10: 0xdc2e2a, F11: 0xdc2e2a, F12: 0xdc2e2a, DEL: 0xdc2e2a,
        ESC: 0xdc2e2a, ALT: 0xdc2e2a, RALT: 0xdc2e2a, WIN: 0xdc2e2a, RWIN: 0xdc2e2a,
      },
      darkText: ["1", "2", "3", "4", "F1", "F2", "F3", "F4", "CTRL", "FN", "`", "5", "6", "7", "8", "F5", "F6", "F7", "F8", "TAB", "CAPS", "LSH", "RSH", "BKSP"],
    },
    matcha: {
      name: "Matcha",
      bg: 0x353b30,
      caseColor: 0xe6e0d4,
      base: [0xf9f6ee, 0x36412e],
      mod: [0x99b370, 0x1f2817],
      fn: [0x99b370, 0x1f2817],
      accent: [0xdfb94c, 0x2b2209],
      keys: { LSH: 0xdfb94c, RSH: 0xdfb94c },
    },
    card: {
      name: "Card",
      bg: 0x241e1a,
      caseColor: 0xe3dccd,
      base: [0xf4e8c9, 0x8e1b22],
      mod: [0x24272d, 0xf3e4c3],
      fn: [0x24272d, 0xf3e4c3],
      accent: [0xb82b34, 0xfdf6e9],
      keys: {
        "`": 0xb82b34, "1": 0xb82b34, "2": 0xb82b34, "3": 0xb82b34, "4": 0xb82b34, "5": 0xb82b34,
        "6": 0xb82b34, "7": 0xb82b34, "8": 0xb82b34, "9": 0xb82b34, "0": 0xb82b34, "-": 0xb82b34, "=": 0xb82b34,
        RSH: 0xb82b34, LSH: 0x1f2228, SPACE: 0x1f2228,
      },
    },
  };

  // Compact 6-row layout mirroring TabKeys' keyboard
  const LAYOUT = [
    [["ESC", 1.2, "fn"], ["F1", 1, "fn"], ["F2", 1, "fn"], ["F3", 1, "fn"], ["F4", 1, "fn"], ["F5", 1, "fn"], ["F6", 1, "fn"], ["F7", 1, "fn"], ["F8", 1, "fn"], ["F9", 1, "fn"], ["F10", 1, "fn"], ["F11", 1, "fn"], ["F12", 1, "fn"], ["PRINT", 0.9, "fn"], ["DEL", 0.9, "fn"]],
    [["`", 1], ["1", 1], ["2", 1], ["3", 1], ["4", 1], ["5", 1], ["6", 1], ["7", 1], ["8", 1], ["9", 1], ["0", 1], ["-", 1], ["=", 1], ["BKSP", 2, "mod"]],
    [["TAB", 1.5, "mod"], ["Q", 1], ["W", 1], ["E", 1], ["R", 1], ["T", 1], ["Y", 1], ["U", 1], ["I", 1], ["O", 1], ["P", 1], ["[", 1], ["]", 1], ["\\", 1.5]],
    [["CAPS", 1.75, "mod"], ["A", 1], ["S", 1], ["D", 1], ["F", 1], ["G", 1], ["H", 1], ["J", 1], ["K", 1], ["L", 1], [";", 1], ["'", 1], ["RET", 2.25, "accent"]],
    [["LSH", 2.25, "mod"], ["Z", 1], ["X", 1], ["C", 1], ["V", 1], ["B", 1], ["N", 1], ["M", 1], [",", 1], [".", 1], ["/", 1], ["RSH", 2.75, "mod"]],
    [["FN", 1, "mod"], ["CTRL", 1, "mod"], ["ALT", 1, "mod"], ["WIN", 1.25, "mod"], ["SPACE", 5.5, "base"], ["RWIN", 1.25, "mod"], ["RALT", 1, "mod"], ["LEFT", 1, "mod"], ["UP", 1, "mod"], ["RIGHT", 1, "mod"]],
  ];

  const LABELS = {
    ESC: "esc", BKSP: "del", TAB: "tab", CAPS: "caps", RET: "return",
    LSH: "shift", RSH: "shift", FN: "fn", CTRL: "ctrl", ALT: "alt",
    WIN: "win", RWIN: "win", RALT: "alt", SPACE: "", PRINT: "prt",
    DEL: "del", LEFT: "←", UP: "↑↓", RIGHT: "→",
  };

  let state = null;

  function makeLegendTexture(text, bgHex, fgHex, isChecker, isHarlequin) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const bgStr = "#" + bgHex.toString(16).padStart(6, "0");
    if (isChecker) {
      for (let r = 0; r < 2; r++) {
        for (let col = 0; col < 8; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? "#1d2026" : "#f4e8c9";
          ctx.fillRect(col * 16, r * 64, 16, 64);
        }
      }
      return new THREE.CanvasTexture(c);
    }
    if (isHarlequin) {
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? "#1f2228" : "#c2333b";
          ctx.fillRect(col * 32, r * 32, 32, 32);
        }
      }
    } else {
      ctx.fillStyle = bgStr;
      ctx.fillRect(0, 0, 128, 128);
      // subtle concave dish shading
      const g = ctx.createRadialGradient(64, 52, 8, 64, 64, 68);
      g.addColorStop(0, "rgba(255,255,255,0.16)");
      g.addColorStop(1, "rgba(0,0,0,0.12)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    if (text) {
      ctx.fillStyle = "#" + fgHex.toString(16).padStart(6, "0");
      ctx.font = text.length > 2 ? "700 28px monospace" : "700 44px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 64, 66);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function applyPalette(styleId) {
    if (!state) return;
    const p = PALETTES[styleId] || PALETTES.default;
    state.scene.background = new THREE.Color(p.bg);
    state.caseMesh.material.color.setHex(p.caseColor);
    for (const k of state.keys) {
      const role = k.role === "fn" ? p.fn : k.role === "mod" ? p.mod : k.role === "accent" ? p.accent : p.base;
      const color = p.keys[k.id] != null ? p.keys[k.id] : role[0];
      const forceDark = p.darkText && p.darkText.includes(k.id);
      const fg = forceDark ? 0x1e1810 : (p.keys[k.id] != null ? (color === 0x1b529c || color === 0x26748f || color === 0xd93025 || color === 0xe45727 || color === 0xdc3228 || color === 0xdc2e2a || color === 0xb82b34 || color === 0x1f2228 ? 0xf8fafc : role[1]) : role[1]);
      k.sideMat.color.setHex(color);
      const checker = styleId === "card" && k.id === "SPACE";
      const harleq = styleId === "card" && k.id === "LSH";
      if (k.topMat.map) k.topMat.map.dispose();
      k.topMat.map = makeLegendTexture(k.label, color, fg, checker, harleq);
      k.topMat.needsUpdate = true;
    }
  }

  function init(container, initialStyle) {
    if (typeof THREE === "undefined") {
      container.textContent = "3D engine unavailable.";
      return false;
    }
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    } catch {
      container.textContent = "WebGL is not supported on this device.";
      return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 360);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, (container.clientWidth || 640) / (container.clientHeight || 360), 0.1, 100);
    camera.position.set(0, 12, 16);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const keyLight = new THREE.DirectionalLight(0xfff8ef, 0.9);
    keyLight.position.set(8, 16, 10);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    scene.add(keyLight);
    const rim = new THREE.DirectionalLight(0xc8dcff, 0.35);
    rim.position.set(-10, 8, -8);
    scene.add(rim);

    const board = new THREE.Group();
    scene.add(board);

    const totalW = 15.0;
    const totalD = 6.0;
    const caseGeo = new THREE.BoxGeometry(totalW + 0.9, 0.85, totalD + 0.9);
    const caseMat = new THREE.MeshStandardMaterial({ color: 0x24221f, roughness: 0.48, metalness: 0.18 });
    const caseMesh = new THREE.Mesh(caseGeo, caseMat);
    caseMesh.position.y = -0.35;
    caseMesh.receiveShadow = true;
    caseMesh.castShadow = true;
    board.add(caseMesh);

    const keys = [];
    const meshes = [];
    const gap = 0.08;
    const startZ = -totalD / 2 + 0.5;
    for (let r = 0; r < LAYOUT.length; r++) {
      const row = LAYOUT[r];
      const rowSum = row.reduce((acc, it) => acc + it[1], 0);
      const scale = totalW / rowSum;
      let cursorX = -totalW / 2;
      const z = startZ + r * 1.0;
      for (const [id, wu, role = "base"] of row) {
        const w = wu * scale - gap;
        const h = r === 0 ? 0.52 : 0.48;
        const d = 0.92;
        const geo = new THREE.BoxGeometry(w, h, d);
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x35322e, roughness: 0.45, metalness: 0.05 });
        const topMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.04 });
        const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        mesh.position.set(cursorX + (wu * scale) / 2, 0.32, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        board.add(mesh);
        const label = LABELS[id] !== undefined ? LABELS[id] : id;
        const rec = { id, label, role, mesh, sideMat, topMat, restY: 0.32, press: 0 };
        mesh.userData.keyRec = rec;
        keys.push(rec);
        meshes.push(mesh);
        cursorX += wu * scale;
      }
    }

    let rotX = 0.36;
    let rotY = -0.18;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();

    const onDown = (e) => {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.hypot(dx, dy) > 2) moved = true;
      rotY += dx * 0.008;
      rotX = Math.max(-0.25, Math.min(1.15, rotX + dy * 0.008));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = (e) => {
      if (dragging && !moved) {
        const rect = renderer.domElement.getBoundingClientRect();
        ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        ray.setFromCamera(ptr, camera);
        const hit = ray.intersectObjects(meshes, false)[0];
        if (hit && hit.object.userData.keyRec) {
          hit.object.userData.keyRec.press = 1;
        }
      }
      dragging = false;
    };
    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const el = renderer.domElement;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("resize", onResize);

    state = { renderer, scene, camera, board, caseMesh, keys, raf: 0, running: false, onResize, onMove, onUp };
    applyPalette(initialStyle || "default");

    const tick = () => {
      if (!state || !state.running) return;
      board.rotation.x += (rotX - board.rotation.x) * 0.14;
      board.rotation.y += (rotY - board.rotation.y) * 0.14;
      for (const k of keys) {
        if (k.press > 0.01) {
          k.press *= 0.82;
          k.mesh.position.y = k.restY - k.press * 0.18;
        } else if (k.press !== 0) {
          k.press = 0;
          k.mesh.position.y = k.restY;
        }
      }
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      state.raf = requestAnimationFrame(tick);
    };
    state.tick = tick;
    return true;
  }

  window.TabKeys3D = {
    open(container, styleId) {
      if (!state) {
        if (!init(container, styleId)) return;
      } else {
        applyPalette(styleId || "default");
        state.onResize();
      }
      if (!state.running) {
        state.running = true;
        state.tick();
      }
    },
    setStyle(styleId) {
      if (state) applyPalette(styleId || "default");
    },
    close() {
      if (state) {
        state.running = false;
        if (state.raf) cancelAnimationFrame(state.raf);
        state.raf = 0;
      }
    },
  };
})();
