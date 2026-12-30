"""Optional Bluetooth Classic RFCOMM listener using Python stdlib AF_BLUETOOTH.

shortcut: does not register a Windows SDP record (WSASetService); clients connect
directly by the printed adapter MAC + RFCOMM channel. For browser-only tablet
use with zero app install, use Bluetooth Tethering (PAN) via the /host QR page.
"""

from __future__ import annotations

import json
import socket
import threading
from typing import Callable

MAX_LINE_BYTES = 4096
BT_PORT_ANY = 0xFFFFFFFF  # Windows Winsock BT_PORT_ANY


class BluetoothRfcommServer:
    """Line-delimited JSON input server over Bluetooth Classic RFCOMM."""

    def __init__(
        self,
        auth_state,
        validate_fn: Callable[[object], dict],
        dispatch_fn: Callable[[dict], None],
        release_all_fn: Callable[[], None],
        channel: int = BT_PORT_ANY,
    ) -> None:
        if not hasattr(socket, "AF_BLUETOOTH") or not hasattr(socket, "BTPROTO_RFCOMM"):
            raise OSError("This Python build does not support AF_BLUETOOTH RFCOMM.")
        self.auth = auth_state
        self.validate = validate_fn
        self.dispatch = dispatch_fn
        self.release_all = release_all_fn
        self._stop = threading.Event()
        self._sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
        self._sock.bind(("00:00:00:00:00:00", channel))
        self._sock.listen(4)
        self._sock.settimeout(1.0)
        self.address, self.channel = self._sock.getsockname()[:2]
        self._thread = threading.Thread(target=self._accept_loop, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        try:
            self._sock.close()
        except OSError:
            pass
        self._thread.join(timeout=2.0)

    def _accept_loop(self) -> None:
        while not self._stop.is_set():
            try:
                conn, peer = self._sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            threading.Thread(target=self._handle_client, args=(conn, peer), daemon=True).start()

    def _send(self, conn: socket.socket, obj: dict) -> None:
        conn.sendall((json.dumps(obj) + "\n").encode("utf-8"))

    def _handle_client(self, conn: socket.socket, peer: tuple) -> None:
        peer_id = f"bt:{peer[0]}" if peer else "bt:unknown"
        conn.settimeout(300.0)
        token: str | None = None
        buf = bytearray()
        try:
            while not self._stop.is_set():
                chunk = conn.recv(1024)
                if not chunk:
                    break
                buf.extend(chunk)
                if len(buf) > MAX_LINE_BYTES and b"\n" not in buf:
                    self._send(conn, {"ok": False, "error": "Line too large"})
                    break
                while b"\n" in buf:
                    raw_line, _, rest = buf.partition(b"\n")
                    buf = bytearray(rest)
                    if len(raw_line) > MAX_LINE_BYTES:
                        self._send(conn, {"ok": False, "error": "Line too large"})
                        continue
                    line = raw_line.strip()
                    if not line:
                        continue
                    try:
                        payload = json.loads(line.decode("utf-8"))
                    except (UnicodeDecodeError, json.JSONDecodeError):
                        self._send(conn, {"ok": False, "error": "Invalid JSON"})
                        continue
                    if not isinstance(payload, dict):
                        self._send(conn, {"ok": False, "error": "Expected JSON object"})
                        continue

                    if token is None:
                        pin = payload.get("pin")
                        if not isinstance(pin, str) or not (len(pin) == 6 and pin.isascii() and pin.isdigit()):
                            self._send(conn, {"ok": False, "error": "Pair first with 6-digit pin"})
                            continue
                        new_tok, retry = self.auth.try_pair(peer_id, pin)
                        if retry:
                            self._send(conn, {"ok": False, "error": f"Rate limited. Retry in {retry}s."})
                            continue
                        if not new_tok:
                            self._send(conn, {"ok": False, "error": "Incorrect PIN"})
                            continue
                        token = new_tok
                        self._send(conn, {"ok": True, "paired": True})
                        continue

                    if not self.auth.is_valid_token(token):
                        token = None
                        self._send(conn, {"ok": False, "error": "Session ended"})
                        continue

                    if payload.get("type") == "unpair":
                        self.release_all()
                        self.auth.revoke(token)
                        token = None
                        self._send(conn, {"ok": True})
                        break

                    try:
                        action = self.validate(payload)
                        self.dispatch(action)
                        self._send(conn, {"ok": True})
                    except ValueError as exc:
                        self._send(conn, {"ok": False, "error": str(exc)})
                    except OSError as exc:
                        self._send(conn, {"ok": False, "error": str(exc)})
        except OSError:
            pass
        finally:
            if token:
                self.release_all()
                self.auth.revoke(token)
            try:
                conn.close()
            except OSError:
                pass
