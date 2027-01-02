/* TabKeys 3D Keycaps & Showcase — lazy-loaded Three.js (zero cost when off/closed) */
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
        RALT: 0xeb9b28, RWIN: 0xeb9b28,
        W: 0xd93025, Y: 0xd93025, U: 0xd93025, I: 0xd93025, A: 0xd93025, S: 0xd93025, D: 0xd93025, J: 0xd93025,
        E: 0xeb9b28, R: 0xeb9b28, T: 0xeb9b28, F: 0xeb9b28, G: 0xeb9b28, H: 0xeb9b28, V: 0xeb9b28, B: 0xeb9b28, N: 0xeb9b28,
        O: 0x26748f, P: 0x26748f, K: 0x26748f, L: 0x26748f, M: 0x26748f, SPACE: 0x26748f,
        LEFT: 0xd93025, UP: 0xd93025, DOWN: 0xd93025, RIGHT: 0xd93025,
      },
      darkText: ["ESC", "BKSP", "\\", "RET", "RSH", "RALT", "RWIN", "E", "R", "T", "F", "G", "H", "V", "B", "N"],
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

  // [id, widthUnits, role, realCode]
  const LAYOUT = [
    [["ESC", 1.2, "fn", "Escape"], ["F1", 1, "fn", "F1"], ["F2", 1, "fn", "F2"], ["F3", 1, "fn", "F3"], ["F4", 1, "fn", "F4"], ["F5", 1, "fn", "F5"], ["F6", 1, "fn", "F6"], ["F7", 1, "fn", "F7"], ["F8", 1, "fn", "F8"], ["F9", 1, "fn", "F9"], ["F10", 1, "fn", "F10"], ["F11", 1, "fn", "F11"], ["F12", 1, "fn", "F12"], ["PRINT", 0.9, "fn", "PrintScreen"], ["DEL", 0.9, "fn", "Delete"]],
    [["`", 1, "base", "Backquote"], ["1", 1, "base", "1"], ["2", 1, "base", "2"], ["3", 1, "base", "3"], ["4", 1, "base", "4"], ["5", 1, "base", "5"], ["6", 1, "base", "6"], ["7", 1, "base", "7"], ["8", 1, "base", "8"], ["9", 1, "base", "9"], ["0", 1, "base", "0"], ["-", 1, "base", "Minus"], ["=", 1, "base", "Equal"], ["BKSP", 2, "mod", "Backspace"]],
    [["TAB", 1.5, "mod", "Tab"], ["Q", 1, "base", "Q"], ["W", 1, "base", "W"], ["E", 1, "base", "E"], ["R", 1, "base", "R"], ["T", 1, "base", "T"], ["Y", 1, "base", "Y"], ["U", 1, "base", "U"], ["I", 1, "base", "I"], ["O", 1, "base", "O"], ["P", 1, "base", "P"], ["[", 1, "base", "BracketLeft"], ["]", 1, "base", "BracketRight"], ["\\", 1.5, "base", "Backslash"]],
    [["CAPS", 1.75, "mod", "CapsLock"], ["A", 1, "base", "A"], ["S", 1, "base", "S"], ["D", 1, "base", "D"], ["F", 1, "base", "F"], ["G", 1, "base", "G"], ["H", 1, "base", "H"], ["J", 1, "base", "J"], ["K", 1, "base", "K"], ["L", 1, "base", "L"], [";", 1, "base", "Semicolon"], ["'", 1, "base", "Quote"], ["RET", 2.25, "accent", "Enter"]],
    [["LSH", 2.25, "mod", "ShiftLeft"], ["Z", 1, "base", "Z"], ["X", 1, "base", "X"], ["C", 1, "base", "C"], ["V", 1, "base", "V"], ["B", 1, "base", "B"], ["N", 1, "base", "N"], ["M", 1, "base", "M"], [",", 1, "base", "Comma"], [".", 1, "base", "Period"], ["/", 1, "base", "Slash"], ["RSH", 2.75, "mod", "ShiftRight"]],
    [["FN", 1, "mod", "FnToggle"], ["CTRL", 1, "mod", "ControlLeft"], ["ALT", 1, "mod", "AltLeft"], ["WIN", 1.25, "mod", "MetaLeft"], ["SPACE", 5.5, "base", "Space"], ["RWIN", 1.25, "mod", "MetaRight"], ["RALT", 1, "mod", "AltRight"], ["LEFT", 1, "mod", "ArrowLeft"], ["UP", 1, "mod", "ArrowDown"], ["RIGHT", 1, "mod", "ArrowRight"]],
  ];

  const LABELS = {
    ESC: "esc", BKSP: "del", TAB: "tab", CAPS: "caps", RET: "return",
    LSH: "shift", RSH: "shift", FN: "fn", CTRL: "ctrl", ALT: "alt",
    WIN: "win", RWIN: "win", RALT: "alt", SPACE: "", PRINT: "prt",
    DEL: "del", LEFT: "←", UP: "↓", RIGHT: "→",
  };

  let state = null;
  let liveState = null;

  // Sculpted trapezoidal PBT keycap geometry (top face tapered inward)
  function makeKeycapGeo(w, h, d, taper) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes.position;
    const t = taper || 0.14;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setX(i, pos.getX(i) * (1 - t * (Math.min(1.4, 1 / w))));
        pos.setZ(i, pos.getZ(i) * (1 - t));
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function makeLegendTexture(text, bgHex, fgHex, styleId, id) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const bgStr = "#" + bgHex.toString(16).padStart(6, "0");
    if (styleId === "card" && id === "SPACE") {
      for (let r = 0; r < 2; r++) {
        for (let col = 0; col < 8; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? "#1d2026" : "#f4e8c9";
          ctx.fillRect(col * 16, r * 64, 16, 64);
        }
      }
      return new THREE.CanvasTexture(c);
    }
    if (styleId === "card" && id === "LSH") {
      for (let r = 0; r < 4; r++) {
        for (let col = 0; col < 4; col++) {
          ctx.fillStyle = (r + col) % 2 === 0 ? "#1f2228" : "#c2333b";
          ctx.fillRect(col * 32, r * 32, 32, 32);
        }
      }
    } else {
      ctx.fillStyle = bgStr;
      ctx.fillRect(0, 0, 128, 128);
      const g = ctx.createRadialGradient(64, 52, 8, 64, 64, 68);
      g.addColorStop(0, "rgba(255,255,255,0.18)");
      g.addColorStop(1, "rgba(0,0,0,0.14)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    if (text) {
      ctx.fillStyle = "#" + fgHex.toString(16).padStart(6, "0");
      ctx.font = styleId === "card"
        ? (text.length > 2 ? "700 28px Georgia, serif" : "700 44px Georgia, serif")
        : (text.length > 2 ? "700 28px monospace" : "700 46px monospace");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 64, 66);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function applyPaletteTo(inst, styleId) {
    if (!inst) return;
    const p = PALETTES[styleId] || PALETTES.default;
    inst.scene.background = new THREE.Color(p.bg);
    inst.caseMesh.material.color.setHex(p.caseColor);
    for (const k of inst.keys) {
      const role = k.role === "fn" ? p.fn : k.role === "mod" ? p.mod : k.role === "accent" ? p.accent : p.base;
      const color = p.keys[k.id] != null ? p.keys[k.id] : role[0];
      const forceDark = p.darkText && p.darkText.includes(k.id);
      const isDarkBg = color === 0x1b529c || color === 0x26748f || color === 0xd93025 || color === 0xe45727 || color === 0xdc3228 || color === 0xdc2e2a || color === 0xb82b34 || color === 0x1f2228 || color === 0x265cc2 || color === 0x2762c9;
      const fg = forceDark ? 0x1e1810 : (p.keys[k.id] != null ? (isDarkBg ? 0xf8fafc : role[1]) : role[1]);
      k.sideMat.color.setHex(color);
      if (k.topMat.map) k.topMat.map.dispose();
      k.topMat.map = makeLegendTexture(k.label, color, fg, styleId, k.id);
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
    container.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(opts.live ? 26 : 34, w0 / h0, 0.1, 100);
    camera.position.set(0, opts.live ? 16.5 : 12, opts.live ? 7.2 : 16);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const keyLight = new THREE.DirectionalLight(0xfff8ef, 0.92);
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
      for (const [id, wu, role, code] of row) {
        const w = wu * scale - gap;
        const h = r === 0 ? 0.54 : 0.5;
        const d = 0.92;
        const geo = makeKeycapGeo(w, h, d, 0.14);
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x35322e, roughness: 0.46, metalness: 0.05 });
        const topMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.04 });
        const mesh = new THREE.Mesh(geo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        mesh.position.set(cursorX + (wu * scale) / 2, 0.32, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        board.add(mesh);
        const label = LABELS[id] !== undefined ? LABELS[id] : id;
        const rec = { id, code, label, role, mesh, sideMat, topMat, restY: 0.32, press: 0 };
        mesh.userData.keyRec = rec;
        keys.push(rec);
        meshes.push(mesh);
        cursorX += wu * scale;
      }
    }

    const fitCamera = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      if (opts.live) {
        const fovRad = (camera.fov * Math.PI) / 180;
        const distW = ((totalW + 1.2) / 2) / (Math.tan(fovRad / 2) * camera.aspect);
        const distH = ((totalD + 1.8) / 2) / Math.tan(fovRad / 2);
        const dist = Math.max(distW, distH) * 1.02;
        camera.position.set(0, dist * 0.92, dist * 0.38);
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const inst = { renderer, scene, camera, board, caseMesh, keys, meshes, raf: 0, running: false, active: false };
    let rotX = opts.live ? 0.08 : 0.36;
    let rotY = opts.live ? 0 : -0.18;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();

    const pickKey = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(meshes, false)[0];
      return hit ? hit.object.userData.keyRec : null;
    };

    const renderFrame = () => {
      let dirty = false;
      if (Math.abs(rotX - board.rotation.x) > 0.001 || Math.abs(rotY - board.rotation.y) > 0.001) {
        board.rotation.x += (rotX - board.rotation.x) * 0.16;
        board.rotation.y += (rotY - board.rotation.y) * 0.16;
        dirty = true;
      }
      for (const k of keys) {
        if (k.press > 0.01) {
          k.press *= 0.8;
          k.mesh.position.y = k.restY - k.press * 0.22;
          dirty = true;
        } else if (k.press !== 0) {
          k.press = 0;
          k.mesh.position.y = k.restY;
          dirty = true;
        }
      }
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      if (dirty && inst.active) {
        inst.raf = requestAnimationFrame(renderFrame);
      } else {
        inst.running = false;
        inst.raf = 0;
      }
    };

    inst.requestRender = () => {
      if (!inst.active) return;
      if (!inst.running) {
        inst.running = true;
        inst.raf = requestAnimationFrame(renderFrame);
      }
    };

    const el = renderer.domElement;
    el.style.touchAction = "none";

    if (opts.live) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const rec = pickKey(e.clientX, e.clientY);
        if (!rec) return;
        rec.press = 1;
        inst.requestRender();
        if (opts.onKey) opts.onKey(rec.code);
      });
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
          const rec = pickKey(e.clientX, e.clientY);
          if (rec) {
            rec.press = 1;
            inst.requestRender();
          }
        }
        dragging = false;
      });
    }

    inst.onResize = () => {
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
      if (!state) {
        state = buildScene(container, styleId, { live: false });
        if (!state) return;
      } else {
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
      if (!liveState) {
        liveState = buildScene(container, styleId, { live: true, onKey });
        if (!liveState) return false;
      } else {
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
