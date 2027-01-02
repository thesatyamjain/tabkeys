# Changelog

## [Unreleased]

## [0.7.43] - 2027-01-02

### Changed
- **Mechanical switch keycap physics (`static/style.css`, `static/showcase3d.js`, `static/app.js`):**
  - *CSS 2.5D (`static/style.css`):* Instant bottom-out down-stroke on `.is-down`/`:active`, GPU-only damped spring rebound (`95ms cubic-bezier(0.22, 1.32, 0.38, 1)` standard, `80ms` grounded wide stabilized keys, `2px` half-height arrows/Fn), disabled under `prefers-reduced-motion: reduce`.
  - *Three.js 3D (`static/showcase3d.js`):* Per-key damped spring-mass physics (`pos`/`vel`/`target`, stiff bottom-out `ω=46, ζ=0.95`, rebound `ω=28, ζ=0.78`, clamped `dt` & `[-0.08, 1.0]` travel), ~2.5° off-center micro-tilt on non-stabilized keys, stops rAF at rest (`0%` idle GPU).
  - *Tactile & audio (`static/app.js`):* Differentiated Web Audio down-strokes (`space` hollow thock, `mod` firm thud, `alpha` crisp click with ±4% pitch jitter) + quiet `playKeyRelease` top-out tick (~12ms decay), deferred via `queueMicrotask()` and gated by `state.sound`; added `lostpointercapture` cleanup on Vibe buttons.
- **Matte double-shot PBT keycap polish (`static/style.css`, `static/showcase3d.js`):** Flattened pillowy dish sheen, sharpened top-edge bevels and lower skirts, and deepened legend contrast across default + all 6 themes (`retro`, `mono`, `mecha`, `cyber`, `matcha`, `card`) in both CSS 2.5D and live Three.js 3D modes (PBR `roughness` `0.62–0.80`, `metalness` `0.01`, drier top dish than side skirts, tighter micro-grain bump scale `0.013`/`0.009`). Refined Mono recessed aluminum trough and Mecha blueprint hairline seam; verified across 14 headless `1280×720` screenshots with `0` console errors.
- **Higher-resolution PC app icons (`rust/src/server.rs`):** Upgraded `window_icon_png()` from `32×32` `WM_GETICON`-first to `64×64` using `PrivateExtractIconsW` from the process executable first (falling back to `ExtractIconExW`, `WM_GETICON`, and class icons) for crisp icons on high-DPI tablets/phones in both **Switch PC App** and the Touch Bar taskbar.

### Fixed
- **Unified remaining Android dialog/overlay colors (`android/app/src/main/java/com/tabkeys/app/MainActivity.kt`):** Switched the scan/update status overlay, inline update button, Bluetooth picker, and Direct Keyboard dialog (`themedDialog`, `themedInput`, `themedChoiceRow`) to the shared dark/light palette tokens — zero hardcoded dark-only surfaces left.
- **Fixed dark-on-dark Vibe/Send/Trackpad/Numpad/Deck panels under hardware themes (`static/style.css`):** When OS dark mode is active alongside a light-studio `data-kb-style` theme (`mono`/`retro`/`cyber`/`mecha`/`matcha`/`card`), `html[data-realism="photo"]` kept non-Keys panels and keys pitch-dark while `--ink` became dark charcoal. Harmonized `.panel:not(#view-keys)`, its `.key`/`.key-mod`/`.key-fn`, and `.trackpad-surface` with the active theme's surface tokens.
- **Accurate network mode on PIN screen (`rust/src/server.rs`, `static/app.js`):** `/api/health` now returns the real Windows adapter label (`mode`: `USB`, `Hotspot`, `Wi-Fi`, `LAN`, `Bluetooth`, or `Local`) matched from the socket's `local_addr()` against `detect_network_info()`, and `loadPairTarget()` prefers it over the IP-prefix guess.
- **Matched Android Connect page & PIN page colors (`android/app/src/main/java/com/tabkeys/app/MainActivity.kt`):** Replaced hardcoded dark-only hexes (`#181715`, `#22201D`, `#2C2925`, `#34312C`, etc.) on the native Connect screen, status/nav bars, logo, and PC discovery rows with dynamic theme getters matching `static/style.css`'s exact `:root` dark & light tokens so Connect and PIN pages match seamlessly in both themes.
- **Centered & padded OTA card buttons (`rust/src/ui.rs`):** Replaced the `len() * 7.2` width estimate (and un-zeroed `item_spacing.x`) in `render_ota_overlay()` with exact `layout_no_wrap` text width measurement, `item_spacing.x = 0.0`, and `button_padding = (16, 6)` so `Later` and `Install Update` sit dead-center with balanced spacing.

## [0.7.42] - 2027-01-02

### Fixed
- **Deep audit fixes across JS, Rust, CSS & 3D keycaps (`static/app.js`, `rust/src/input_win.rs`, `rust/src/server.rs`, `static/style.css`, `static/showcase3d.js`):**
  - *Frontend (`static/app.js`):* `finishGlide` sends `mod:shift:false` when clearing armed Shift; `setupTrackpad` calls `releaseArmedMods()` on hold-drag `mouse_up` and binds `lostpointercapture`; `uploadFiles` 401 calls `resetModVisuals()`; `fireMacro` and `vibeActionsEl` call `releaseArmedMods()`; `visibilitychange`/`pagehide`/`blur` release both `activeArmedMods()` and `lockedMods()`.
  - *Windows backend (`rust/src/input_win.rs`, `rust/src/server.rs`):* Added `Return`/`Ins`/`Del`/`PgUp`/`PgDn` aliases to `key_lookup()`; fixed `ShiftRight` extended-key flag (`true` → `false`); `set_modifier` and `set_mouse_button` send input before mutating `self.held`; `tap_key` dedups mods and unconditionally releases pressed chord mods on error; added `ReleaseOnDrop` guard in `handle_websocket` to call `release_all()` on disconnect/error/timeout; guarded null GDI handles in `window_icon_png`.
  - *UI & 3D (`static/style.css`, `static/showcase3d.js`):* `.tk-knob:active` uses `scale: 0.92;` so press feedback composes with inline rotation; replaced Mono `⌘` glyphs in 3D mode with `"win"`; added null-container guards, DOM re-attach, `liveState.onKey` refresh, inactive resize guard, and `pointercancel` safety in `showcase3d.js`.
- **Armed `Ctrl`/`Shift`/`Alt`/`Win` now work with mouse clicks (`static/app.js`):** Single-tapping a modifier immediately sends `mod:down` to Windows (instead of staying client-side only) and releases it cleanly via `releaseArmedMods()` after the next key press or mouse click — so `Ctrl+Click` and `Shift+Click` multi-select work reliably in File Explorer using either the PC mouse or TabKeys Trackpad.
- **More reliable Windows keyboard shortcuts (`rust/src/input_win.rs`):** Raised chord modifier settle delay in `tap_key()` from `8 ms` → `18 ms` so multi-key shortcuts (`Ctrl+Shift+P`, `Win+Shift+S`, `Alt+Tab`, `Win+D`, Electron/Terminal chords) register reliably on Windows 10/11; added `Esc`/`PrtSc` aliases to `key_lookup()`.
- **Mono rotary dials spacing & rotation (`static/style.css`):** Added missing `display: flex; gap: 10px;` on `.tk-knobs` so the two volume dials no longer touch each other, and preserved `--knob-angle` on `:active` instead of snapping back to `-14deg`.
- **Removed macOS `opt`/`cmd` sub-legends on Windows keycaps (`static/app.js`):** Removed `sub: "opt"` and `sub: "cmd"` from `AltLeft`/`AltRight`/`MetaLeft`/`MetaRight` so the bottom row shows clean **`alt`** and **`win`** labels across every theme.
- **Fn row height & overlap fix (`static/style.css`):** Overrode `.key { min-height: 36px; }` inside `#view-keys .kb-row.is-fn` with `min-height: 0; height: 100%;` so Fn keys never overflow or collide with the number row on phones, tablets, or compact landscape screens; ensured `#view-keys .kb-row.is-fn[hidden]` always collapses cleanly.

## [0.7.41] - 2027-01-02

### Fixed
- **Prevented keyboard jumping up/down while typing (`static/style.css`):** Reserved a fixed `40px` slot for `#glide-bar` on the **Keys** tab (`visibility: hidden` instead of collapsing height when empty, still `display: none` on other tabs) and locked `#keys-strip` to `height: 44px` so suggestions and live taskbar icons never shift `#view-keys` vertically.
- **Touch Bar shortcut icon visibility (`static/app.js`, `static/style.css`):** Enlarged Touch Bar SVG shortcut icons (`Undo`, `Copy`, `Cut`, `Paste`, etc.) from `15px` → `18px` inside `36px` buttons with bolder `stroke-width: 1.9` and explicit `color: var(--ink)` so they read crisply alongside text labels across light and dark themes.
- **Transparent backgrounds on real PC app icons (`rust/src/server.rs`):** Replaced `image/bmp` (`BITMAPV4HEADER`) with a zero-dependency pure-Rust 32-bit RGBA **`image/png`** encoder using two-pass black/white `DrawIconEx` alpha recovery — removes the black square boxes behind Antigravity, TabKeys, Chrome, Explorer, and every other app icon in both the Touch Bar taskbar and **Switch PC App** modal.

## [0.7.40] - 2027-01-02

### Added
- **Live PC taskbar inside Touch Bar (`static/index.html`, `static/app.js`, `static/style.css`):** Added a compact `#touchbar-taskbar` strip inside the Touch Bar showing up to 8 open Windows apps with real `HICON` icons (reusing `makeAppIconBadge` and `POST /api/focus`), active underline pill, DOM-diffed updates synced to the existing adaptive heartbeat (zero extra timers), and one-tap app switching.

