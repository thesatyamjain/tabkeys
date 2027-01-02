<p align="center">
  <img src="static/icon.svg" alt="TabKeys logo" width="84" />
</p>

<h1 align="center">TabKeys</h1>

<p align="center">
  <a href="https://github.com/thesatyamjain/tabkeys/releases/latest"><img src="https://img.shields.io/github/v/release/thesatyamjain/tabkeys?style=flat-square&color=e05a2b" alt="Latest Release" /></a>
  <a href="https://github.com/thesatyamjain/tabkeys/actions/workflows/build.yml"><img src="https://img.shields.io/github/actions/workflow/status/thesatyamjain/tabkeys/build.yml?style=flat-square&label=build" alt="Build Standalone Apps" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20%7C%20Android%207%2B-262420?style=flat-square" alt="Platform" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-4cd964?style=flat-square" alt="MIT License" /></a>
</p>

Turn any Android tablet or phone screen into a low-latency wireless keyboard, trackpad, numpad, and clipboard bridge for your Windows PC — over **USB-C tethering**, **PC Mobile Hotspot**, **Wi-Fi**, **Bluetooth HID** (works on the Windows lock screen), or **Bluetooth RFCOMM**.

---

## Downloads (`v0.7.43`)

Download from **[GitHub Releases](https://github.com/thesatyamjain/tabkeys/releases/latest)**:

| Asset | Size | Description |
|---|---|---|
| **`TabKeys-Setup-v0.7.43.exe`** | `4.05 MB` | **Recommended Windows installer** — native single-binary Rust host (`eframe`/`egui`), frameless window, direct Win32 tray, auto-start, silent SHA-256 OTA updates |
| **`TabKeys-v0.7.43.exe`** | `4.81 MB` | Portable native Rust Windows app (zero install, zero Python/WebView2) |
| **`TabKeys-v0.7.43.apk`** | `2.09 MB` | Signed release Android APK (adaptive icon, QR scanner, offline cached web UI, **Bluetooth HID Lock Screen**, Native Keyboard & RFCOMM, in-app OTA) |
| **`TabKeys-legacy-python-v0.7.43.exe`** | `12.70 MB` | Legacy portable Python fallback host (stdlib + Tkinter) |

---

## Quick Start

### Windows PC + Android (Normal Use)
1. Install and launch **`TabKeys-Setup-v0.7.41.exe`** on Windows.
2. Install **`TabKeys-v0.7.41.apk`** on your Android tablet or phone (or open the URL shown under the QR code in any browser on the same network).
3. Scan the QR code — or tap the detected PC and enter the 6-digit PIN shown on Windows (auto-pairs after digit 6).

### Windows Lock Screen PIN (Bluetooth HID)
1. Pair your tablet and PC once in **Windows Settings → Devices → Bluetooth & other devices**.
2. In TabKeys on Android, open the **Bluetooth** picker → select your PC → **`HID Keyboard (Lock Screen · No PIN)`**.
3. Wait for **`HID Lock-Screen Ready`**, then type your Windows PIN from the **Num** or **Keys** tab *(no PC app required)*.

---

## Supported Transports (Lowest Lag First)

TabKeys automatically sorts detected PC adapters in latency order (`USB > Hotspot > Wi-Fi > LAN > Bluetooth`):

| Rank | Transport | Typical Lag | Best For |
|---|---|---|---|
| **1** | **USB Tethering** | `~1–3 ms` | Desk setup — rock solid, zero interference, charges tablet (`usb` / `rndis` / `remote ndis` / `ncm`) |
| **2** | **PC Mobile Hotspot** | `~3–8 ms` | Direct Wi-Fi without router load |
| **3** | **Home Wi-Fi (5 GHz)** | `~5–15 ms` | Everyday wireless use |
| **4** | **Bluetooth HID** | `~8–20 ms` | Windows lock-screen PIN (Android 9+, composite HID keyboard + mouse) |
| **5** | **BT RFCOMM / Tethering** | `~15–40 ms` | Backup offline link |

---

## Key Features

- **Native Rust Windows Host (`rust/`):** Frameless two-zone warm-graphite UI (`WS_POPUP` + `WM_NCCALCSIZE`), custom taskbar icon, embedded `Cascadia Mono Bold` PIN font matching mobile identically, live per-transport latency hint, direct Win32 system tray (all actions work while hidden), first-launch **Welcome** screen, complete **in-app Guide**, and silent auto-restarting SHA-256 OTA updates.
- **Full 6-Row Keyboard & Vibe Coding Deck (`static/`):** Quick-action strip (`Undo`, `Copy`, `Cut`, `Paste`, `Select All`, `Alt+Tab`, `Desktop`, `Text`, `Fn row`), aligned `1120px` rail across all panels, quadratic Bézier glide-typing trail with glow and fingertip dot, offline word suggestions, `Cursor` / `Windsurf` / `Antigravity` / `Claude Code` / `VS Code / CLI` profiles, and red Exit button.
- **Android Companion (`android/`):** Signed release APK (`assembleRelease`), full-bleed warm-graphite adaptive icon (with Android 13+ monochrome layer), offline bundled `assets/web/`, native haptics bridge, **Bluetooth HID Lock Screen** mode, zero-WebView **Native Keyboard** mode, and in-app OTA updater.
- **Multi-Media Send & Clipboard:** Paste Unicode text up to `50,000` chars (with optional `Ctrl+V`) or upload multiple photos, videos, and files (up to `200 MB` each) straight into `received\` and Windows clipboard (`CF_HDROP`).

---

## Architecture

```text
Android / Tablet (APK or Browser)                  Windows PC (Rust main host / Python fallback)
├── Scan QR / UDP :8766 / TCP auto-detect  ─────►  HTTP/1.1 + WebSocket (/ws) on :8765
├── Hybrid WebView (bundled assets/web/)            ├── rust-embed static/ (incl. Cascadia Mono Bold)
│   ├── Keys, Trackpad, Numpad, Vibe, Send          ├── Constant-time 6-digit PIN + rate limiting
│   ├── Quadratic Bézier glide trail + haptics      ├── Win32 SendInput (scan codes + Unicode)
│   └── Welcome screen + complete in-app Guide      ├── CF_UNICODETEXT + CF_HDROP multi-file clipboard
└── NativeKeyboardActivity (zero WebView)           ├── Streaming 200 MB upload -> received\
    ├── Bluetooth HID (Lock Screen · no PC app)     ├── WinSock AF_BTH RFCOMM listener
    ├── Direct Bluetooth Classic RFCOMM ─────────►  ├── Win32 GetAdaptersAddresses (~9 ms scan)
    └── LAN HTTP fallback                           └── Win32 tray (works when hidden) + SHA-256 OTA
```

---

## Project Structure

```text
tabkeys/
├── .github/workflows/build.yml   # CI/CD: Rust host, Python fallback, signed Android release APK
├── android/                      # Android Kotlin app, Bluetooth HID & adaptive launcher icon
├── legacy-python/                # Legacy Python fallback host & helper scripts
├── rust/                         # Primary native Rust Windows host
├── static/                       # Shared Web UI (embedded by Rust & bundled by Android)
├── tests/                        # Automated Python unit & integration tests
├── .env.example                  # Optional environment variable placeholders
├── .gitattributes                # Line-ending normalization
├── .gitignore                    # Build, secret & runtime ignores
├── CHANGELOG.md                  # Full release history
├── installer.iss                 # Windows Inno Setup installer (Rust)
└── version.py                    # Shared version source read by CI & tests
```

---

## Development & Build

### Prerequisites
- **Rust host:** stable Rust toolchain (Windows target) + Inno Setup 6 (for installer)
- **Android APK:** JDK 17 + Android SDK 35 + Gradle 8.11+
- **Python tests / legacy host:** Python 3.10+ (pure stdlib)
- **Web JS check:** Node.js 18+

### Commands

```powershell
# Python unit & integration tests (16/16)
python -m unittest discover -s tests -v

# Web JS syntax check
node --check static/app.js
node --check static/glide.js

# Native Rust host tests & release binary
cd rust
cargo test
cargo build --release

# Windows installer (from repo root)
iscc /DMyAppVersion=0.7.41 installer.iss

# Android release APK
cd android
gradle assembleRelease
```

---

## Configuration

All environment variables are optional. See [`.env.example`](.env.example):

| Variable | Default | Description |
|---|---|---|
| `TABKEYS_PORT` | `8765` | HTTP/WebSocket server port |
| `TABKEYS_PIN` | random 6-digit | Override startup pairing PIN |
| `TABKEYS_GH_TOKEN` | empty | Optional GitHub API token for `legacy-python/updater.py` |

---

## Security

- **Authentication:** Constant-time 6-digit PIN verification, rate-limited (`5 attempts/min`), `SameSite=Strict` session cookie, `Origin` check, and CSP headers.
- **Updates:** HTTPS-only downloads restricted to GitHub release hosts with SHA-256 checksum verification before replacing binaries.
- **Uploads:** Filename sanitization and strict `200 MB` per-file upload cap; `allowBackup="false"` on Android.
- **Network Boundary:** Local HTTP/WebSocket traffic is unencrypted plain HTTP designed for trusted private LAN, hotspot, or USB tethering only. **Do not expose port `8765` to the internet or use on public Wi-Fi.**

### Code Signing Policy

- **Code Signing Policy:** Windows release binaries (`TabKeys-v*.exe`, `TabKeys-Setup-v*.exe`) are prepared for free code signing through [SignPath Foundation](https://signpath.org/) (pending approval). Activated in `.github/workflows/build.yml` once `SIGNPATH_ORGANIZATION_ID` and `SIGNPATH_API_TOKEN` are set (optional: `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`). Only tagged builds from GitHub-hosted runners are submitted.

---

## Troubleshooting

- **Can't connect / PC not detected:** Confirm both devices share the same network (or plug in USB tethering / enable PC Mobile Hotspot), then click **Refresh** on Windows.
- **Stuck modifier key (`Ctrl`/`Shift`/`Alt`/`Win`):** Open **Options → Unlock stuck keys** on the tablet.
- **Bluetooth HID shows `"blocked registration"`:** Some budget Android tablets disable `BluetoothHidDevice` in firmware. Use Windows' lock-screen **Accessibility → On-Screen Keyboard** with your mouse instead.
- **System tray icon hidden:** Check the `^` overflow arrow near the Windows clock; single left-click or right-click opens all tray actions even while hidden.

---

## Changelog

See [`CHANGELOG.md`](CHANGELOG.md) for the full release history.

## License

Released under the [MIT License](LICENSE).
