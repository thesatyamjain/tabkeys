# tests

Unit and integration test suite using Python's built-in `unittest` module. Imports directly from the repo root and `legacy-python/` (`input_win`, `qr`, `server`, `updater`, `ws_util`).

## File

- `test_tabkeys.py` — Organized into three test classes:
  - `InputUnitTests` — Win32 `INPUT` struct size (40 bytes on 64-bit, 28 on 32-bit), UTF-16 surrogate pair encoding, and `dry_run` key/modifier sequences.
  - `QrUnitTests` — ISO/IEC 18004 format bits, QR matrix round-trip and Reed-Solomon syndrome checks (Versions 1-5), loopback host guard, updater version parsing and URL allowlist, and network interface classification / Bluetooth host page checks.
  - `ServerIntegrationTests` — Auth validation and rate limiting, pairing input bounds and unpair flow, keepalive after unpair, PIN rotation revoking sessions and resetting failures, exclusive port binding, device name tracking and UDP discovery, clipboard and file upload, and WebSocket transport + PIN rotation kick.

## Run

From the repository root:

```powershell
python -m unittest discover -s tests
```

Or run the file directly:

```powershell
python tests\test_tabkeys.py
```