### Fixed
- **Real Windows app icons in Switch PC App (`rust/src/server.rs`, `static/app.js`):** Switched `window_icon_bmp()` from top-down `BI_RGB` to standard bottom-up `BITMAPV4HEADER` (`BI_BITFIELDS`, explicit RGBA masks + `LCS_sRGB`) so alpha transparency decodes cleanly across Android WebView and all browsers; skipped blank all-zero icons and raised `SendMessageTimeoutW` to `150 ms`; fetched `/api/window-icon` via `fetch()` with `X-TabKeys-Token` + `Blob` object URL so icons load even when cookie subresource auth is absent.

### Changed
- **Studio-grade CSS 2.5D & Three.js 3D keycaps (`static/style.css`, `static/showcase3d.js`):** Rebuilt **Three.js 3D Keycaps** with beveled tapered rounded-rect `BufferGeometry`, genuine concave dishes, R1–R4 row profiles, recessed 4-wall chassis frames, PBR micro-grain bump maps, stacked `UP`+`DOWN` arrows, `sRGBEncoding` + `ACESFilmicToneMapping` (`0.90`), OLED+knobs (**Mono**), RX-93 badge + blueprint mat (**Mecha**), and high-res Canvas2D novelty artwork. Upgraded all 6 pure-CSS themes (**Retro**, **Mono**, **Mecha**, **Cyber**, **Matcha**, **Card**) with recessed switch-plate cavities, fixed cross-theme skirt color bleed, alternating ♥/♠/♦/♣ suit pips (**Card**), crisp number-row `.key-sub` contrast, bold checkerboard **Spacebar** + diagonal harlequin **`ShiftLeft`**, star/shield/wing/circuit/leaf SVG novelties, brushed aluminum + OLED + knobs (**Mono**), and blueprint mat (**Mecha**). Visually verified across all 7 styles in both CSS and 3D WebGL modes at 1280×720 (`0` console errors).

### Fixed
- **Keycap dish glare, legend insets & Card contrast (`static/style.css`):** Replaced bright radial hotspot blobs on custom keycap dishes with soft flat-matte linear shading across all 6 themes (**Retro**, **Mono**, **Mecha**, **Cyber**, **Matcha**, **Card**); pulled **Retro** and **Card** top-left alpha legends (`9px 0 0 11px`) and **Card** diamond pips (`right 9px bottom 11px`) cleanly inside the molded rim; fixed faint `.key-sub` punctuation legends on **Card** and `opt`/`cmd` on **Cyber**; hid frosted `::before` box on **Card** checkerboard **Spacebar** & harlequin **`ShiftLeft`**.

### Changed
- **Fast-typing hot-path optimizations (`static/app.js`, `static/style.css`):** Moved `.key-pop` to GPU-only `translate3d` (no `left`/`top` layout thrash per tap) and coalesced `renderTypingSuggestions()` bursts with `requestAnimationFrame` so keystroke frames dispatch first.

### Removed
- **Redundant 3D Showcase modal (`static/index.html`, `static/app.js`, `static/style.css`):** Removed the preview-only **3D Showcase** modal now that live typing **3D Keycaps** mode is available directly inside `#view-keys`.

### Added
- **Live Three.js 3D Keycaps mode (`static/showcase3d.js`, `static/index.html`, `static/app.js`, `static/style.css`):** Added **Options → Appearance → 3D Keycaps** toggle (default OFF, persisted in `localStorage`) that renders sculpted trapezoidal 3D PBT keycaps right inside `#view-keys` using the offline-bundled Three.js engine. Supports direct multi-touch raycast typing, real keycap travel + spring-back, key-click sound/haptic, live sync across all 7 styles, and demand-driven rendering (`0%` idle GPU/battery drain).

## [0.7.39] - 2026-12-31

### Fixed
- **Typing lag on Android WebView (`static/style.css`, `static/app.js`):** Replaced CPU-heavy `feTurbulence` SVG noise filters across 60+ custom keycaps with lightweight `6×6` micro-dot SVG grain; switched `.is-down::before` dimming from `filter: brightness(...)` to GPU-cheap `opacity`; cached `viewKeys`/`btn` rects inside `pointerdown` to eliminate forced layout thrash on every alpha tap; moved `buzz()` + `playKeyClick()` into `queueMicrotask()` so input frames dispatch immediately.

### Added
- **Tactile key-click sound & instant press actuation (`static/index.html`, `static/app.js`, `static/style.css`):** Added zero-dependency Web Audio synthesized switch click (`playKeyClick`, deeper thock for `Space`/`Enter`/`Backspace`) toggled via **Options → Typing → Key sound** (on by default), and made `.key.is-down` snap down instantly (`transition: none; translateY(3px) scale(0.985)`) with crisp spring-back on release.

## [0.7.38] - 2026-12-31

### Fixed
- **Modifier ghost-bounce lock guard (`static/app.js`):** Added a `45 ms` debounce guard in `handleModifierTap()` so rapid WebView touch bounces never accidentally double-tap/lock `Ctrl`, `Shift`, `Alt`, or `Win`.
- **Eliminated accidental letter repeats (`static/app.js`):** Disabled hold-to-repeat on letter/punctuation keys (matching Gboard/iPadOS touch keyboards) so lingering thumbs never produce `ffix`/`kkkeybord`/`aauto`/`rreal`. Only `Backspace`, `Delete`, `Space`, and Arrow keys repeat when held (`500 ms` delay / `65 ms` interval).

### Changed
- **Keyboard accessibility, Escape handling & themed scrollbars (`static/app.js`, `static/style.css`):** Added global `Escape` dismissal with focus restoration for **Switch PC App** and **3D Showcase** modals, `ArrowUp`/`ArrowDown`/`Home`/`End` keyboard navigation inside **Options**, extended `:focus-visible` outlines to textareas/links, and added subtle warm-graphite custom scrollbars (`scrollbar-width: thin`).
- **Grouped & scrollable Options menu (`static/index.html`, `static/style.css`):** Organized **Options** into **Typing**, **Appearance**, and **Tools** sections with muted labels, added `max-height: min(76vh, 460px)` scroll containment for short/landscape screens, soft tinted value chips (`Keycap style`, `Brightness`), and subtle chevrons on modal openers (**3D Showcase**, **Guide**).

## [0.7.37] - 2026-12-31

### Added
- **Real Windows app icons in Switch PC App (`rust/src/server.rs`, `static/app.js`, `static/style.css`):** Added auth-protected `GET /api/window-icon?hwnd=<id>` extracting real `32×32` `HICON` bitmaps via `WM_GETICON` / `GetClassLongPtrW` / `ExtractIconExW` + `DrawIconEx` as lightweight `4.1 KB` uncompressed `image/bmp` responses (zero new dependencies, cached 120s), with automatic fallback to the tinted SVG/initial badge if an icon is unavailable.
- **App icons in Switch PC App modal (`static/app.js`, `static/style.css`):** Added tinted `28×28` inline-SVG app icon badges (`makeAppIconBadge`) for browsers, IDEs/AI tools, terminals, Explorer, media, chat, docs, Settings, and design apps (with crisp monogram fallback for unknown apps), plus moved the active-window dot to the right edge.

### Changed
- **Switch PC App grid layout (`static/style.css`):** Changed the open-windows modal from a vertical list to a responsive icon tile grid (`minmax(112px, 1fr)`) with `40×40` icons, 2-line clamped titles, and a top-right active-window dot.

### Removed
- **Vibe symbol pairs & Smart pair cursor (`static/index.html`, `static/app.js`, `static/style.css`):** Removed the raw coding symbol row (`{} [] () "" '' ...`) from the **Vibe** tab and the **Smart pair cursor** toggle from **Options** so Vibe focuses purely on prompts, AI shortcuts, and navigation.

### Fixed
- **Caps Lock LED & sub-legend contrast on custom keycap styles (`static/style.css`):** Scoped dish sheen `::before` with `:not(.key-caps)` so the glowing green **Caps Lock** LED is no longer overridden in custom themes; fixed `.key-sub` (`opt`/`cmd`) contrast on dark/colored modifiers (**Retro**, **Mecha**, **Card**); added subtle press-travel dish dimming, desktop hover lift, and `6px` row spacing so molded skirts breathe cleanly.

## [0.7.36] - 2026-12-31

### Fixed
- **Keyboard accidental double/triple key repeats (`static/app.js`):** Raised `REPEAT_DELAY_MS` from `340 ms` → `520 ms` and `REPEAT_INTERVAL_MS` from `48 ms` → `65 ms` so slightly lingering thumbs stop auto-repeating; added a `40 ms` same-key bounce guard in `fireKey()` (safe for fast double letters); marked `entry.released = true` on `pointerup`/`pointercancel` so queued repeat timers never fire post-release; tightened gap-snap radius from `20px` → `10px` and skipped gap-snap during an active glide.

### Changed
- **Keycap material grain, profile shapes & engrave placement (`static/style.css`):** Added frosted PBT micro-grain noise texture (`feTurbulence` SVG) inside custom keycap dishes, brushed anodized aluminum grain on **Mono** tray, distinct profile radii (**Retro** Cherry chamfer, **Mono** low-profile `10px`, **Cyber** spherical SA `12px`, **Matcha** pillowy MOA `13px`), dye-sub/double-shot `text-shadow` ink depth, and non-overlapping top-left serif engrave + bottom-right diamond pip on **Card** alpha keys.
- **Photo-faithful keycap legends & novelties (`static/style.css`):** Added molded inner top-face rim bevels on all custom styles, **Retro** star-outline SVG novelties (`Esc`/`PrintScreen`/`Delete`) + top-left alpha legends + fixed `FnToggle` to blue, **Mecha (RX-93)** shield crest SVG on **Enter** + diagonal **Backspace** stripe, **Cyber** wide uppercase display legends + blueprint circuit **Spacebar** + hazard **Ctrl**, and **Card** serif legends + diamond corner pips on alpha keycaps.

## [0.7.35] - 2026-12-31

### Added
- **Optional Three.js 3D Keycap Showcase (`static/vendor/three.min.js`, `static/showcase3d.js`, `static/index.html`, `static/app.js`, `static/style.css`):** Added **Options → 3D Showcase** modal using offline-bundled Three.js `0.149.0` (MIT), lazy-loaded only when opened and paused completely when closed for zero battery/typing overhead. Drag to orbit, tap 3D keycaps to press them, and switch live between all 7 keycap styles.

