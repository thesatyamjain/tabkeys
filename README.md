# TabKeys

Turn any tablet screen (Android, iPad, or Windows tablet) into a wireless keyboard, numpad, and trackpad for your Windows PC. Zero tablet app install, zero Python dependencies.

## Features

- **Full 6-row desktop keyboard**: `Esc`, `F1–F12`, `PrtSc`, `Delete`, punctuation, modifiers, and arrows. Toggle the `Fn` row for compact screens.
- **Glide (swipe) typing**: Slide across letters (`a`–`z`) to type English words offline with a vermilion gesture trail, smart spacing, `Shift`/`Caps` capitalization, and a 3-word suggestion bar to swap alternates. Toggle with **Glide**.
- **Sticky & locked modifiers**: Tap `Ctrl`/`Shift`/`Alt`/`Win` once to arm for the next key; double-tap to hold/lock until tapped again. Includes an `Unlock` safety button and auto-release when the tab hides.
- **Trackpad & shortcuts**: Drag to move, tap for left-click, 2-finger tap for right-click, 2-finger drag to scroll, plus `Undo`/`Copy`/`Cut`/`Paste`/`Alt+Tab`/`Desktop`/`Task Mgr`.
- **Vibe coding tab**: Dedicated profiles for **Cursor**, **Windsurf**, **Antigravity**, **Claude Code**, and **VS Code / CLI** (tailored shortcuts and quick prompt/slash-command chips, remembered in `localStorage`), prompt/dictation box, smart auto-centered coding pairs (`{}`, `[]`, `()`, `""`, `''`, `` `` ``), and compact nav strip.
- **Numpad & media controls**: Dedicated calculator numpad, navigation cluster (`Ins`/`Home`/`PgUp`/`Del`/`End`/`PgDn`), arrows, and volume/media keys.
- **Text / dictation bar**: Use your tablet's native keyboard or voice dictation and send Unicode text directly to Windows.
- **Send tab (clipboard & media)**: Paste long text (up to 50,000 chars) straight to your Windows clipboard with optional auto-paste (`Ctrl+V`), and upload photos, videos, or files (up to 200 MB each) into `received\`.
- **Security**: Random 6-digit pairing PIN per launch, constant-time token checks, per-IP rate limiting (5 failed tries/min), `SameSite=Strict` cookie + origin validation, strict payload limits, and CSP headers.

## Standalone Apps (No CMD / No Chrome)

- **Windows installer (`TabKeys-Setup-vX.Y.Z.exe`):** Installs into `%LOCALAPPDATA%\Programs\TabKeys` (one permanent path so Windows Firewall remembers it), adds Start Menu shortcut, optional Desktop & Startup shortcuts, and a clean uninstaller.
- **Windows silent tray app (works right now):** Double-click `TabKeys.vbs` (runs `tray_win.py` with `pythonw.exe`, zero CMD window). Right-click the tray icon to open the QR pairing page, copy the PIN, open `received\`, or quit.
- **Standalone `TabKeys.exe` (local build):** Run `build_exe.bat` (installs PyInstaller and outputs `dist\TabKeys.exe`).
- **Native Android APK (`android/`):** Fullscreen WebView shell with `FLAG_KEEP_SCREEN_ON` (screen stays awake automatically), immersive sticky fullscreen, no Chrome bar, and file/media upload support.
- **Automated cloud builds (GitHub Actions):** Push a `v*` tag (e.g., `v0.2.0`) to publish **`TabKeys-vX.Y.Z.exe`** and **`TabKeys-vX.Y.Z.apk`** directly on GitHub **Releases**.
- **OTA updates:** Both apps include an **Update / Check for Update** button checking `releases/latest` (SHA-256 verified self-replace for frozen `TabKeys.exe`, browser fallback for private repos). Note: set `TABKEYS_GH_TOKEN` on Windows to check private repos directly without opening a browser.

## Quick Start (Console)

1. Double-click `start.bat` (or run `python server.py --open-host` in this folder).
2. If Windows Firewall prompts for Python, allow it on **Private networks**.
3. Scan the **QR code** shown in the terminal or on the local `http://127.0.0.1:8765/host` page with your tablet camera (same Wi-Fi) — it opens and pairs automatically.
4. Optional: tap the fullscreen icon in the top bar, or **Install / Add to Home Screen** on your tablet.
   - Note: Android Chrome requires a secure origin for full **Install** (not plain `http://<ip>`). Either tap **Create shortcut**, or in Chrome open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, add `http://192.168.1.42:8765`, enable it, and relaunch Chrome to unlock full standalone **Install**.

## Options

```powershell
python server.py --port 8765
python server.py --open-host --bluetooth
```

- `--open-host`: Automatically opens the local `/host` QR pairing page (live-detects `Wi-Fi`, `Bluetooth`, `USB Tethering`, and `Hotspot` addresses on Refresh).
- `--bluetooth`: Also starts an optional stdlib Bluetooth Classic RFCOMM listener (`bt_server.py`) using the same 6-digit PIN and input validation (note: no Windows SDP record is registered; clients connect by printed MAC + channel).
- `TABKEYS_PIN=123456`: Override the random 6-digit PIN for the session.
- `TABKEYS_DRY_RUN=1`: Log actions without injecting real OS keystrokes.

## Bluetooth (No Wi-Fi Needed)

Use **Bluetooth tethering (PAN)** directly with your tablet's browser (zero tablet app install):

1. Pair your tablet with your Windows PC in **Bluetooth & devices**.
2. On your tablet, turn on **Bluetooth tethering** (Settings → Hotspot & tethering).
3. On Windows, open **Devices and Printers** → right-click your tablet → **Connect using → Access point**.
4. Click **Refresh** on `http://127.0.0.1:8765/host` and scan the **Bluetooth** QR card.

## Tests

```powershell
python -m unittest discover -s tests -v
```

## Security Note

TabKeys serves plain HTTP over your local Wi-Fi network. Use it only on a trusted home/private network (never expose the port to the internet or use on public Wi-Fi).
