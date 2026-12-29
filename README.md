# TabKeys

Turn any Android tablet or phone screen into a low-latency wireless keyboard, trackpad, numpad, and clipboard bridge for your Windows PC — over **Wi-Fi**, **Hotspot**, **USB-C tethering**, or **direct Bluetooth RFCOMM** (no router or tethering required).

## Downloads (`v0.7.0` Releases)

| Asset | Size | Best for |
|---|---|---|
| **`TabKeys-Setup-v0.7.8.exe`** | `~4.0 MB` | **Recommended Windows installer** — native single-binary **Rust** host (`eframe`/`egui` GPU UI, system tray, Bluetooth RFCOMM, instant Win32 adapter detection, auto-start, SHA-256 OTA updates) |
| **`TabKeys-v0.7.8.exe`** | `~4.8 MB` | Portable native Rust Windows app (zero install, zero Python/WebView2) |
| **`TabKeys-legacy-python-v0.7.8.exe`** | `~12.7 MB` | Legacy portable Python fallback host (pure stdlib + Tkinter) |
| **`TabKeys-v0.7.8.apk`** | `~2.8 MB` | Android app (persistent signing key, in-app OTA updates, QR scanner, cached offline web UI, **Native Keyboard** & **Bluetooth RFCOMM** modes) |

## Architecture

```text
Android / Tablet (APK or Browser)                  Windows PC (Rust main host / Python fallback)
├── Scan QR / UDP :8766 / TCP auto-detect  ─────►  HTTP/1.1 + WebSocket (/ws) on :8765
├── Hybrid WebView (cached assets/web/)             ├── rust-embed static/ (incl. Cascadia Mono Bold)
│   ├── Keys, Trackpad, Numpad, Vibe, Send          ├── Constant-time 6-digit PIN + rate limiting
│   ├── Native haptics bridge (TabKeysNative)       ├── Win32 SendInput (scan codes + Unicode)
│   └── Silent WS auto-reconnect + wake resume      ├── CF_UNICODETEXT + CF_HDROP multi-file clipboard
└── NativeKeyboardActivity (zero WebView)           ├── Streaming 200 MB upload -> received\
    ├── Direct Bluetooth Classic RFCOMM ─────────►  ├── WinSock AF_BTH RFCOMM listener (no tethering)
    └── LAN HTTP fallback                           ├── Win32 GetAdaptersAddresses (~9 ms scan)
                                                    └── System tray (live tooltip) + SHA-256 OTA
```

## Key Features

- **Native Rust Windows host (`rust/`):** Horizontal two-zone matte warm-graphite UI (`#181715` / `#141311`), seamless dark Win11 title bar, embedded `Cascadia Mono Bold` PIN font (matches mobile identically), USB-first endpoint priority (`USB > Bluetooth > Wi-Fi > Hotspot > LAN`), live tray tooltip, embedded `.ico`, and silent Inno Setup installer.
- **Full 6-row web keyboard & Vibe coding tab:** MacBook-style legends, sticky/locked modifiers, offline glide typing, live text suggestions, `Cursor` / `Windsurf` / `Antigravity` / `Claude Code` / `VS Code / CLI` profiles, smart-paired coding symbols, and `Options` toggles.
- **Zero-WebView Native Keyboard & Direct Bluetooth RFCOMM (`android/`):** Tap **Bluetooth RFCOMM** (pick paired PC + printed channel + 6-digit PIN) for tethering-free Bluetooth typing, or **Native Keyboard** over LAN for minimal RAM and instant open.
- **Multi-media Send & Clipboard:** Paste Unicode text up to `50,000` chars (with optional `Ctrl+V`) or upload multiple photos/videos/files (up to `200 MB` each) straight into `received\` and Windows clipboard (`CF_HDROP`).
- **Cached offline UI & smooth reconnect:** Web UI assets are bundled inside `assets/web/` at build time for instant load; WebSocket silently reconnects on Wi-Fi blips and wake from sleep while releasing stuck modifiers.
- **Security:** Constant-time PIN auth, 5 attempts/min rate limit, `SameSite=Strict` cookie + Origin check, CSP headers, safe `Connection: close` on unread `POST` bodies, HTTPS GitHub-only SHA-256 verified OTA updates, and sanitized upload paths.

## Development & Tests

```powershell
# Python fallback host tests (16/16)
python -m unittest discover -s tests -v

# Rust host tests & release build
cd rust
cargo test
cargo build --release

# Android APK (requires JDK 17 + Android SDK 35)
cd android
gradle assembleDebug
```

## Security Note

LAN HTTP/WebSocket traffic is unencrypted plain HTTP intended for trusted private home/office networks only. Do not expose port `8765` to the internet or use it on public Wi-Fi.