### Changed
- **Sculpted keycap geometry & novelty patterns (`static/style.css`):** Upgraded all 6 custom keycap themes (**Retro**, **Mono**, **Mecha**, **Cyber**, **Matcha**, **Card**) with 3D cylindrical/spherical top dishes (`::before` sheen), 4px bottom skirts, reduced-motion-safe press travel, RX-93 **Enter** shield stripe & **Esc** glow, **Cyber** blueprint circuit **Spacebar**, **Matcha** golden-yellow `Shift`/`Enter`, and **Card** harlequin diamond `ShiftLeft` + checkerboard **Spacebar**.

## [0.7.34] - 2026-12-31

### Added
- **Keycap styles (`static/index.html`, `static/app.js`, `static/style.css`):** Added **Options → Keycap style** cycler persisted in `localStorage` with 6 pure-CSS themes: **Retro**, **Mono**, **Mecha**, **Cyber**, **Matcha**, and **Card** (plus **Default**).

### Fixed
- **Windows Update card button alignment (`rust/src/ui.rs`):** Centered the secondary/primary action buttons (`Later` + `Install Update`, `Close` + `Retry`, `Done`) horizontally inside the OTA overlay card instead of pushing them to the right edge.
- **Human-readable OTA errors (`rust/src/updater.rs`, `MainActivity.kt`):** Mapped raw DNS/timeout/TLS/HTTP/JSON errors (like `Dns Failed ... os error 11001` with full GitHub URLs) to short, actionable messages on both Windows and Android.

## [0.7.33] - 2026-12-31

### Added
- **Paired PC ↔ Tablet version sync (`rust/src/server.rs`, `rust/src/ui.rs`, `MainActivity.kt`, `static/app.js`):** When connected, compares `pcVersion` vs `apkVersion` once per session: if PC is newer, triggers Android's existing HTTPS + SHA-256 GitHub Releases updater; if tablet is newer, calls auth-protected `POST /api/update-check` so the PC pops open its **Update Available** dialog.

### Fixed
- **PC App Switcher (`rust/src/server.rs`, `static/app.js`):** Added Win32 `AttachThreadInput` + `BringWindowToTop` + `VK_MENU` fallback in `focus_window_by_hwnd()` so switching apps actually steals focus from Windows' tray foreground lock; skipped cloaked (`DWMWA_CLOAKED`) and owned popup windows in `list_open_windows()` (raised cap to 24); surfaced error status when `/api/focus` fails.
- **Keyboard touch logic (`static/app.js`):** Added `20px` gap-snap targeting so taps between keys aren't dropped; required `moved > 14` before starting a glide so thumb roll on narrow key edges stays a crisp tap; captured glide pointers on `#view-keys` so dragging outside the keyboard never leaves a stuck trail; cleared dangling `repeatDelay`/`repeatTimer` on `pointercancel` for `pendingTaps`; invalidated `keyRectCache` on `buildKeyboard()`.

## [0.7.32] - 2026-12-31

### Added
- **App-only display brightness & idle auto-dim (`MainActivity.kt`, `static/index.html`, `static/app.js`):** Added zero-permission `TabKeysNative.setBrightness()` (window-scoped only, never alters system brightness), a **Brightness** preset cycler in **Options** (**Comfort 35%** default, **Night 15%**, **Balanced 60%**, **System**), and automatic dim to **8%** after `45 s` idle (instant restore on next touch).
- **Live PC App Switcher (`rust/src/server.rs`, `static/index.html`, `static/style.css`, `static/app.js`):** Added auth-protected `GET /api/windows` (up to 16 visible top-level windows) and `POST /api/focus` (validated against the live open-window list before restoring/focusing), plus an **`Apps`** button on the Touch Bar opening a themed switcher modal with active-window dot, **Refresh**, and **Task View** (`Win+Tab`).

### Fixed
- **Windows PC Hide / close-to-tray button (`rust/src/tray.rs`, `rust/src/ui.rs`):** Added direct Win32 `ShowWindow(hwnd, SW_HIDE)` inside `TrayHandle::hide_main_window()` called from `hide_to_tray()` so hiding the frameless `WS_POPUP` window always removes it cleanly from the screen and taskbar.

### Changed
- **Battery optimizations (`MainActivity.kt`, `static/app.js`, `rust/src/ui.rs`):**
  - Android: only enables `FLAG_KEEP_SCREEN_ON` while actively connected in WebView (cleared on the Connect screen so idle tablets/phones can sleep normally).
  - Tablet/Web: adaptive heartbeat backs off from `4 s` to `15 s` after `60 s` without touch input (cuts idle Wi-Fi radio wakeups by ~3.7×).
  - Windows PC: relaxed idle repaint from `500 ms` to `2000 ms` (4× fewer idle wakeups; stays `500 ms` during flashes/OTA).
