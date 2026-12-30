# rust

Native Windows desktop host for TabKeys (`TabKeys-rust`, crate `tabkeys` v0.7.25). Embeds the `../static` web frontend via `rust-embed` and serves it over local HTTP/WebSocket while injecting Win32 input.

## Entry Point & Modules

- `src/main.rs` — Binary entry point; resolves `TABKEYS_PORT`/`TABKEYS_PIN`, binds the server (or focuses an existing instance window), starts UDP discovery and optional Bluetooth RFCOMM, launches the HTTP thread, and opens the `eframe`/`egui` window (`--minimized` supported).
- `src/server.rs` — HTTP/WebSocket server (`tungstenite`), static asset embedding from `../static`, UDP LAN discovery (`DISCOVERY_PORT` 8766), clipboard sync, file upload handling (up to 200 MB into `received/`), and network interface detection.
- `src/auth.rs` — 6-digit PIN generation, constant-time comparison, per-IP failed-attempt rate limiting (5 failures / 60s), session tokens (max 16), and device name sanitization.
- `src/input_win.rs` — Key code lookup, `InputAction` schema/validation, and Win32 keyboard/mouse injection.
- `src/bt_server.rs` — Optional Windows Bluetooth Classic RFCOMM line-delimited JSON server (`AF_BTH`/`BTHPROTO_RFCOMM`); does not publish an SDP record, so clients connect by displayed MAC + channel.
- `src/ui.rs` — Fixed-size (625x392) `eframe`/`egui` desktop UI with QR code rendering, endpoint picker, guide/welcome overlays, autostart registry toggle, and OTA update states.
- `src/tray.rs` — Windows system-tray icon and popup menu (show, copy PIN, new PIN, open received folder, check update, quit).
- `src/updater.rs` — GitHub Releases OTA update checker/downloader restricted to HTTPS GitHub asset hosts (100 MB cap, SHA-256 digest support).
- `src/version.rs` — Shared constants (`APP_VERSION`, `GITHUB_REPO`, `RELEASES_API_URL`, `DEFAULT_PORT` 8765, `DISCOVERY_PORT` 8766, `DISCOVERY_MAGIC`, `COOKIE_NAME`).
- `build.rs` — Embeds `../static/tabkeys.ico` and Windows version metadata via `winresource`.
- `assets/cascadia-mono-700.ttf` — Monospace font bundled into the `egui` UI.

## Build & Run

From `rust/`:

```powershell
cargo build --release
```

Outputs `target\release\TabKeys-rust.exe` (`opt-level = "z"`, LTO, stripped, `panic = "abort"`).

Run directly with optional env vars:

```powershell
$env:TABKEYS_PORT = "8765"   # optional
$env:TABKEYS_PIN  = "123456" # optional 6-digit PIN
cargo run --release
```
