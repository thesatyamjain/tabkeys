"""Tests for TabKeys input encoding, Win32 struct layout, validation, and HTTP security."""

from __future__ import annotations

import ctypes
import http.client
import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "legacy-python"))

import input_win  # noqa: E402
import qr  # noqa: E402
import server  # noqa: E402
import updater  # noqa: E402
import ws_util  # noqa: E402


class InputUnitTests(unittest.TestCase):
    def test_win32_input_struct_size_on_64bit(self) -> None:
        if ctypes.sizeof(ctypes.c_void_p) == 8:
            self.assertEqual(ctypes.sizeof(input_win.INPUT), 40)
        else:
            self.assertEqual(ctypes.sizeof(input_win.INPUT), 28)

    def test_unicode_surrogate_encoding(self) -> None:
        units = input_win.encode_unicode_units("Hi € 🚀")
        self.assertEqual(
            bytes(b for u in units for b in u.to_bytes(2, "little")).decode("utf-16-le"),
            "Hi € 🚀",
        )
        # Rocket emoji occupies 2 UTF-16 code units.
        self.assertEqual(len(units), len("Hi € ") + 2)

    def test_dry_run_key_and_modifier_sequence(self) -> None:
        ctrl = input_win.InputController(dry_run=True)
        ctrl.set_modifier("ctrl", True)
        ctrl.tap_key("C", mods=["ctrl", "shift"])
        ctrl.release_all()
        self.assertEqual(
            ctrl.recorded,
            [
                ("mod", "ctrl", True),
                ("key", "C", ("ctrl", "shift")),
                ("release_all",),
            ],
        )


