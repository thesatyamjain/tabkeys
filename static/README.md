# static

Zero-build tablet web UI and PWA frontend for TabKeys. Served directly by the PC hosts (`rust/src/server.rs` via `rust-embed`, `legacy-python/server.py` from disk) and copied into the Android APK at build time by `android/app/build.gradle.kts` (`syncWebAssets`).

## Files

- `index.html` — Entry page containing the 6-digit PIN pairing screen, keypad, and keyboard deck markup.
- `app.js` — Client state (`sessionStorage` token, `localStorage` preferences for F-row, haptics, glide typing, suggestions, auto-pair, photo button, and vibe profile), pairing flow, key/modifier repeat handling, and PC transport logic.
- `style.css` — Dark-themed tablet deck and pairing UI styles.
- `glide.js` — Dependency-free geometric glide-typing path matcher (`SAMPLES = 24`).
- `words.js` — Frequency-ordered English wordlist used by `glide.js`.
- `manifest.json` — Standalone/fullscreen landscape PWA manifest.
- `sw.js` — Minimal pass-through service worker for PWA installability (never caches API responses or pairing state).
- `icon.svg`, `icon-192.png`, `icon-512.png`, `tabkeys.ico` — App and Windows executable/tray icons (`tabkeys.ico` is embedded by `rust/build.rs` and `legacy-python/build_exe.bat`).
- `fonts/cascadia-mono-700.woff2`, `fonts/cascadia-mono-OFL.txt` — Self-hosted monospace font and its OFL license.

No separate build step or package manager is required; edits take effect on reload (or after rebuilding the Rust/Android hosts).
