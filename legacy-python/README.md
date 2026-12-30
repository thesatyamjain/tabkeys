# legacy-python

Pure-stdlib legacy Python implementation of the TabKeys Windows host. Kept alongside the Rust rewrite and still imported directly by `tests/test_tabkeys.py`.

## Key Modules

- `server.py` — Threaded local HTTP/WebSocket server serving `../static`, handling PIN auth, rate limiting, clipboard sync, file uploads (up to 200 MB), and input dispatch.
- `tray_win.py` — Native Windows `tkinter` desktop window and Win32 system-tray controller (show, copy PIN, new PIN, open received folder, check update, quit).
- `input_win.py` — Pure-stdlib Win32 `SendInput` keyboard and mouse injector with `KEY_MAP`, `MODIFIER_MAP`, `MOUSE_BUTTONS`, and a `dry_run` mode for tests.
- `bt_server.py` — Optional Bluetooth Classic RFCOMM line-delimited JSON server using stdlib `AF_BLUETOOTH` (no Windows SDP record).
- `qr.py` — Zero-dependency ISO/IEC 18004 QR code generator (Byte mode, EC Level L, Versions 1-5, up to 106 UTF-8 bytes).
- `ws_util.py` — Minimal RFC 6455 WebSocket handshake (`accept_key`) and frame encoder/decoder.
- `updater.py` — Zero-dependency GitHub Releases OTA update checker/downloader (HTTPS GitHub hosts only, 100 MB cap).

## Launch & Packaging Scripts

- `start.bat` — Runs `python server.py --open-host --bluetooth`.
- `TabKeys.vbs` — Launches `pythonw.exe tray_win.py` hidden without a console window.
- `build_exe.bat` — Upgrades PyInstaller and packages `tray_win.py` (with `../static` and `../static/tabkeys.ico`) into `dist\TabKeys.exe`.