class QrUnitTests(unittest.TestCase):
    def test_format_bits_spec_vector(self) -> None:
        # ISO/IEC 18004 EC Level L (01), mask 0 -> 0x77C4
        self.assertEqual(qr.format_bits(0), 0x77C4)

    def test_qr_roundtrip_and_rs_syndromes(self) -> None:
        samples = [
            ("http://a/?p=1", 1),
            ("http://192.168.1.42/?pin=482910", 2),
            ("http://192.168.1.42:8765/?pin=482910", 3),
            ("http://192.168.100.100:8765/?pin=482910&extra=" + "x" * 20, 4),
            ("http://example.local:8765/?pin=482910&pad=" + "y" * 55, 5),
        ]
        for text, expected_v in samples:
            mat = qr.make_qr_matrix(text)
            size = len(mat)
            self.assertEqual(size, 17 + 4 * expected_v)
            self.assertEqual(mat[4 * expected_v + 9][8], 1)

            # Extract format info from both redundant copies
            fmt1 = 0
            for i in range(6):
                fmt1 = (fmt1 << 1) | mat[8][i]
            fmt1 = (fmt1 << 1) | mat[8][7]
            fmt1 = (fmt1 << 1) | mat[8][8]
            fmt1 = (fmt1 << 1) | mat[7][8]
            for i in range(6):
                fmt1 = (fmt1 << 1) | mat[5 - i][8]

            fmt2 = 0
            for i in range(7):
                fmt2 = (fmt2 << 1) | mat[size - 1 - i][8]
            for i in range(8):
                fmt2 = (fmt2 << 1) | mat[8][size - 8 + i]

            self.assertEqual(fmt1, fmt2, f"Format strips mismatch for v{expected_v}")
            mask = ((fmt1 ^ 0x5412) >> 10) & 0b111
            self.assertEqual(fmt1, qr.format_bits(mask))

            # Unmask zigzag data/EC codewords
            _, reserved = qr._base_matrix(expected_v)
            bits: list[int] = []
            col = size - 1
            upward = True
            while col > 0:
                if col == 6:
                    col -= 1
                rows = range(size - 1, -1, -1) if upward else range(size)
                for r in rows:
                    for c in (col, col - 1):
                        if not reserved[r][c]:
                            b = mat[r][c] ^ (1 if qr._mask_bit(mask, r, c) else 0)
                            bits.append(b)
                col -= 2
                upward = not upward

            total_cw, ec_len, data_len, _, _ = qr._VERSIONS[expected_v]
            cws = []
            for i in range(total_cw):
                byte = 0
                for b in bits[i * 8 : i * 8 + 8]:
                    byte = (byte << 1) | b
                cws.append(byte)

            # Every Reed-Solomon syndrome must be zero
            for i in range(ec_len):
                root = qr._EXP[i]
                acc = 0
                for cw in cws:
                    acc = qr._gf_mul(acc, root) ^ cw
                self.assertEqual(acc, 0, f"Non-zero RS syndrome {i} for v{expected_v}")

            # Decode Byte mode header + payload
            data_bits = [(cw >> b) & 1 for cw in cws[:data_len] for b in range(7, -1, -1)]
            mode = int("".join(str(b) for b in data_bits[:4]), 2)
            self.assertEqual(mode, 0b0100)
            length = int("".join(str(b) for b in data_bits[4:12]), 2)
            decoded = bytes(
                int("".join(str(b) for b in data_bits[12 + i * 8 : 20 + i * 8]), 2)
                for i in range(length)
            ).decode("utf-8")
            self.assertEqual(decoded, text)

    def test_host_loopback_guard(self) -> None:
        self.assertTrue(server._is_loopback("127.0.0.1"))
        self.assertTrue(server._is_loopback("::1"))
        self.assertTrue(server._is_loopback("::ffff:127.0.0.1"))
        self.assertFalse(server._is_loopback("192.168.1.42"))

    def test_updater_version_and_url_guard(self) -> None:
        self.assertEqual(updater.parse_version("v0.2.0"), (0, 2, 0))
        self.assertEqual(updater.parse_version("1.10.3"), (1, 10, 3))
        self.assertEqual(updater.parse_version("invalid"), (0, 0, 0))
        self.assertTrue(updater.is_newer("v0.2.1", "0.2.0"))
        self.assertTrue(updater.is_newer("v0.10.0", "0.9.9"))
        self.assertFalse(updater.is_newer("v0.2.0", "0.2.0"))
        self.assertFalse(updater.is_newer("v0.1.9", "0.2.0"))
        self.assertTrue(updater.is_allowed_download_url("https://github.com/thesatyamjain/tabkeys/releases/download/v0.2.0/TabKeys-v0.2.0.exe"))
        self.assertTrue(updater.is_allowed_download_url("https://objects.githubusercontent.com/x/y"))
        self.assertFalse(updater.is_allowed_download_url("http://github.com/thesatyamjain/tabkeys/releases/latest"))
        self.assertFalse(updater.is_allowed_download_url("https://evil.example/TabKeys.exe"))
        clean = updater.build_clean_relaunch_env(
            {"PATH": "C:\\Windows", "_MEIPASS2": "C:\\Temp\\_MEI1", "_PYI_APPLICATION_HOME_DIR": "C:\\Temp\\_MEI1"}
        )
        self.assertNotIn("_MEIPASS2", clean)
        self.assertNotIn("_PYI_APPLICATION_HOME_DIR", clean)
        self.assertEqual(clean.get("PYINSTALLER_RESET_ENVIRONMENT"), "1")
        self.assertEqual(clean.get("PATH"), "C:\\Windows")

    def test_interface_classification_and_bt_host_page(self) -> None:
        self.assertEqual(
            server._classify_interface("Bluetooth Network Connection 2", "Bluetooth Device (Personal Area Network) #2", "192.168.44.10"),
            "Bluetooth",
        )
        self.assertEqual(
            server._classify_interface("Wi-Fi", "Realtek RTL8188EU Wireless LAN", "192.168.1.42"),
            "Wi-Fi",
        )
        self.assertEqual(
            server._classify_interface("Local Area Connection* 10", "Microsoft Wi-Fi Direct Virtual Adapter", "192.168.137.1"),
            "Hotspot",
        )
        self.assertEqual(
            server._classify_interface("Ethernet 3", "Remote NDIS based Internet Sharing Device", "192.168.42.129"),
            "USB Tethering",
        )
        html = server.render_host_page(
            [{"ip": "192.168.44.10", "label": "Bluetooth", "iface": "BT"}],
            8765,
            "482910",
            bt_present=True,
            bt_connected=True,
            bt_info=("00:1A:7D:DA:71:15", 5),
        ).decode("utf-8")
        self.assertIn("card-bt", html)
        self.assertIn("Bluetooth tethering is connected", html)
        self.assertIn("00:1A:7D:DA:71:15", html)


class ServerIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.pin = "482910"
        self.tmpdir = tempfile.TemporaryDirectory()
        self.received_dir = Path(self.tmpdir.name) / "received"
        self.controller = input_win.InputController(dry_run=True)
        self.httpd = server.TabKeysServer(
            ("127.0.0.1", 0),
            self.pin,
            self.controller,
            lan_ips=["192.168.1.42"],
            received_dir=self.received_dir,
        )
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)
        self.tmpdir.cleanup()

    def _request(
        self,
        method: str,
        path: str,
        body: object | None = None,
        headers: dict[str, str] | None = None,
        raw_body: bytes | None = None,
    ) -> tuple[int, dict, dict]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        hdrs = dict(headers or {})
        payload = None
        if raw_body is not None:
            payload = raw_body
            hdrs.setdefault("Content-Type", "application/json")
        elif body is not None:
            payload = json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        conn.request(method, path, body=payload, headers=hdrs)
        resp = conn.getresponse()
        data = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        conn.close()
        try:
            parsed = json.loads(data.decode("utf-8"))
        except Exception:
            parsed = {"raw": data.decode("utf-8", errors="replace")}
        return resp.status, parsed, resp_headers

    def test_auth_validation_and_rate_limit(self) -> None:
        # Unauthenticated input rejected.
        status, _, _ = self._request("POST", "/api/input", {"type": "key", "code": "Enter"})
        self.assertEqual(status, 401)

        # Cross-origin POST rejected.
        status, _, _ = self._request(
            "POST",
            "/api/pair",
            {"pin": self.pin},
            headers={"Origin": "https://evil.example"},
        )
        self.assertEqual(status, 403)

        # Five wrong PINs trigger rate limit on the 6th.
        for _ in range(5):
            status, _, _ = self._request("POST", "/api/pair", {"pin": "000000"})
            self.assertEqual(status, 401)
        status, _, hdrs = self._request("POST", "/api/pair", {"pin": self.pin})
        self.assertEqual(status, 429)
        self.assertIn("retry-after", hdrs)

    def test_pair_input_bounds_and_unpair(self) -> None:
        status, data, hdrs = self._request("POST", "/api/pair", {"pin": self.pin})
        self.assertEqual(status, 200)
        token = data["token"]
        self.assertIn("httponly", hdrs.get("set-cookie", "").lower())
        auth = {"X-TabKeys-Token": token}

        # Valid actions succeed and reach controller.
        for payload in (
            {"type": "key", "code": "A", "mods": ["ctrl"]},
            {"type": "mod", "code": "alt", "down": True},
            {"type": "text", "text": "Hello tab!"},
            {"type": "mouse_move", "dx": 15, "dy": -10},
            {"type": "mouse_click", "button": "left"},
            {"type": "mouse_scroll", "dy": 120},
            {"type": "release_all"},
            {"type": "batch", "actions": [{"type": "key", "code": "H"}, {"type": "key", "code": "I"}]},
        ):
            st, body, _ = self._request("POST", "/api/input", payload, headers=auth)
            self.assertEqual(st, 200, f"Failed for {payload}: {body}")

        self.assertEqual(len(self.controller.recorded), 9)

        # Out-of-bounds and malformed payloads rejected.
        for bad in (
            {"type": "key", "code": "NotAKey"},
            {"type": "key", "code": "A", "mods": ["bogus"]},
            {"type": "mod", "code": "ctrl", "down": "yes"},
            {"type": "text", "text": ""},
            {"type": "text", "text": "x" * 201},
            {"type": "mouse_move", "dx": 999, "dy": 0},
            {"type": "mouse_move", "dx": True, "dy": 0},
            {"type": "mouse_click", "button": "side"},
            {"type": "mouse_scroll", "dy": 5000},
            {"type": "batch", "actions": []},
            {"type": "batch", "actions": [{"type": "key", "code": "A"}] * 33},
            {"type": "batch", "actions": [{"type": "batch", "actions": [{"type": "key", "code": "A"}]}]},
            {"type": "shell", "cmd": "whoami"},
        ):
            st, _, _ = self._request("POST", "/api/input", bad, headers=auth)
            self.assertEqual(st, 400, f"Should reject {bad}")

        # Oversized body rejected.
        st, _, _ = self._request("POST", "/api/input", raw_body=b"{" + b"a" * 5000 + b"}", headers=auth)
        self.assertEqual(st, 413)

        # Static path traversal rejected.
        st, _, _ = self._request("GET", "/../server.py")
        self.assertEqual(st, 404)

        # PWA assets served cleanly
        st, _, hdrs = self._request("GET", "/sw.js")
        self.assertEqual(st, 200)
        self.assertEqual(hdrs.get("service-worker-allowed"), "/")
        for icon in ("/icon-192.png", "/icon-512.png"):
            st, _, hdrs = self._request("GET", icon)
            self.assertEqual(st, 200)
            self.assertEqual(hdrs.get("content-type"), "image/png")
        st, manifest, _ = self._request("GET", "/manifest.json")
        self.assertEqual(st, 200)
        self.assertTrue(any(i.get("sizes") == "192x192" for i in manifest.get("icons", [])))

        # Host QR page works on loopback and renders SVG QR
        st, body, _ = self._request("GET", "/host")
        self.assertEqual(st, 200)
        self.assertIn("<svg", body["raw"])
        self.assertIn(self.pin, body["raw"])

        # Unpair revokes token.
        st, _, _ = self._request("POST", "/api/unpair", {}, headers=auth)
        self.assertEqual(st, 200)
        st, _, _ = self._request("POST", "/api/input", {"type": "key", "code": "Enter"}, headers=auth)
        self.assertEqual(st, 401)

    def test_keepalive_after_unpair_and_rejected_post(self) -> None:
        # Regression: unread "{}" on POST /api/unpair corrupted next GET into "{}GET" (HTTP 501).
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            body = json.dumps({"pin": self.pin}).encode("utf-8")
            conn.request("POST", "/api/pair", body, {"Content-Type": "application/json"})
            resp = conn.getresponse()
            token = json.loads(resp.read().decode("utf-8"))["token"]
            self.assertEqual(resp.status, 200)

            conn.request(
                "POST",
                "/api/unpair",
                b"{}",
                {"Content-Type": "application/json", "X-TabKeys-Token": token},
            )
            resp = conn.getresponse()
            resp.read()
            self.assertEqual(resp.status, 200)

            conn.request("GET", "/api/session")
            resp = conn.getresponse()
            payload = json.loads(resp.read().decode("utf-8"))
            self.assertEqual(resp.status, 200)
            self.assertFalse(payload["paired"])

            # Rejected POST with unread body must send Connection: close instead of poisoning keep-alive.
            conn.request("POST", "/api/input", b'{"type":"release_all"}', {"Content-Type": "application/json"})
            resp = conn.getresponse()
            resp.read()
            self.assertEqual(resp.status, 401)
            self.assertEqual(resp.getheader("Connection"), "close")
        finally:
            conn.close()

    def test_rotate_pin_revokes_sessions_and_resets_failures(self) -> None:
        _, data, _ = self._request("POST", "/api/pair", {"pin": self.pin})
        old_token = data["token"]
        for _ in range(5):
            self._request("POST", "/api/pair", {"pin": "000000"})
        st, _, _ = self._request("POST", "/api/pair", {"pin": self.pin})
        self.assertEqual(st, 429)

        self.httpd.auth.rotate_pin("918273")
        # Old session is invalidated immediately.
        st, _, _ = self._request("POST", "/api/input", {"type": "key", "code": "Enter"}, headers={"X-TabKeys-Token": old_token})
        self.assertEqual(st, 401)
        # Old PIN fails, rate limit was cleared, new PIN pairs cleanly.
        st, _, _ = self._request("POST", "/api/pair", {"pin": self.pin})
        self.assertEqual(st, 401)
        st, data, _ = self._request("POST", "/api/pair", {"pin": "918273"})
        self.assertEqual(st, 200)
        self.assertTrue(data["token"])

    def test_exclusive_port_bind_blocks_duplicate_server(self) -> None:
        if sys.platform != "win32":
            self.skipTest("SO_EXCLUSIVEADDRUSE check is Windows-specific")
        with self.assertRaises(OSError):
            dup = server.TabKeysServer(
                ("127.0.0.1", self.port),
                "999999",
                self.controller,
                lan_ips=["127.0.0.1"],
                received_dir=self.received_dir,
            )
            dup.server_close()

    def test_device_name_tracking_and_udp_discovery(self) -> None:
        import socket as _sock

        self.assertEqual(server.sanitize_device_name("  LAVA\nLT4901  "), "LAVA LT4901")
        self.assertEqual(len(server.sanitize_device_name("X" * 100)), server.MAX_DEVICE_NAME_LEN)
        self.assertEqual(server.sanitize_device_name(123), "")

        st, data, _ = self._request("POST", "/api/pair", {"pin": self.pin, "device": "LAVA LT4901"})
        self.assertEqual(st, 200)
        devs = self.httpd.auth.active_devices(10.0)
        self.assertEqual(len(devs), 1)
        self.assertEqual(devs[0]["name"], "LAVA LT4901")
        self.assertEqual(devs[0]["ip"], "127.0.0.1")

        # Rotating PIN clears stored device metadata too.
        self.httpd.auth.rotate_pin("654321")
        self.assertEqual(self.httpd.auth.active_devices(10.0), [])

        # UDP discovery replies with hostname and HTTP port on exact magic only.
        disc = server.start_discovery_server(self.port, bind_host="127.0.0.1", discovery_port=0)
        self.assertIsNotNone(disc)
        assert disc is not None
        srv_sock, stop_event = disc
        disc_port = srv_sock.getsockname()[1]
        cli = _sock.socket(_sock.AF_INET, _sock.SOCK_DGRAM)
        cli.settimeout(1.5)
        try:
            cli.sendto(server.DISCOVERY_MAGIC, ("127.0.0.1", disc_port))
            raw, _ = cli.recvfrom(512)
            reply = json.loads(raw.decode("utf-8"))
            self.assertEqual(reply["app"], "TabKeys")
            self.assertEqual(reply["port"], self.port)
            self.assertTrue(reply["name"])
        finally:
            cli.close()
            stop_event.set()

    def test_clipboard_and_upload(self) -> None:
        # Filename sanitization
        self.assertEqual(server.sanitize_filename("../../evil.png"), "evil.png")
        self.assertEqual(server.sanitize_filename("%2e%2e%2fsecret.txt"), "secret.txt")
        self.assertEqual(server.sanitize_filename(r"C:\Users\me\pic.jpg"), "pic.jpg")
        self.assertEqual(server.sanitize_filename("CON.txt"), "_CON.txt")

        # Unauthenticated requests rejected
        st, _, _ = self._request("POST", "/api/clipboard", {"text": "hi"})
        self.assertEqual(st, 401)
        st, _, _ = self._request("POST", "/api/upload", raw_body=b"data", headers={"Content-Type": "application/octet-stream"})
        self.assertEqual(st, 401)

        _, data, _ = self._request("POST", "/api/pair", {"pin": self.pin})
        auth = {"X-TabKeys-Token": data["token"]}

        # Clipboard copy and paste
        st, resp, _ = self._request("POST", "/api/clipboard", {"text": "hello 🚀\nline 2", "paste": True}, headers=auth)
        self.assertEqual(st, 200)
        self.assertTrue(resp["pasted"])
        self.assertEqual(self.controller.last_clipboard, "hello 🚀\nline 2")
        self.assertEqual(self.controller.recorded[-2:], [("clipboard", "hello 🚀\nline 2"), ("key", "V", ("ctrl",))])

        # Invalid clipboard payloads
        for bad in ({"text": ""}, {"text": "x" * 50_001}, {"text": "ok", "paste": "yes"}):
            st, _, _ = self._request("POST", "/api/clipboard", bad, headers=auth)
            self.assertEqual(st, 400)

        # File upload with traversal name and duplicate collision handling
        st, u1, _ = self._request(
            "POST",
            "/api/upload",
            raw_body=b"\x89PNGtest1",
            headers={**auth, "Content-Type": "application/octet-stream", "X-Filename": "..%2F..%2Fphoto.png"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(u1["filename"], "photo.png")
        self.assertEqual((self.received_dir / "photo.png").read_bytes(), b"\x89PNGtest1")

        st, u2, _ = self._request(
            "POST",
            "/api/upload",
            raw_body=b"\x89PNGtest2",
            headers={**auth, "Content-Type": "application/octet-stream", "X-Filename": "photo.png"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(u2["filename"], "photo_1.png")
        self.assertEqual((self.received_dir / "photo_1.png").read_bytes(), b"\x89PNGtest2")

        # Empty upload rejected
        st, _, _ = self._request(
            "POST",
            "/api/upload",
            raw_body=b"",
            headers={**auth, "Content-Type": "application/octet-stream", "X-Filename": "empty.bin"},
        )
        self.assertEqual(st, 413)

        # Multi-file CF_HDROP clipboard payload encoding
        raw_hdrop = input_win.build_hdrop_bytes([r"C:\tmp\a.png", r"C:\tmp\b.mp4"])
        self.assertEqual(raw_hdrop[:20], (20).to_bytes(4, "little") + b"\x00" * 12 + (1).to_bytes(4, "little"))
        self.assertTrue(raw_hdrop.endswith(b"\x00\x00\x00\x00"))
        decoded_paths = raw_hdrop[20:-4].decode("utf-16-le").split("\x00")
        self.assertEqual(decoded_paths, [r"C:\tmp\a.png", r"C:\tmp\b.mp4"])

        # Multi-file clipboard endpoint (unauth, missing/traversal, valid batch + paste)
        st, _, _ = self._request("POST", "/api/clipboard/files", {"files": ["photo.png"]})
        self.assertEqual(st, 401)
        st, _, _ = self._request("POST", "/api/clipboard/files", {"files": ["missing.png"]}, headers=auth)
        self.assertEqual(st, 404)
        st, resp, _ = self._request(
            "POST",
            "/api/clipboard/files",
            {"files": ["photo.png", "photo_1.png"], "paste": True},
            headers=auth,
        )
        self.assertEqual(st, 200)
        self.assertEqual(resp["count"], 2)
        self.assertTrue(resp["pasted"])
        self.assertEqual(
            self.controller.last_clipboard_files,
            (str((self.received_dir / "photo.png").resolve()), str((self.received_dir / "photo_1.png").resolve())),
        )
        self.assertEqual(self.controller.recorded[-1], ("key", "V", ("ctrl",)))

    def test_websocket_transport_and_pin_rotation_kick(self) -> None:
        import os
        import socket as _sock
        import struct as _struct

        # RFC 6455 Appendix A / Section 1.3 vector
        self.assertEqual(ws_util.accept_key("dGhlIHNhbXBsZSBub25jZQ=="), "s3pPLMBiTxaQ9kYGzzhZRbK+xOo=")

        def send_masked_text(s: _sock.socket, text: str) -> None:
            payload = text.encode("utf-8")
            mask = os.urandom(4)
            head = bytearray([0x81])
            n = len(payload)
            if n < 126:
                head.append(0x80 | n)
            else:
                head.append(0x80 | 126)
                head.extend(_struct.pack("!H", n))
            s.sendall(bytes(head) + mask + bytes(b ^ mask[i & 3] for i, b in enumerate(payload)))

        def recv_text(s: _sock.socket, buf: bytearray) -> dict:
            while len(buf) < 2:
                buf.extend(s.recv(1024))
            hdr0, hdr1 = buf[0], buf[1]
            del buf[:2]
            self.assertEqual(hdr0 & 0x0F, ws_util.OP_TEXT)
            length = hdr1 & 0x7F
            if length == 126:
                while len(buf) < 2:
                    buf.extend(s.recv(1024))
                length = _struct.unpack("!H", bytes(buf[:2]))[0]
                del buf[:2]
            while len(buf) < length:
                buf.extend(s.recv(1024))
            data = bytes(buf[:length])
            del buf[:length]
            return json.loads(data.decode("utf-8"))

        # Unauthenticated WS upgrade rejected with 401.
        s_bad = _sock.create_connection(("127.0.0.1", self.port), timeout=3)
        try:
            s_bad.sendall(
                f"GET /ws HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\n"
                "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n".encode("ascii")
            )
            self.assertIn(b"401", s_bad.recv(1024))
        finally:
            s_bad.close()

        # Authenticated WS upgrade succeeds, dispatches key + ping, and kicks on rotate_pin().
        _, pair, _ = self._request("POST", "/api/pair", {"pin": self.pin, "device": "WS Tablet"})
        tok = pair["token"]
        s = _sock.create_connection(("127.0.0.1", self.port), timeout=3)
        try:
            s.sendall(
                f"GET /ws HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\n"
                f"Cookie: tabkeys_session={tok}\r\n"
                "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n".encode("ascii")
            )
            resp = b""
            while b"\r\n\r\n" not in resp:
                resp += s.recv(1024)
            head, tail = resp.split(b"\r\n\r\n", 1)
            self.assertIn(b"101 Switching Protocols", head)
            self.assertIn(b"s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", head)
            rx = bytearray(tail)
            ready = recv_text(s, rx)
            self.assertEqual(ready["type"], "ready")

            send_masked_text(s, json.dumps({"type": "ping"}))
            self.assertEqual(recv_text(s, rx)["type"], "pong")

            send_masked_text(s, json.dumps({"type": "key", "code": "K", "mods": []}))
            send_masked_text(s, json.dumps({"type": "ping"}))
            self.assertEqual(recv_text(s, rx)["type"], "pong")
            self.assertIn(("key", "K", ()), self.controller.recorded)

            self.httpd.auth.rotate_pin("112233")
            send_masked_text(s, json.dumps({"type": "ping"}))
            self.assertEqual(recv_text(s, rx)["type"], "unpaired")
        finally:
            s.close()


if __name__ == "__main__":
    unittest.main()