- **Cleaner Touch Bar & keyboard typography (`static/index.html`, `static/app.js`, `static/style.css`):**
  - Removed the duplicate **`Fn row`** button from the Touch Bar (the keyboard's bottom-left **`fn`** key and **Options → Fn row** remain).
  - Made Touch Bar buttons with inline SVG icons clean **icon-only** buttons (`34px` square, `aria-label` + `title` preserved).
  - Switched `#view-keys .key` to the bundled offline **`Cascadia Mono`** (`var(--font-mono)`) so keycap legends look crisp and consistent on Android instead of falling back to system Roboto.

## [0.7.31] - 2026-12-30

### Fixed
- **Keyboard tap-and-hold repeat (`static/app.js`, `static/style.css`):** Prevented Android long-press `contextmenu` / `pointercancel` on keys (`contextmenu.preventDefault()` + `touch-action: none` on `.key`), cleared `repeatDelay`/`repeatTimer` inside `flushPendingTaps()`, and checked `activeGlide` on `releaseBtn` so holding keys repeats reliably without stray timers or premature cancellation.

## [0.7.30] - 2026-12-30

### Fixed
- **Bluetooth HID keyboard reliability (`BluetoothHidTransport.kt`, `BluetoothClient.kt`):**
  - Replaced per-keystroke thread spawning (`thread { t.send(payload) }`) with ordered execution on `BluetoothHidTransport`'s single-threaded executor (fixes out-of-order keys and `modMask` race conditions).
  - Added `mouseMask` + `mouse_down`/`mouse_up` support (zeroed on `release_all` and `disconnect`).
  - Added missing Numpad HID usages (`NumLock`, `NumpadDivide`, `NumpadMultiply`, `NumpadSubtract`, `NumpadAdd`, `NumpadEnter`).
  - Checked `hid.connect(target)` return value and surfaced a clear error if connection fails instead of hanging on `"Connecting HID..."`.
- **Android `More connection options` visibility (`MainActivity.kt`):** Styled the collapsible trigger as a full-width bordered button (`#23211D`, `#3E3A34` border, `#E4DED4` bold text, `▾`/`▴` chevron) so **Bluetooth** & **Direct Keyboard** options are easy to spot and tap.
- **Android reopen-to-PIN bug (`MainActivity.kt`):** On app launch, only auto-open the last PC URL when a valid paired session cookie is still active (`GET /api/session` returns `paired: true`); otherwise stay on the **Connect** screen and auto-discover PCs.
- **PIN screen target device & mode label (`static/index.html`, `static/style.css`, `static/app.js`):** Fetches `/api/health` on load and displays `<PC-NAME> · <Mode> · <IP>` (e.g. `OFFICE-PC · Wi-Fi · 192.168.1.33`, `Hotspot`, `USB / Hotspot`) right below **TabKeys** on the PIN screen.

### Removed
- **Redundant guide link on PIN screen (`static/index.html`, `static/app.js`):** Removed **`Setup & Lock Screen Guide`** below the 6-digit PIN keypad (the full guide stays available under **Options → Guide** and on the Windows PC top bar).

### Added
- **Vibe tab auto-detect app (`rust/src/server.rs`, `static/app.js`):** Added safe `vibe` app-slug reporting (`antigravity`, `cursor`, `windsurf`, `claude`, `vscode`) alongside `app` on authenticated `/api/session` and WebSocket `pong` responses, plus an **`Auto`** pill on `#vibe-profiles` (on by default; tapping a specific IDE locks to it).

## [0.7.29] - 2026-12-30

### Fixed
- **Phone landscape bottom row clipping (`static/style.css`):** Changed `#view-keys`, `.kb-row`, and `.kb-row.is-fn` inside `@media (orientation: landscape) and (max-height: 520px)` from fixed `flex: 0 0 clamp(...)` to `flex: 1 1 0; min-height: 0;` (`0.68` for `is-fn`) so the bottom row (`fn` / `ctrl` / `alt` / `win` / `space` / arrows) always fits on short landscape screens.

## [0.7.28] - 2026-12-30

### Changed
- **Compact phone landscape layout (`static/style.css`):** Added `@media (orientation: landscape) and (max-height: 520px)` rules with `safe-area-inset` left/right/bottom padding, `26px` Suggestion/Touch Bar heights, compact `4px` keyboard padding, side-by-side Numpad & Send layouts, `56px` Deck rows (all 3 rows visible without scrolling), and `120px` minimum Trackpad height.
- **Mobile screen polish (`static/style.css`):** Made topbar tabs single-row horizontally scrollable on `<= 720px` phones (preventing 6-tab wrap), placed Numpad digits above Media/Nav on stacked portrait layouts (`order: -1`), tightened Stream Deck (`3×4`), Send cards, suggestion chips (`flex: 1 1 0`), and Touch Bar thumb targets (`32px`), and added bottom safe-area inset padding.

## [0.7.27] - 2026-12-30

### Added
- **Expanded Hinglish wordlist (`static/words.js`):** Merged 543 additional deduplicated Hinglish & everyday words from `TrigonaMinima/HinglishNLP` (`stop_hinglish`, ~4 KB) for stronger autocomplete, typo correction, and DTW glide typing.
- **Banded DTW glide scoring & next-word bigrams (`static/glide.js`, `static/app.js`):** Added OpenSwipe-style banded Dynamic Time Warping (`DTW_BAND = 4`, zero-GC reused `Float64Array` buffers) blended `0.65 / 0.35` with resampled distance for accurate uneven-speed glides, plus curated English/Hinglish next-word predictions (`NEXT_WORD_MAP`) and personal bigram learning (`tabkeys_bigrams`, capped at 120 previous words) shown immediately after pressing **Space** or picking a word.

## [0.7.26] - 2026-12-30

### Fixed
- **EGM Goldfish review fixes (`rust/src/server.rs`, `rust/src/input_win.rs`, `MainActivity.kt`, `static/app.js`):**
  - Fixed UDP auto-discovery mismatch by emitting `"app": "TabKeys"` in the Rust discovery reply.
  - Hardened Android OTA updater to fail closed when `digest` is missing or not a valid 64-hex `sha256:` string.
  - Bounded LAN server resources (`MAX_ACTIVE_CONNS = 64` with drop guard, `8 KiB` `read_bounded_line` headers, `16 KiB` WebSocket frame/message limit).
  - Fixed concurrent upload temp-file collisions by appending `.part.<seq>` instead of replacing the file extension.
  - Tightened `active_app_bucket()` (removed `"arc"` false positive on `"search"`/`"research"`, required `"file explorer"`/`"windows explorer"`), removed dead `is_private_ipv4`, made `held` mutex poison-safe in `input_win.rs`, and called `syncClipCount()` after sending clipboard text.

### Added
- **Stream Deck tab (`static/index.html`, `static/style.css`, `static/app.js`):** Added a new **`Deck`** tab with 4 shortcut pages (**System**, **Media**, **Browser**, **Code**), a responsive `4×3` (`3×4` portrait) tactile tile grid with matched `1.6px` inline SVG icons, concentric `17px`/`10px` radii, `@media (hover: hover)` guards, `scale(0.96)` press feedback, and brief accent firing flash.

### Changed
- **Final cross-screen UI consistency (`static/style.css`):** Wrapped the last 2 unguarded `:hover` rules (`.pair-guide-link`, `.menu-item`) in `@media (hover: hover)`, gave `.vibe-panel` the unified machined `var(--deck)` tray surface, upgraded `.guide-card` to `16px` radius with subtle top highlight, and extended `scale(0.96)` press feedback to `.pin-key` and `.vibe-key` (reduced-motion guarded).
- **Send tab polish (`static/index.html`, `static/style.css`, `static/app.js`):** Aligned `.send-panel` to the `1120px` rail with concentric `16px`/`10px` warm-graphite cards, balanced equal-height recessed textarea and file dropzone with circular SVG upload mark, added live `tabular-nums` character counter (`0 / 50,000`), **Clear** button, right-aligned actions, and `overscroll-behavior: contain`.
- **`better-ui` & `choreograph` polish pass (`static/style.css`, `rust/src/ui.rs`):** Wrapped touch-latching `:hover` rules in `@media (hover: hover)`, matched concentric outer radii (`12px` on `.glide-bar` & `.keys-strip`, `10px` on PC Network segmented rail), added `0.96` press scale (`150ms ease-out`, reduced-motion guarded), added `overscroll-behavior: contain` on scrollable panels/modals, unified single-entrance `240ms cubic-bezier(0.2, 0, 0, 1)` modal animation, added theme-switch transition suppression, and added active pressed-state feedback in Windows `ui_btn`.
- **Suggestion bar UI polish (`static/style.css`):** Replaced the 3 full-width stretched slabs in `#glide-bar` with a sleek centered bezel matching `#keys-strip` (`var(--deck)`, `1px` border, `10px` radius) and slim `30px` pills (`flex: 0 1 176px`), quiet secondary text, and one vermilion `.is-top` highlight.
- **Hinglish suggestions & glide vocabulary (`static/words.js`, `static/app.js`):** Added ~190 everyday Hinglish words to `words.js` (usable in autocomplete, typo correction, and glide typing), added `HINGLISH_SHORTCUTS` SMS expansions (`nhi` → `nahi`, `bht` → `bahut`, `mtlb` → `matlab`, `kch` → `kuch`, `smjh` → `samajh`, `kro` → `karo`, `krna` → `karna`, `rha` → `raha`, etc.), and widened the fuzzy-search scan window (`2500 → 3500`) so Hinglish typo fixes are always included.
- **Improved suggestion & glide ranking (`static/app.js`, `static/glide.js`):** Added personal `localStorage` word-frequency learning (`tabkeys_word_freq`, capped at 300 words), length-aware prefix ranking, 1-edit/transposition typo fallback (e.g. `teh` → `the`, auto-replaces via Backspaces), and tightened `matchGlide` endpoint/length weights with personal frequency boost.

## [0.7.25] - 2026-12-30

### Added
- **Context-aware Touch Bar (`rust/src/server.rs`, `static/index.html`, `static/style.css`, `static/app.js`):** Upgraded the docked `#keys-strip` into a MacBook-style Touch Bar with 7 app profiles (**General**, **Browser**, **Code**, **Files**, **Terminal**, **Media**, **Office**). The Windows host reports only a safe app category bucket via `GetForegroundWindow()` on authenticated `/api/session` and WebSocket `pong` responses (never raw window titles/URLs), and tapping the context pill cycles profiles manually.
- **Trackpad tap-and-hold drag (`static/app.js`, `rust/src/input_win.rs`, `legacy-python/input_win.py`, `legacy-python/server.py`):** Added `mouse_down` and `mouse_up` input actions (with automatic mouse-button release in `release_all()` so disconnect never leaves the left button stuck) and a `220 ms` hold-to-drag gesture on the trackpad for dragging windows and selecting text.
- **Hold-to-repeat on letter keys with Glide enabled (`static/app.js`):** Holding a stationary `A–Z` key for `340 ms` now repeats it every `48 ms` even while Glide mode is on; moving past the key boundary cancels repeat and glides normally.

### Fixed
- **Android connect card simplification (`MainActivity.kt`):** Moved **Bluetooth** and **Direct Keyboard** behind a collapsible **More connection options** link (collapsed by default so QR scan & auto-detect stay primary), renamed jargon labels (`Bluetooth RFCOMM` → `Bluetooth`, `Native Keyboard` → `Direct Keyboard`), and fixed `rippled`/`rounded` helper calls in the new themed dialogs.
- **Android Bluetooth & Native Keyboard dialog theme (`MainActivity.kt`):** Replaced all 4 default Material gray/teal `AlertDialog`s (**Pick Paired PC**, **Bluetooth mode**, **Connect to PC**, **Native Keyboard**) with TabKeys' warm-graphite `#181715` card, `#23211D` choice rows, `#141311` inputs, `1dp` `#35322D` borders, and `#E05A2B` primary button.
- **Windows `625 × 392` layout balance (`rust/src/ui.rs`):** Sized the left QR stage to `200px` with balanced `26px` vertical margins on both split panes, tightened Network segmented-pill text to `11.5px` so 3+ transports fit without crowding, and enabled explicit text wrapping in Guide cards.
- **Windows OTA overlay vertical stretching (`rust/src/ui.rs`):** Replaced the last `ui.centered_and_justified` call in `render_ota_overlay` with explicit height-aware vertical centering so **Up to Date**, **Update Available**, **Checking**, **Downloading**, **Installing**, and **Error** cards hug their content cleanly instead of stretching to the full panel height.

## [0.7.24] - 2026-12-30

### Fixed
- **Windows Welcome screen clipping (`rust/src/ui.rs`):** Replaced `ui.centered_and_justified` (which stretched vertical spacing and clipped step 2–3 and the **Get Started** / **Open Guide** buttons below the footer) with explicit top-down centering and compact card spacing.

### Changed
- **Matched inline SVG icons (`static/app.js`, `static/style.css`):** Added `KEY_ICON_PATHS` / `makeIconSvg` matching the keyboard's `1.6px` rounded stroke weight across Numpad/Media (`Prev`, `Play`, `Next`, `Vol-`, `Mute`, `Vol+`, `Backspace`, and SVG arrows) and Touch Bar shortcuts (`Undo`, `Copy`, `Cut`, `Paste`, `Back`, `Fwd`, `New/Close Tab`, `Find`, `Reload`, `Delete`, `Save`, `Fullscreen`, media controls).
- **Numpad polish (`static/app.js`, `static/style.css`):** Aligned `.num-panel` to the `1120px` rail, wrapped the Navigation/Media and Numpad clusters in matching machined deck trays, switched digits to bold tabular monospace (`key-num`), and replaced ASCII operators with crisp `÷`, `×`, `−`, and `⌫` glyphs.
- **Precision trackpad upgrade (`static/app.js`, `static/style.css`, `static/index.html`):** Added velocity-based cursor acceleration (`1.15×`–`3.2×`), smoother 2-finger scroll, visual `.is-touching`/`.is-dragging` feedback with live `"Dragging — lift to release"` hint, 3-finger tap middle-click, and 3-finger swipe Windows gestures (up: Task View, down: Desktop, left/right: switch virtual desktop).
- **Publisher metadata (`installer.iss`, `rust/build.rs`):** Set Windows installer `AppPublisher` and PE `CompanyName` to **The Software Labs**.

### Added
- **SignPath Foundation CI signing (`.github/workflows/build.yml`, `README.md`):** Added opt-in `signpath/github-action-submit-signing-request@v3` step for tagged Windows Rust releases (activated once `SIGNPATH_ORGANIZATION_ID` and `SIGNPATH_API_TOKEN` are configured) and a Code Signing Policy section in `README.md`.

## [0.7.23] - 2026-12-30

### Fixed
- **Full-bleed Android adaptive launcher icon (`mipmap-anydpi-v26/ic_launcher.xml`, `drawable/ic_launcher_foreground.xml`, `values/colors.xml`, `AndroidManifest.xml`):** Eliminates the white circle border around the TabKeys square icon on Android launchers — fills the entire icon shape with warm-graphite `#181715` and supports Android 13+ themed monochrome icons.

## [0.7.22] - 2026-12-30

### Changed
- **Production release APK (`.github/workflows/build.yml`):** Switched Android CI from `assembleDebug` to signed **`assembleRelease`** (same persistent keystore, non-debuggable APK, `isMinifyEnabled = false` so reflection for `createRfcommSocket` & ZXing stays safe).
- **Rust compiler hygiene (`rust/src/ui.rs`, `rust/src/input_win.rs`):** Fixed all 20 future-incompatible `Stroke::new(x.y, ...)` float literal fallback warnings (`_f32`) and removed an unused `Duration` import.

## [0.7.21] - 2026-12-30

### Changed
- **Cross-screen polish pass in both apps (`rust/src/ui.rs`, `static/style.css`):**
  - Windows PC: Added a live per-transport latency hint under the Network selector, subtle `1px` edge stroke around the QR paper plate, and wrapped long error text inside the OTA dialog card.
  - Android / Web: Aligned every panel (`Keys`, `Trackpad`, `Numpad`, `Vibe`, `Send`) to the same `1120px` rail as `.topbar` so switching tabs never jumps horizontally, and refined `.send-block` rounding.

## [0.7.20] - 2026-12-30

### Added
- **First-launch Welcome screen in both Windows and Android/Web apps (`rust/src/ui.rs`, `static/index.html`, `static/style.css`, `static/app.js`):**
  - Windows PC: Shows once on first launch (persisted at `%LOCALAPPDATA%\TabKeys\welcomed`, skipped on `--minimized` auto-start) with **Get Started** and **Open Guide**.
  - Android / Web: Shows once on first launch (`localStorage` `tabkeys_welcomed`) with **Get Started** and **Read Guide**.

## [0.7.19] - 2026-12-30

### Added
- **Complete in-app Guide in both Windows and Android/Web apps (`rust/src/ui.rs`, `static/index.html`, `static/style.css`, `static/app.js`):**
  - Windows PC: **Guide** button in the top bar opens a scrollable overlay covering Quick Start, all 5 networks ranked by latency, Lock Screen Bluetooth HID steps, modes & shortcuts, system tray/auto-start/OTA updates, and troubleshooting.
  - Android / Web: **Guide** item in **Options** and **Setup & Lock Screen Guide** link on the PIN pairing screen open a themed modal (`Esc` / backdrop click to close).

## [0.7.18] - 2026-12-30

### Changed
- **Smoothed glide-typing trail (`static/app.js`):** Replaced jagged `lineTo` segments with quadratic Bézier midpoint smoothing, a soft two-pass `--accent` glow, natural `0 → 0.92` quadratic alpha/width taper (56-point ribbon), and a crisp fingertip anchor dot.

## [0.7.17] - 2026-12-30

### Changed
- **Network priority matches real latency/stability (`rust/src/server.rs`):** Sorted endpoints **`USB > Hotspot > Wi-Fi > LAN > Bluetooth`** (previously `Bluetooth` and `Wi-Fi` ranked above `Hotspot`).
- **Broader USB tethering detection (`rust/src/server.rs`):** Also matches `remote ndis` and `ncm` adapter descriptions as `USB`.

## [0.7.16] - 2026-12-30

### Fixed
- **Auto-restart after silent OTA update (`installer.iss`):** Removed `skipifsilent` from the `[Run]` entry so `TabKeys.exe` relaunches automatically after `/VERYSILENT` in-app updates (previously skipped because `PrepareToInstall` uses `taskkill` rather than Restart Manager).

## [0.7.15] - 2026-12-30

### Fixed
- **Persistent `WS_POPUP` frameless guard (`rust/src/ui.rs`):** `winit` overwrote `GWL_STYLE` back to `0x16cb0000` (`WS_CAPTION | WS_THICKFRAME | WS_MAXIMIZEBOX`) right after frame 1 on Windows 10. Guarded `install_frameless_wndproc` every frame (single bit-check) so `WS_CAPTION` can never come back after startup or tray restore.
- **OTA overlay button alignment (`rust/src/ui.rs`):** Right-aligned the action button row (`Later` / `Install Update`) inside the update dialog card.

## [0.7.14] - 2026-12-30

### Added
- **Bluetooth HID (Lock Screen) Mode** in the Android app (`BluetoothHidTransport.kt`, `BluetoothClient.kt`, `NativeKeyboardActivity.kt`, `MainActivity.kt`):
  - Uses Android's `BluetoothHidDevice` API (Android 9+, zero new dependencies) to register as a composite USB HID keyboard + mouse.
  - Works on the **Windows lock screen before sign-in** — no PIN or PC app required once paired via Bluetooth.
  - Pick **HID Keyboard (Lock Screen · No PIN)** in the existing Bluetooth PC picker.

## [0.7.13] - 2026-12-30

### Fixed
- **All system tray actions now work even when the window is hidden (`rust/src/tray.rs`, `rust/src/ui.rs`):** Previously tray menu items only pushed events to `egui::update()`, which stops running when the window is hidden to tray. Handled `Show` (now also on single left-click), `Copy PIN`, `New PIN`, `Open Received Folder`, `Check for Updates`, and `Quit TabKeys` directly on the Win32 tray thread using `AppContext` and the stored main `HWND`.

## [0.7.12] - 2026-12-30

### Fixed
- **Frameless Windows 10/11 perfection (`rust/src/ui.rs`):** Combined `WM_NCCALCSIZE` subclass with stripping `WS_CAPTION | WS_THICKFRAME | WS_MAXIMIZEBOX` and setting `WS_POPUP` (verified live on Windows 10) — eliminates the ~31px black top band and bottom footer clipping completely.
- **No black `cmd` console flash on Update / Open Releases (`rust/src/updater.rs`, `rust/src/ui.rs`):** Added `CREATE_NO_WINDOW` (`0x0800_0000`) to `launch_installer_update`, `apply_exe_update`, and `Open Releases`.
- **Silent upgrade close (`installer.iss`):** Added `PrepareToInstall` `taskkill.exe /F /IM TabKeys.exe` so Setup auto-closes tray-resident `TabKeys.exe` without prompting.

## [0.7.11] - 2026-12-30

### Changed
- Re-enabled frameless integrated title bar in the Rust Windows host (`rust/src/main.rs`, `rust/src/ui.rs`) using a Win32 `WM_NCCALCSIZE` window subclass (`install_frameless_wndproc`) so Windows gives the entire `625 × 392` window rect to the client area with zero top black band and zero bottom footer clipping.

## [0.7.10] - 2026-12-30

### Fixed
- Reverted the Windows Rust host to a native dark title bar (`with_decorations(true)` + `apply_dark_titlebar` matching `#141311`, `625 × 384`, maximize disabled) in `rust/src/main.rs` and `rust/src/ui.rs`. Eliminates the persistent `eframe`/`winit` frameless ~31px black top band and bottom footer clipping on Windows 10 while keeping the locked `625 × 384` bounds and custom taskbar icon.

## [0.7.9] - 2026-12-30

### Fixed
- Fixed Windows 10/11 frameless window black top bar, clipped bottom footer, and shrunken restore size (`rust/src/main.rs`, `rust/src/ui.rs`):
  - Locked `min_inner_size` and `max_inner_size` to `625 × 392` and re-applied `InnerSize` on tray restore.
  - Added `enforce_frameless_rect` to strip `WS_CAPTION | WS_THICKFRAME | WS_DLGFRAME | WS_BORDER` (keeping `WS_POPUP | WS_MINIMIZEBOX | WS_SYSMENU`) and apply `SetWindowPos(..., SWP_FRAMECHANGED)` at exact DPI-scaled `625 × 392`.

## [0.7.8] - 2026-12-29

### Changed
- Renamed portable Windows release assets for clarity (`.github/workflows/build.yml`, `rust/src/updater.rs`, `updater.py`, `README.md`):
  - Rust portable: `TabKeys-rust-v*.exe` → **`TabKeys-v*.exe`**
  - Python fallback portable: `TabKeys-v*.exe` → **`TabKeys-legacy-python-v*.exe`**

## [0.7.7] - 2026-12-29

### Changed
- Redesigned the upper deck above the keyboard (`static/index.html`, `static/style.css`, `static/app.js`):
  - Aligned `.topbar`, `.text-bar`, and `.glide-bar` to the same `1120px` rail as `#view-keys`, gave `.topbar` a recessed hardware surface card with a crisp status dot on `#status-text`.
  - Added a docked `#keys-strip` quick-action bezel right above `#view-keys` (`Undo`, `Copy`, `Cut`, `Paste`, `Select All`, `Alt+Tab`, `Desktop` reusing `.macro-btn` handlers, plus pinned one-tap `Text` and `Fn row` toggles). Automatically hidden outside `Keys` mode, horizontally scrollable shortcuts on narrow portrait phones.

## [0.7.6] - 2026-12-29

### Fixed
- Set a custom 64×64 TabKeys RGBA window icon via `.with_icon(load_window_icon())` in `rust/src/main.rs` so the Windows taskbar and Alt+Tab show the TabKeys keyboard mark instead of `eframe`'s default `e` icon.

## [0.7.5] - 2026-12-29

### Fixed
- Fixed Rust frameless window layout (`rust/src/main.rs`, `rust/src/ui.rs`):
  - Replaced `horizontal_top` + `vertical_centered` with a fixed `260px` `egui::SidePanel::left("qr_stage")` so the QR stage never steals horizontal width or pushes the right control deck off-screen.
  - Sized window to exact `625 × 392` so the bottom `Start with Windows` footer is never clipped, and dropped `DwmSetWindowAttribute` on the frameless window to eliminate the top black band.

## [0.7.4] - 2026-12-29

### Changed
- **Integrated custom frameless title bar in the Rust Windows app (`rust/src/main.rs`, `rust/src/ui.rs`):** removed the separate OS caption strip (`with_decorations(false)`) and merged `TabKeys v0.7.4`, logo, drag-to-move handle, `Refresh`, `Update`, minimize (`–`), and close/hide (`×` with red hover) into one crisp `36px` top bar with a `1px` outer frame border. Gives the control deck cleaner vertical breathing room (`625 × 356`).

## [0.7.3] - 2026-12-29

### Changed
- Styled the mobile/tablet Exit/Disconnect button in red (`--danger`) across both the web/WebView top bar (`#btn-unpair` in `static/style.css`, dark & light modes) and `NativeKeyboardActivity.kt` (`#34211E` / `#5C332D` / `#F06D5E`).

## [0.7.2] - 2026-12-29

### Fixed
- Centered the PIN pairing card vertically in **landscape tablet mode** as well (`static/style.css`): removed the leftover `align-items: start; padding-top` inside `@media (max-height: 620px)` while keeping the compact card padding and gap.

## [0.7.1] - 2026-12-29

### Fixed
- Centered the PIN pairing card vertically on mobile/tablet (`static/style.css`): removed the leftover `.pair-screen:focus-within { align-items: start; }` rule that pinned the card to the top of the screen after `pinInput.focus()` even though the in-app keypad never opens Android's soft keyboard.

## [0.7.0] - 2026-12-29

### Added
- **Rust Bluetooth RFCOMM listener (`rust/src/bt_server.rs`):** Pure WinSock `AF_BTH` line-delimited JSON server sharing the same `AuthState`, PIN rotation, validation, and `SendInput` dispatcher as HTTP/WS (gracefully disabled when no BT radio is present). Displays `RFCOMM <MAC> (ch <N>)` in the Rust UI.
- **Embedded `Cascadia Mono Bold` font in Rust (`rust/assets/cascadia-mono-700.ttf`):** Exact same dotted-`0`, flat-top `2`, `3`, and `7` glyphs on the PC PIN as the mobile app.
- **Live tray tooltip & clean version label (`rust/src/tray.rs`, `rust/src/ui.rs`):** Tooltip updates dynamically (`TabKeys — LAVA LT4901 (192.168.1.36)` / `Waiting to pair`) and removed `-rs` suffix from header.
- **USB-first endpoint priority (`rust/src/server.rs`):** Prioritizes `USB > Bluetooth > Wi-Fi > Hotspot > LAN` when USB-C tethering is connected.
- **Cached offline web UI in Android APK (`android/app/build.gradle.kts`, `MainActivity.kt`):** Gradle `syncWebAssets` copies `static/` into `assets/web/` and `shouldInterceptRequest` serves core UI/JS/CSS/font instantaneously while keeping `/api/*` and `/ws` live.
- **Native Android haptics bridge (`TabKeysNative.haptic()`):** `static/app.js` `buzz()` triggers crisp `HapticFeedbackConstants.KEYBOARD_TAP` inside the APK (with `navigator.vibrate(7)` browser fallback).
- **Smooth auto-reconnect & wake resume (`static/app.js`, `MainActivity.kt`):** Resets stuck modifiers and reconnects rapidly (`250ms` backoff) with quiet `"Reconnecting…"` state, silent `1.2s` retry on `onReceivedError`, and instant reconnect on `onResume()`.
- **Native Kotlin Keyboard & Direct Bluetooth RFCOMM client (`BluetoothClient.kt`, `NativeKeyboardActivity.kt`, `AndroidManifest.xml`):** Zero-WebView native **Keys | Pad | Num** activity with sticky/locked modifiers, multi-touch trackpad, numpad/media keys, and native haptics over **Bluetooth Classic RFCOMM** (tethering-free) or **LAN HTTP**.
- **Updated `README.md`** for `v0.7.0` architecture, Rust main installer, Bluetooth RFCOMM, and native Android mode.

## [0.6.0] - 2026-12-29

### Changed
- **Promoted the native Rust Windows host to the main `TabKeys-Setup-v0.6.0.exe` installer:**
  - Added native Win32 system tray (`rust/src/tray.rs`): `Hide` button + window close (`X`) hide to tray, double-click restores, right-click menu (`Show`, `Copy PIN`, `New PIN`, `Open Received Folder`, `Check for Updates`, `Quit`), and `--minimized` sign-in startup flag.
  - Embedded `static/tabkeys.ico` directly into the Windows PE executable via `winresource` (`rust/build.rs`).
  - Replaced PowerShell adapter scan in `rust/src/server.rs` with native Win32 `iphlpapi.dll` `GetAdaptersAddresses` (`~9 ms`, zero subprocess, zero timeout — `Wi-Fi`, `Hotspot`, `USB`, `Bluetooth`, `bt_present`/`bt_connected`).
  - Updated `rust/src/updater.rs` to self-update installed copies from `TabKeys-Setup-v*.exe` (`unins000.exe` check) and portable copies from `TabKeys-rust-v*.exe`.
  - Updated `installer.iss` and `.github/workflows/build.yml` so `TabKeys-Setup-v0.6.0.exe` packages the single-file native Rust binary (`TabKeys.exe`), while keeping the Python portable `TabKeys-v0.6.0.exe` (with Bluetooth RFCOMM listener) as a release asset.

## [0.5.1] - 2026-12-29

### Fixed
- Replaced the slow 5-second PowerShell adapter scan in `server.py` (`detect_network_info()`) with native Win32 `iphlpapi.dll` `GetAdaptersAddresses` (`~9 ms`, zero subprocess, zero timeout): fixes `Wi-Fi` being mislabeled `LAN`, `Hotspot` jumping first, and `"Bluetooth ready"` disappearing when PowerShell timed out inside the frozen Windows app.

## [0.5.0] - 2026-12-29

### Added
- Added native single-binary **Rust** Windows host under `rust/` (`TabKeys-rust-v0.5.0.exe`), built alongside Python and Android in GitHub Actions:
  - GPU-rendered `eframe`/`egui` (`glow`) horizontal two-zone matte warm-graphite UI with seamless dark Windows 11 title bar, crisp QR plate, vermilion/green scan brackets, live device readout, unified network segmented control, pill autostart toggle, and dark OTA cards with live progress bar.
  - Embeds `static/*` (including `cascadia-mono-700.woff2`) directly inside one standalone `.exe` via `rust-embed` (zero Python/WebView2 runtime required).
  - Full API parity: HTTP/1.1 keep-alive (safe `Connection: close` on unread POSTs), `tungstenite` RFC 6455 `/ws`, UDP discovery `:8766`, constant-time PIN auth + rate limiting, Win32 `SendInput` (scan codes + Unicode surrogates + mouse/scroll/batch), `CF_UNICODETEXT` + `CF_HDROP` clipboard, streaming 200 MB file upload, and SHA-256 verified GitHub OTA updater.

## [0.4.12] - 2026-12-29

### Fixed
- Eliminated the brief small white blank window on Windows app launch (`tray_win.py`): withdrew `tk.Tk()` immediately until UI build, network detection, centering, and dark title bar finish, then revealed cleanly at alpha `0 -> 1` (and kept `--minimized` startup completely hidden).

## [0.4.11] - 2026-12-29

### Changed
- Removed the redundant **Pair with PC** button from the PIN screen (`static/index.html`, `static/style.css`, `static/app.js`) since entering the 6th digit already auto-pairs. Replaced with a compact `"Pairing…"` status line shown only during submission, tracked by a `pairing` guard that locks the keypad and physical keyboard until pairing completes.

## [0.4.10] - 2026-12-29

### Fixed
- Fixed `HTTP 501 Unsupported method ('{}GET')` after clicking Exit / disconnecting (`server.py`):
  - `POST /api/unpair` previously replied without reading its `"{}"` request body, leaving those bytes on the HTTP/1.1 keep-alive socket so the next `GET` parsed as `{}GET`.
  - Drained small bodies on `/api/unpair` and sent `Connection: close` (`self.close_connection = True`) whenever any `POST` returns early (e.g. `401`/`403`/`413`/`415`/`429`) without consuming its `Content-Length`. Added regression test `test_keepalive_after_unpair_and_rejected_post`.

## [0.4.9] - 2026-12-29

### Fixed
- Matched the mobile/tablet PIN screen font exactly to the PC app (`static/fonts/cascadia-mono-700.woff2`, `server.py`, `static/style.css`, `static/index.html`): bundled Microsoft's OFL-1.1 **Cascadia Mono Bold** (17 KB Latin WOFF2, preloaded offline over LAN) so Android renders the exact same tabular numerals on the 6 PIN slots and keypad as Windows `tray_win.py` instead of falling back to `Roboto Mono`.

## [0.4.8] - 2026-12-29

### Changed
- Redesigned the native Windows desktop app (`tray_win.py`) into a fresh horizontal two-zone console:
  - Seamless dark Windows 11 title bar matched directly to `#181715`.
  - Clean QR pairing stage on the left (`#141311`, zero outer card wrapper, pixel-snapped warm-ivory plate, green/vermilion scan brackets, click-to-copy URL & hover hint) separated by a `1px` hairline from the control deck.
  - Custom DPI-aware Canvas controls: rounded buttons (`_RoundBtn`) with hover/pressed/keyboard focus states, unified recessed network segmented control (`_SegmentedControl`), and pill `Start with Windows` toggle switch (`_ToggleSwitch`) matching the tablet UI.
  - Rebalanced hierarchy: prominent live device readout (`LAVA LT4901` / `Connected at ...`), concise Bluetooth transport lines (no middle-dot soup or wrapped instructions), quiet `Quit` action, AA contrast tokens (`>= 4.5:1`), and widened rounded OTA cards.

## [0.4.7] - 2026-12-29

### Changed
- Added matching dark in-window OTA screens to the Windows app (`tray_win.py`, `updater.py`), replacing native `MessageBoxW` dialogs:
  - Matches Android's `#181715` / `#22201d` palette and `Canvas` check / `✕` / download arrow glyphs.
  - States: **Checking for Updates**, **Update Available** (`vX → vY`, **Install Update** / **Later**), **Downloading** (live vermilion progress bar + MB + SHA-256 verification), **Up to Date** (green, auto-closes), and **Update Failed** (**Retry** / **Close**).

## [0.4.6] - 2026-12-29

### Added
- Reused the native success/failure feedback overlay across every key Android flow (`MainActivity.kt`):
  - **Connection Lost** (`Retry` / `Back`) on WebView errors.
  - **Camera Permission Needed** (`Try Again` / `Back`) and **Scanner Unavailable**.
  - **Up to Date** (green card on manual check), **Update Check Failed** / **Update Failed** (`Retry` / `Close`), **Install Permission Needed** (`Open Settings` / `Cancel`), and **Install Failed**.

## [0.4.5] - 2026-12-29

### Added
- After-scan feedback screen in Android app (`MainActivity.kt`):
  - **Success card:** green check glyph, **QR Verified**, monospace `host:port`, haptic tick, auto-connects after `0.8s` (or tap to continue immediately).
  - **Failure card:** red `✕` glyph for **Invalid QR Code** or **PC Unreachable** (verified via fast `1.5s` `/api/health` check) with **Scan Again** and **Back** buttons.

## [0.4.4] - 2026-12-29

### Added
- Custom branded Android QR scanner UI (`ScannerActivity.kt`, `res/layout/activity_scanner.xml`): replaces ZXing's default screen with TabKeys' warm-graphite mask, crisp vermilion corner-bracket reticle, top Close/title/flashlight (`Light`/`On`) bar, and bottom hint pill.

## [0.4.3] - 2026-12-29

### Changed
- Upgraded PIN pairing screen UX (`static/index.html`, `static/style.css`, `static/app.js`):
  - Replaced the flat text box with 6 grouped recessed digit slots (`[ ][ ][ ]  [ ][ ][ ]`) matching the PC app's `XXX XXX` format, highlighting the active slot in vermilion.
  - Added wrong-PIN shake feedback (`prefers-reduced-motion` safe) with automatic reset so re-entering a PIN takes zero extra taps, plus `"Pairing…"` button state during submission.
  - Added a one-tap **Switch PC** button in the pairing header inside the Android app (`TabKeysDisconnect/1`).

## [0.4.2] - 2026-12-29

### Fixed
- Made Android PC auto-detection reliable (`MainActivity.kt`):
  - Added a fast `1.2s` `/api/health` check on the saved URL at startup so a changed PC IP (e.g. `.42` → `.33`) immediately jumps to discovery instead of stalling WebView.
  - Sent 3 staggered UDP broadcast bursts (`0ms`, `400ms`, `900ms` over `2.2s`) so Wi-Fi power-save doesn't drop discovery probes.
  - Added a fast parallel `/24` TCP `:8765` `/api/health` fallback when UDP `8766` broadcasts are blocked by a router or Windows Firewall.

## [0.4.1] - 2026-12-29

### Changed
- Upgraded QR pairing UI in both the native Windows app (`tray_win.py`) and loopback `/host` page (`server.py`):
  - Added the vector TabKeys logo mark in the Windows header, warm `#fcfbf8` rounded QR plate with integer pixel-snapped modules (zero hairline gaps), and corner scan finder brackets that turn green (`#4cd964`) when a tablet connects.
  - Formatted displayed PIN as `XXX XXX` (copies raw 6 digits), made QR/URL click-to-copy, unified monospace font (`Cascadia Mono` → `Consolas`), and toned `Quit` down to a quiet secondary button.

## [0.4.0] - 2026-12-29

### Added
- Zero-dependency stdlib RFC 6455 WebSocket transport (`ws_util.py`, `server.py` `/ws`, `static/app.js`): sends keystrokes/batches over a persistent socket with instant `ping`/`pong`, instant kick (`{"type":"unpaired"}`) when PIN rotates, and automatic HTTP fallback if WebSocket is unavailable.

### Changed
- Built the Windows installer (`TabKeys-Setup-v0.4.0.exe`) with PyInstaller `--onedir` for instant startup (zero temp `_MEI...` unpacking) and fewer AV false positives, while keeping the standalone portable `TabKeys-v0.4.0.exe` as `--onefile`. Updated `updater.py` and `tray_win.py` so `--onedir` installs self-update cleanly via the silent Inno Setup installer.

## [0.3.12] - 2026-12-29

### Fixed
- Fixed Exit / disconnect button (`#btn-unpair`) in `static/app.js` and `MainActivity.kt`: added a 1.5s `AbortController` timeout and `try/catch/finally` so it always disconnects locally even when the PC is offline or unreachable (previously hung/failed on unhandled `fetch` rejection), clears stale PIN digits, and returns cleanly to the native Android connect screen (`tabkeys://disconnect` when `TabKeysDisconnect/1` is advertised).

## [0.3.11] - 2026-12-29

### Added
- Built-in in-app numeric PIN keypad (`1–9`, `Clear`, `0`, backspace) on the pairing screen (`static/index.html`, `static/style.css`, `static/app.js`) with `inputmode="none"` / `readonly` so Android's system keyboard never pops over the card, while still supporting physical keyboard digits, `Backspace`, `Escape`, and `Enter`.

### Changed
- Matched PIN number typography across PC and tablet (`tray_win.py` selects `Cascadia Mono` with `Consolas` fallback at bold `20pt`, and `.pin-input`/`.pin-key` use bold `tabular-nums` `--font-mono`).

## [0.3.10] - 2026-12-29

### Changed
- Redesigned Android connect screen (`MainActivity.kt`): vector TabKeys logo mark, single vermilion `Scan QR Code` focal button with `RippleDrawable` feedback, clean `Nearby PC` cards (green live dot, bold hostname, muted monospace IP, right chevron — no competing orange outline), collapsible `Enter address manually` input (auto-expands if no PCs are found or on error), and quiet monospace version/update footer row.

## [0.3.9] - 2026-12-29

### Changed
- Improved Android app flow (`MainActivity.kt`):
  - Wrapped the connect screen in a centered `ScrollView` so it never clips on landscape tablets or when the soft keyboard opens.
  - Compacted URL entry + `Connect` into one row with `IME_ACTION_GO` keyboard submit, and put `Check Update` into a quiet footer row.
  - Auto-runs Wi-Fi PC discovery when a saved URL fails (with a `discovering` guard against duplicate sockets) and silently checks for updates once per connect screen visit (highlights `Update vX.Y.Z` in vermilion when newer).
  - Added a 2-second double-Back guard while connected so accidental edge-swipe back gestures don't kick you off the keyboard.

## [0.3.8] - 2026-12-29

### Added
- Multi-media send and automatic Windows clipboard copy (`input_win.py`, `server.py`, `static/app.js`, `MainActivity.kt`):
  - Uploaded files/photos/videos are copied together to the Windows clipboard as `CF_HDROP` via `POST /api/clipboard/files` so one `Ctrl+V` pastes them all into Explorer, WhatsApp, Telegram, Discord, etc.
  - Enabled explicit `EXTRA_ALLOW_MULTIPLE` and `clipData` multi-URI extraction in Android WebView's file picker so multi-select works reliably on Android.

## [0.3.7] - 2026-12-29

### Added
- True in-app OTA update on Android (`MainActivity.kt`, `AndroidManifest.xml`, `res/xml/file_paths.xml`): downloads the GitHub Release APK directly inside the app with live progress percentage, HTTPS host allowlist, 100 MB cap, SHA-256 verification, and launches the native Android package installer via `FileProvider` + `REQUEST_INSTALL_PACKAGES` (no Chrome).

## [0.3.6] - 2026-12-29

### Fixed
- Signed Android APKs with a persistent PKCS12 signing keystore stored in GitHub Actions Secrets (`android/app/build.gradle.kts`, `.github/workflows/build.yml`) instead of a random per-build debug key, fixing `App not installed as package conflicts with an existing package` on every future in-place APK update. Verified via `apksigner` in CI.

## [0.3.5] - 2026-12-29

### Fixed
- Fixed Windows OTA self-update relaunch crash (`Failed to load Python DLL ... _MEI...\python313.dll`) in `updater.py` by stripping `_MEIPASS2`/`_PYI_*` env vars, setting `PYINSTALLER_RESET_ENVIRONMENT=1`, and retrying `move /y` cleanly in the detached update batch helper.

## [0.3.4] - 2026-12-29

### Fixed
- Fixed Android QR scanner crash/immediate close (`AndroidManifest.xml`, `MainActivity.kt`, `android/app/build.gradle.kts`): switched `MainActivity` from `singleTask` to `singleTop` so `startActivityForResult` works reliably, requested runtime `CAMERA` permission before launching `CaptureActivity`, set `@style/zxing_CaptureTheme` and `stateAlwaysHidden`, pinned `com.google.zxing:core:3.5.3`, and wrapped `initiateScan()` in `try/catch` to display errors instead of force-closing.

## [0.3.3] - 2026-12-29

### Added
- Automatic LAN device detection with real device names:
  - PC server (`server.py`, `tray_win.py`) replies to UDP discovery probes (`TABKEYS_DISCOVER_V1` on port `8766`) with the PC's real hostname, HTTP port, and version.
  - Android app (`MainActivity.kt`) auto-discovers TabKeys PCs on Wi-Fi (with a `Find PC` button and one-tap `<PC Hostname> · <IP>` buttons) and passes the real Android hardware model (`Build.MANUFACTURER` + `Build.MODEL`) via `TabKeysDevice/` in the WebView user agent.
  - Web client (`static/app.js`) detects the real device name (or browser OS/form-factor) and sends it during `/api/pair`; Windows app (`tray_win.py`) displays connected device names and IPs live (`Connected: LAVA LT4901 (192.168.1.x)`).

## [0.3.2] - 2026-12-29

### Fixed
- Prevented multiple TabKeys instances from binding port `8765` simultaneously on Windows (`allow_reuse_address = sys.platform != "win32"` + `SO_EXCLUSIVEADDRUSE`), fixing pairing failures caused by older/duplicate instances silently hijacking requests with a different PIN. Added regression test `test_exclusive_port_bind_blocks_duplicate_server`.

## [0.3.1] - 2026-12-29

### Fixed
- Auto-hid the fullscreen button (`#btn-fullscreen`) inside Android WebView (`wv` UA), installed standalone PWAs, and browsers without `document.fullscreenEnabled`; added `.icon-btn[hidden]` CSS rule so `display: inline-flex` does not override `hidden`.

## [0.3.0] - 2026-12-29

### Added
- Major Windows desktop app upgrade (`tray_win.py`, `server.py`): native Windows 11 dark title bar (`DwmSetWindowAttribute`), per-monitor DPI awareness, live green/dim connection status dot in header, one-click `New` PIN rotation (revokes old sessions and redraws QR), in-app `Start TabKeys when I sign in to Windows` toggle (`HKCU\...\Run` + `--minimized`), and smooth button hover states.

## [0.2.2] - 2026-12-29

### Added
- Proper Windows installer (`installer.iss`, built in CI as `TabKeys-Setup-vX.Y.Z.exe`) with permanent install path (`%LOCALAPPDATA%\Programs\TabKeys`), Start Menu shortcut, optional Desktop & Startup shortcuts, and uninstaller.

## [0.2.1] - 2026-12-29

### Added
- Built-in offline QR code scanner in the Android app (`zxing-android-embedded:4.3.0`) with a primary **Scan QR Code** button on the connect screen, strict `http://`/`https://` URL validation, and instant auto-pair launch.

### Fixed
- Live connection status on both sides: tablet UI polls `/api/session` every 4s (pauses when hidden, handles `online`/`offline` events) to flip between green `Connected` and red `Offline`, and the Windows desktop app updates its status line every 2.5s using active session heartbeats (`Tablet connected` / `Waiting for tablet`).

## [0.2.0] - 2026-12-29

### Added
- OTA update support in both apps (`version.py`, `updater.py`, `tray_win.py`, `MainActivity.kt`): semver check against GitHub Releases latest, HTTPS GitHub host allowlist, 100 MB cap, SHA-256 verification and detached self-replace for frozen `TabKeys.exe`, and graceful private-repo fallback to the Releases page.

## [0.1.0] - 2026-12-29

### Added
- Initial TabKeys Windows server (`server.py`, `input_win.py`, `start.bat`) using Python stdlib and Win32 `SendInput`.
- Responsive tablet web UI (`static/`) with full 6-row keyboard, sticky/locked modifiers, Unicode text bar, trackpad with shortcuts, and numpad/media view.
- Unit and integration tests (`tests/test_tabkeys.py`) covering struct layout, Unicode encoding, pairing auth, rate limiting, and payload validation.
- Zero-dependency ISO/IEC 18004 QR code generator (`qr.py`) printing a scannable terminal QR on startup and serving a loopback-only `/host` SVG QR pairing page (auto-opened by `start.bat`).
- Bluetooth support: live `Bluetooth` / `Wi-Fi` / `USB Tethering` / `Hotspot` interface detection with guided Bluetooth PAN pairing on `/host`, plus optional stdlib `AF_BLUETOOTH` RFCOMM server (`bt_server.py`, `--bluetooth`).
- `Send` tab with Win32 Unicode clipboard copy/auto-paste (`POST /api/clipboard`, up to 50,000 chars) and streaming file/media upload (`POST /api/upload`, up to 200 MB per file) saving sanitized unique filenames into `received/`.
- PWA installability assets: generated `icon-192.png` and `icon-512.png`, updated `manifest.json` (`standalone`, maskable PNG icons), added pass-through `sw.js` with `Service-Worker-Allowed: /`, and registered it on secure contexts.
- Offline glide (swipe) typing (`static/words.js`, `static/glide.js`) with vermilion canvas trail, top-bar `Glide` toggle, smart spacing, capitalization, and 3-word alternate bar.

### Fixed
- Portrait keyboard layout in `static/style.css` so all keys (`PrtSc`, `Del`, `Bksp`, `\`, `Enter`, arrows) fit edge-to-edge without right-side clipping or horizontal scrolling, and tightened the keyboard panel around its rows instead of leaving an empty bordered box above them.
- Refined desktop/tablet landscape keyboard UI: exact ANSI 15u row widths, stacked half-height inverted-T `↑`/`↓` arrows, proportional keycap heights anchored cleanly at bottom above Android's gesture bar, and subtle keycap top highlights.
- MacBook Magic Keyboard UX: uppercase letter legends, bottom-aligned lowercase modifier labels (`fn`, `ctrl`, `alt/opt`, `win/cmd`, `tab`, `caps lock`, `shift`, `return`, `delete`), green `caps lock` LED indicator, blank spacebar, compact full-width F-row with on-keyboard `fn` toggle, crisp inline SVG arrows, and short 1px scissor-switch travel.
- Silenced harmless `ConnectionResetError` / `ConnectionAbortedError` / `BrokenPipeError` tracebacks on HTTP/1.1 keep-alive disconnects in `server.py`.
- Touch typing improvements: FIFO ordered `sendInput` queue, true multi-touch rollover (`pendingTaps` flush in press order so fast two-thumb typing never drops or swaps letters), floating key preview popup above pressed keys, subtle `F`/`J` home-row bars, and snappier key repeat (340ms delay / 48ms interval).
- Faster typing latency: enabled `TCP_NODELAY` on HTTP sockets and added coalescing `batch` input dispatch (`POST /api/input` `{"type": "batch", "actions": [...]}` capped at 32, no nested batches).
- Top bar polish: added inline TabKeys SVG logo mark next to wordmark, grouped `Text bar` / `Glide typing` / `Fn row` / `Vibration` / `Unlock stuck keys` into a matching `Options` dropdown menu with toggle switches, and replaced the `Exit` text label with a matching inline SVG disconnect icon.
- Added `Vibe` coding keyboard tab with prompt/dictation bar, 20 AI/editor shortcut keys, smart-paired coding symbols (`{}`, `[]`, `()`, `""`, `''`, `` `` `` auto-centering cursor), quick prompt chips, and bottom navigation strip.
- Live offline text suggestions as you type (reusing `TABKEYS_WORDS` and `#glide-bar`): completes remaining suffix + space in one action, tracks `Backspace` and word casing, and adds a `Suggestions` toggle in the `Options` menu.

### Fixed
- Populated hardware scan codes via `MapVirtualKeyW` and staged modifier chord timing in `input_win.py`, plus a 30ms settle delay after `set_clipboard_text` before `Ctrl+V`, so `Ctrl+C`/`Ctrl+V`/`Ctrl+X` and `Win+V` register reliably in Chromium, Electron, VS Code, and Windows shell.
- Fixed `Vibe` tab vertical overlap on short landscape tablets where `flex: 1; min-height: 0` compressed `.vibe-actions` under `.vibe-symbols`; changed to `flex: 0 0 auto` with compact `max-height: 620px` sizing.
- Eliminated UI lag during fast typing and gliding: removed expensive `box-shadow`/`background-color` transitions, simplified photorealistic keycap layers to crisp single gradients + hard skirts (dropped 64x blurred drop shadows & `text-shadow`), cached key rects & accent color to stop forced reflows, and throttled glide trail draws to `requestAnimationFrame`.

### Added
- Silent Windows system-tray app (`tray_win.py`), no-CMD launcher (`TabKeys.vbs`), Windows icon (`static/tabkeys.ico`), and PyInstaller build script (`build_exe.bat`), with frozen-path support in `server.py`.
- Minimal native Android fullscreen wrapper (`android/`) with `FLAG_KEEP_SCREEN_ON`, immersive sticky fullscreen, saved PC URL, and `Send`-tab file chooser support.
- GitHub Actions workflow (`.github/workflows/build.yml`) to build and upload both `TabKeys.exe` and `app-debug.apk` artifacts.

### Fixed
- Avoided slow PowerShell subprocess inside `ServerIntegrationTests` `/host` test (passed stub `lan_ips`) and dropped deprecated `android-actions/setup-android@v3` in favor of preinstalled `$ANDROID_HOME` `sdkmanager`.
- Added `CREATE_NO_WINDOW` to PowerShell network detection in `server.py` and single-instance window activation (`FindWindowW` + `WM_SHOW_TABKEYS`) in `tray_win.py` so re-launching `TabKeys.exe` brings the existing window forward instead of piling up background processes.
- Auto-hid the dedicated console window in `tray_win.py` when double-clicked directly via `python.exe` (uses `GetConsoleProcessList == 1` so existing terminals stay visible).
- Added `v*` tag trigger to `.github/workflows/build.yml` to publish versioned GitHub Releases (`TabKeys vX.Y.Z`) with auto-generated notes, and switched to the `v0` series (`v0.1.0`).

### Fixed
- Pairing screen on Android: added `interactive-widget=resizes-content`, top-anchored card when focused or on short heights so `Pair with PC` stays visible above the soft keyboard, updated helper copy, and auto-submitted on the 6th digit.

### Changed
- Replaced Chrome `/host` launch in `tray_win.py` with TabKeys' own native dark Windows window (`tkinter` + crisp vector QR canvas, interface switcher, `Copy PIN`, `Copy URL`, `Received Folder`, `Hide to Tray`, and `Quit`).
- Added `publish-release` job in `.github/workflows/build.yml` to automatically attach direct `TabKeys.exe` and `TabKeys.apk` downloads to the GitHub **Releases** (`latest`) page.

### Added
- `Smart pair cursor` toggle inside the `Options` menu (persisted in `localStorage`) to enable or disable automatic `ArrowLeft` cursor centering for paired coding symbols (`{}`, `[]`, `()`, `""`, `''`, `` `` ``) in the `Vibe` tab.
- `Photorealistic UI` toggle inside the `Options` menu (default off, persisted in `localStorage`) applying a pure-CSS brushed anodized aluminum deck, CNC-milled keyboard well, sculpted concave keycaps with subtle backlight sheen, tactile `F`/`J` ridges, glowing `caps lock` LED, and chamfered trackpad surface in both dark and light themes.
- Per-app profiles in the `Vibe` tab (`Cursor`, `Windsurf`, `Antigravity`, `Claude Code`, `VS Code / CLI`) with tailored shortcut grids and quick prompt / CLI slash-command chips persisted in `localStorage`.
