# TabKeys

Turn any Android tablet or phone screen into a low-latency wireless keyboard, trackpad, numpad, and clipboard bridge for your Windows PC — over **USB-C tethering**, **PC Mobile Hotspot**, **Wi-Fi**, **Bluetooth HID** (works on the Windows lock screen), or **direct Bluetooth RFCOMM**.

## Downloads (`v0.7.21` Latest)

| Asset | Size | Best for |
|---|---|---|
| **`TabKeys-Setup-v0.7.21.exe`** | `~4.0 MB` | **Recommended Windows installer** — native single-binary **Rust** host (`eframe`/`egui` GPU UI, frameless window, direct Win32 tray, silent auto-restarting SHA-256 OTA updates) |
| **`TabKeys-v0.7.21.exe`** | `~4.8 MB` | Portable native Rust Windows app (zero install, zero Python/WebView2) |
| **`TabKeys-legacy-python-v0.7.21.exe`** | `~12.7 MB` | Legacy portable Python fallback host (pure stdlib + Tkinter) |
| **`TabKeys-v0.7.21.apk`** | `~2.8 MB` | Android app (persistent signing key, in-app OTA updates, QR scanner, cached offline web UI, **Bluetooth HID Lock Screen**, **Native Keyboard** & **RFCOMM**) |

## Network Priority (Lowest Lag First)

| Rank | Transport | Typical Lag | Notes |
|---|---|---|---|
| **1** | **USB Tethering** | `~1–3 ms` | Rock solid desk setup (also charges tablet; detects `usb`/`rndis`/`remote ndis`/`ncm`) |
| **2** | **PC Mobile Hotspot** | `~3–8 ms` | Direct Wi-Fi, bypasses router load |
| **3** | **Home Wi-Fi (5 GHz)** | `~5–15 ms` | Everyday wireless use |
| **4** | **Bluetooth HID** | `~8–20 ms` | Lock-screen PIN mode (Android 9+, no PC app needed) |
| **5** | **BT RFCOMM / Tethering** | `~15–40 ms` | Backup offline link |

## Architecture

```text
Android / Tablet (APK or Browser)                  Windows PC (Rust main host / Python fallback)
├── Scan QR / UDP :8766 / TCP auto-detect  ─────►  HTTP/1.1 + WebSocket (/ws) on :8765
├── Hybrid WebView (cached assets/web/)             ├── rust-embed static/ (incl. Cascadia Mono Bold)
│   ├── Keys, Trackpad, Numpad, Vibe, Send          ├── Constant-time 6-digit PIN + rate limiting
│   ├── Quadratic Bézier glide trail + haptics      ├── Win32 SendInput (scan codes + Unicode)
│   └── Welcome screen + complete in-app Guide      ├── CF_UNICODETEXT + CF_HDROP multi-file clipboard
└── NativeKeyboardActivity (zero WebView)           ├── Streaming 200 MB upload -> received\
    ├── Bluetooth HID (Lock Screen · no PC app)     ├── WinSock AF_BTH RFCOMM listener
    ├── Direct Bluetooth Classic RFCOMM ─────────►  ├── Win32 GetAdaptersAddresses (~9 ms scan)
    └── LAN HTTP fallback                           └── Win32 tray (works when hidden) + SHA-256 OTA
```

## Key Features

- **Native Rust Windows host (`rust/`):** Frameless two-zone warm-graphite UI (`#181715` / `#141311`, `WS_POPUP` + `WM_NCCALCSIZE`), custom taskbar icon, embedded `Cascadia Mono Bold` PIN font, live per-transport latency hint, direct Win32 system tray (works even when hidden), first-launch **Welcome**, complete **Guide**, and silent auto-restarting SHA-256 OTA updates (no `cmd` console flash).
- **Full 6-row web keyboard & Vibe coding tab:** Quick-action strip (`Undo`/`Copy`/`Cut`/`Paste`/`Select All`/`Alt+Tab`/`Desktop` + `Text` & `Fn row` toggles), aligned `1120px` rail across all panels, quadratic Bézier glide trail with glow and head dot, `Cursor`/`Windsurf`/`Antigravity`/`Claude Code`/`VS Code / CLI` profiles, and red Exit button.
- **Lock Screen PIN via Bluetooth HID (`android/`):** Pair once in Windows Bluetooth settings, pick **HID Keyboard (Lock Screen · No PIN)** in TabKeys, and type your Windows PIN before sign-in.
- **Multi-media Send & Clipboard:** Paste Unicode text up to `50,000` chars or upload multiple photos/videos/files (up to `200 MB` each) straight into `received\` and Windows clipboard (`CF_HDROP`).
- **Security:** Constant-time PIN auth, 5 attempts/min rate limit, `SameSite=Strict` cookie + Origin check, CSP headers, safe `Connection: close` on unread `POST` bodies, HTTPS GitHub-only SHA-256 verified OTA updates, and sanitized upload paths.

## Project Structure

```text
tabkeys/
├── .github/workflows/   # CI/CD (Rust, Python fallback, signed Android APK)
├── android/             # Android Kotlin + Bluetooth HID + WebView APK
├── legacy-python/       # Legacy Python fallback host & helper scripts
├── rust/                # Primary native Rust Windows host
├── static/              # Shared Web UI (embedded by Rust & bundled by Android)
├── tests/               # Python unit & integration tests
├── .env.example         # Optional environment variable placeholders
├── CHANGELOG.md         # Release history
├── installer.iss        # Windows Inno Setup installer (Rust)
└── version.py           # Shared version read by CI & tests
```

## Development & Tests

```powershell
# Python fallback host tests (16/16)
python -m unittest discover -s tests -v

# Web JS syntax check
node --check static/app.js
node --check static/glide.js

# Rust host tests & release build
cd rust
cargo test
cargo build --release

# Android APK (requires JDK 17 + Android SDK 35)
cd android
gradle assembleDebug
```

## Optional Environment Variables

Copy `.env.example` if overriding defaults: `TABKEYS_PORT` (default `8765`), `TABKEYS_PIN` (6-digit override), `TABKEYS_GH_TOKEN` (optional GitHub API token for `updater.py`).

## Security Note

LAN HTTP/WebSocket traffic is unencrypted plain HTTP intended for trusted private home/office networks only. Do not expose port `8765` to the internet or use it on public Wi-Fi.
