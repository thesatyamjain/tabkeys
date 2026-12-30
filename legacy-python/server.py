"""TabKeys local HTTP server for turning any tablet browser into a Windows keyboard."""

from __future__ import annotations

import argparse
import hmac
import ipaddress
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from collections import deque
from html import escape
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import unquote, urlparse

from input_win import KEY_MAP, MODIFIER_MAP, MOUSE_BUTTONS, InputController
import qr
import ws_util
from version import APP_VERSION

BASE_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
APP_DIR = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
STATIC_FILES: dict[str, tuple[str, str]] = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/words.js": ("words.js", "application/javascript; charset=utf-8"),
    "/glide.js": ("glide.js", "application/javascript; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
    "/manifest.json": ("manifest.json", "application/manifest+json; charset=utf-8"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
    "/icon-192.png": ("icon-192.png", "image/png"),
    "/icon-512.png": ("icon-512.png", "image/png"),
    "/sw.js": ("sw.js", "application/javascript; charset=utf-8"),
    "/fonts/cascadia-mono-700.woff2": ("fonts/cascadia-mono-700.woff2", "font/woff2"),
}

MAX_BODY_BYTES = 4096
MAX_BATCH_ACTIONS = 32
MAX_CLIPBOARD_BODY_BYTES = 256 * 1024
MAX_CLIPBOARD_CHARS = 50_000
MAX_UPLOAD_BYTES = 200 * 1024 * 1024
UPLOAD_CHUNK_BYTES = 64 * 1024
MAX_TEXT_LEN = 200
MAX_MOUSE_DELTA = 500
MAX_SCROLL_DELTA = 1000
MAX_SESSIONS = 16
MAX_FAILED_PER_WINDOW = 5
FAIL_WINDOW_SEC = 60.0
MAX_TRACKED_IPS = 256
MAX_DEVICE_NAME_LEN = 48
DISCOVERY_PORT = 8766
DISCOVERY_MAGIC = b"TABKEYS_DISCOVER_V1"
COOKIE_NAME = "tabkeys_session"
RECEIVED_DIR = APP_DIR / "received"
_WIN_RESERVED = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}


def sanitize_filename(raw_name: str) -> str:
    """Strip paths and unsafe Windows characters from an uploaded filename."""
    # Take only the final path segment for both POSIX and Windows separators.
    base = unquote(raw_name).replace("\\", "/").rsplit("/", 1)[-1]
    base = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", base).strip(" .")
    if not base:
        return "upload.bin"
    p = Path(base)
    stem = p.stem[:80].strip(" .") or "upload"
    suffix = p.suffix[:16]
    if stem.upper() in _WIN_RESERVED:
        stem = f"_{stem}"
    return f"{stem}{suffix}"


def unique_dest_path(directory: Path, filename: str) -> Path:
    candidate = directory / filename
    if not candidate.exists():
        return candidate
    p = Path(filename)
    for i in range(1, 10_000):
        alt = directory / f"{p.stem}_{i}{p.suffix}"
        if not alt.exists():
            return alt
    return directory / f"{p.stem}_{secrets.token_hex(4)}{p.suffix}"


def sanitize_device_name(raw: object) -> str:
    """Clean a client-supplied or hostname device label for display."""
    if not isinstance(raw, str):
        return ""
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", raw)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:MAX_DEVICE_NAME_LEN]


class AuthState:
    """Thread-safe PIN pairing, session tokens, and per-IP rate limiting."""

    def __init__(self, pin: str) -> None:
        self.pin = pin
        self._lock = Lock()
        self._sessions: dict[str, float] = {}
        self._session_meta: dict[str, tuple[str, str]] = {}
        self._failures: dict[str, deque[float]] = {}

    def _prune_failures(self, ip: str, now: float) -> deque[float]:
        dq = self._failures.get(ip)
        if dq is None:
            if len(self._failures) >= MAX_TRACKED_IPS:
                oldest = next(iter(self._failures))
                del self._failures[oldest]
            dq = deque()
            self._failures[ip] = dq
        while dq and now - dq[0] > FAIL_WINDOW_SEC:
            dq.popleft()
        return dq

    def is_rate_limited(self, ip: str) -> tuple[bool, int]:
        now = time.monotonic()
        with self._lock:
            dq = self._prune_failures(ip, now)
            if len(dq) >= MAX_FAILED_PER_WINDOW:
                retry_after = max(1, int(FAIL_WINDOW_SEC - (now - dq[0])))
                return True, retry_after
            return False, 0

    def try_pair(self, ip: str, candidate_pin: str, device: str = "") -> tuple[str | None, int]:
        now = time.monotonic()
        with self._lock:
            dq = self._prune_failures(ip, now)
            if len(dq) >= MAX_FAILED_PER_WINDOW:
                retry_after = max(1, int(FAIL_WINDOW_SEC - (now - dq[0])))
                return None, retry_after

            if not hmac.compare_digest(candidate_pin, self.pin):
                dq.append(now)
                return None, 0

            dq.clear()
            token = secrets.token_urlsafe(32)
            # Evict oldest session if cap reached so memory stays bounded.
            if len(self._sessions) >= MAX_SESSIONS:
                oldest_tok = min(self._sessions, key=self._sessions.__getitem__)
                del self._sessions[oldest_tok]
                self._session_meta.pop(oldest_tok, None)
            self._sessions[token] = now
            self._session_meta[token] = (sanitize_device_name(device), ip)
            return token, 0

    def is_valid_token(self, token: str | None, touch: bool = True) -> bool:
        if not token:
            return False
        now = time.monotonic()
        with self._lock:
            for stored in self._sessions:
                if hmac.compare_digest(token, stored):
                    if touch:
                        self._sessions[stored] = now
                    return True
            return False

    def active_clients(self, window_sec: float = 10.0) -> int:
        cutoff = time.monotonic() - window_sec
        with self._lock:
            return sum(1 for ts in self._sessions.values() if ts >= cutoff)

    def active_devices(self, window_sec: float = 10.0) -> list[dict[str, str]]:
        cutoff = time.monotonic() - window_sec
        with self._lock:
            devices: list[dict[str, str]] = []
            for tok, ts in self._sessions.items():
                if ts >= cutoff:
                    name, ip = self._session_meta.get(tok, ("", ""))
                    devices.append({"name": name or "Tablet", "ip": ip})
            return devices

    def rotate_pin(self, new_pin: str) -> None:
        with self._lock:
            self.pin = new_pin
            self._sessions.clear()
            self._session_meta.clear()
            self._failures.clear()

    def revoke(self, token: str | None) -> None:
        if not token:
            return
        with self._lock:
            to_delete = [stored for stored in self._sessions if hmac.compare_digest(token, stored)]
            for stored in to_delete:
                del self._sessions[stored]
                self._session_meta.pop(stored, None)


def _is_int_in_range(value: object, low: int, high: int) -> bool:
    return type(value) is int and low <= value <= high


def validate_input_payload(payload: object) -> dict:
    """Strictly validate an incoming input action payload."""
    if not isinstance(payload, dict):
        raise ValueError("Payload must be a JSON object")
    action = payload.get("type")
    if action == "key":
        code = payload.get("code")
        if not isinstance(code, str) or code not in KEY_MAP:
            raise ValueError("Invalid key code")
        mods = payload.get("mods", [])
        if not isinstance(mods, list) or len(mods) > 4:
            raise ValueError("Invalid modifiers")
        for m in mods:
            if not isinstance(m, str) or m not in MODIFIER_MAP:
                raise ValueError("Invalid modifier")
        return {"type": "key", "code": code, "mods": mods}

    if action == "mod":
        code = payload.get("code")
        down = payload.get("down")
        if not isinstance(code, str) or code not in MODIFIER_MAP:
            raise ValueError("Invalid modifier")
        if type(down) is not bool:
            raise ValueError("Field 'down' must be boolean")
        return {"type": "mod", "code": code, "down": down}

    if action == "text":
        text = payload.get("text")
        if not isinstance(text, str) or not (1 <= len(text) <= MAX_TEXT_LEN):
            raise ValueError(f"Text length must be 1..{MAX_TEXT_LEN}")
        return {"type": "text", "text": text}

    if action == "mouse_move":
        dx = payload.get("dx")
        dy = payload.get("dy")
        if not (_is_int_in_range(dx, -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA) and _is_int_in_range(dy, -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA)):
            raise ValueError("Mouse delta out of range")
        return {"type": "mouse_move", "dx": dx, "dy": dy}

    if action in ("mouse_click", "mouse_down", "mouse_up"):
        button = payload.get("button")
        if not isinstance(button, str) or button not in MOUSE_BUTTONS:
            raise ValueError("Invalid mouse button")
        return {"type": action, "button": button}

    if action == "mouse_scroll":
        dy = payload.get("dy")
        if not _is_int_in_range(dy, -MAX_SCROLL_DELTA, MAX_SCROLL_DELTA):
            raise ValueError("Scroll delta out of range")
        return {"type": "mouse_scroll", "dy": dy}

    if action == "release_all":
        return {"type": "release_all"}

    if action == "batch":
        items = payload.get("actions")
        if not isinstance(items, list) or not (1 <= len(items) <= MAX_BATCH_ACTIONS):
            raise ValueError(f"Batch must contain 1..{MAX_BATCH_ACTIONS} actions")
        validated = []
        for item in items:
            if isinstance(item, dict) and item.get("type") == "batch":
                raise ValueError("Nested batch is not allowed")
            validated.append(validate_input_payload(item))
        return {"type": "batch", "actions": validated}

    raise ValueError("Unknown input action")


def dispatch_action(controller: InputController, data: dict) -> None:
    action = data["type"]
    if action == "batch":
        for item in data["actions"]:
            dispatch_action(controller, item)
        return
    if action == "key":
        controller.tap_key(data["code"], data["mods"])
    elif action == "mod":
        controller.set_modifier(data["code"], data["down"])
    elif action == "text":
        controller.type_text(data["text"])
    elif action == "mouse_move":
        controller.move_mouse(data["dx"], data["dy"])
    elif action == "mouse_click":
        controller.click_mouse(data["button"])
    elif action == "mouse_down":
        controller.set_mouse_button(data["button"], True)
    elif action == "mouse_up":
        controller.set_mouse_button(data["button"], False)
    elif action == "mouse_scroll":
        controller.scroll_mouse(data["dy"])
    elif action == "release_all":
        controller.release_all()


class TabKeysServer(ThreadingHTTPServer):
    # On Windows, SO_REUSEADDR lets multiple TabKeys processes bind port 8765 at once.
    allow_reuse_address = sys.platform != "win32"
    daemon_threads = True

    def server_bind(self) -> None:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()

    def __init__(
        self,
        addr: tuple[str, int],
        pin: str,
        controller: InputController,
        lan_ips: list[str] | None = None,
        bt_info: tuple[str, int] | None = None,
        received_dir: Path | None = None,
    ) -> None:
        self.auth = AuthState(pin)
        self.controller = controller
        self.lan_ips = lan_ips
        self.bt_info = bt_info
        self.received_dir = received_dir or RECEIVED_DIR
        super().__init__(addr, TabKeysHandler)


    def handle_error(self, request, client_address) -> None:
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


def _classify_interface(name: str, desc: str, ip: str) -> str:
    combined = f"{name} {desc}".lower()
    if "bluetooth" in combined:
        return "Bluetooth"
    if "wi-fi direct" in combined or "virtual" in combined or ip.startswith("192.168.137."):
        return "Hotspot"
    if "wi-fi" in combined or "wireless" in combined or "802.11" in combined:
        return "Wi-Fi"
    if any(k in combined for k in ("remote ndis", "rndis", "internet sharing", "android", "apple mobile", "usb")):
        return "USB Tethering"
    return "LAN"


def _detect_windows_adapters() -> tuple[list[dict[str, str]], bool, bool]:
    """Read IPv4 adapters via iphlpapi.GetAdaptersAddresses (instant, no PowerShell)."""
    import ctypes
    import struct
    from ctypes import wintypes

    AF_INET = 2
    GAA_SKIP = 0x0002 | 0x0004 | 0x0008  # anycast | multicast | dns
    ERROR_BUFFER_OVERFLOW = 111
    IF_OPER_STATUS_UP = 1
    IF_TYPE_IEEE80211 = 71

    class _SOCKET_ADDRESS(ctypes.Structure):
        _fields_ = [("lpSockaddr", ctypes.c_void_p), ("iSockaddrLength", ctypes.c_int)]

    class _UNICAST_ADDR(ctypes.Structure):
        pass

    _UNICAST_ADDR._fields_ = [
        ("Length", wintypes.ULONG),
        ("Flags", wintypes.DWORD),
        ("Next", ctypes.POINTER(_UNICAST_ADDR)),
        ("Address", _SOCKET_ADDRESS),
    ]

    class _ADAPTER_ADDR(ctypes.Structure):
        pass

    _ADAPTER_ADDR._fields_ = [
        ("Length", wintypes.ULONG),
        ("IfIndex", wintypes.DWORD),
        ("Next", ctypes.POINTER(_ADAPTER_ADDR)),
        ("AdapterName", ctypes.c_char_p),
        ("FirstUnicastAddress", ctypes.POINTER(_UNICAST_ADDR)),
        ("FirstAnycastAddress", ctypes.c_void_p),
        ("FirstMulticastAddress", ctypes.c_void_p),
        ("FirstDnsServerAddress", ctypes.c_void_p),
        ("DnsSuffix", wintypes.LPWSTR),
        ("Description", wintypes.LPWSTR),
        ("FriendlyName", wintypes.LPWSTR),
        ("PhysicalAddress", ctypes.c_ubyte * 8),
        ("PhysicalAddressLength", wintypes.DWORD),
        ("Flags", wintypes.DWORD),
        ("Mtu", wintypes.DWORD),
        ("IfType", wintypes.DWORD),
        ("OperStatus", ctypes.c_int),
    ]

    fn = ctypes.windll.iphlpapi.GetAdaptersAddresses
    fn.argtypes = (wintypes.ULONG, wintypes.ULONG, ctypes.c_void_p, ctypes.c_void_p, ctypes.POINTER(wintypes.ULONG))
    fn.restype = wintypes.ULONG
    size = wintypes.ULONG(16384)
    buf = ctypes.create_string_buffer(size.value)
    ret = fn(AF_INET, GAA_SKIP, None, buf, ctypes.byref(size))
    if ret == ERROR_BUFFER_OVERFLOW:
        buf = ctypes.create_string_buffer(size.value)
        ret = fn(AF_INET, GAA_SKIP, None, buf, ctypes.byref(size))
    if ret != 0:
        raise OSError(f"GetAdaptersAddresses failed: {ret}")

    endpoints: list[dict[str, str]] = []
    seen: set[str] = set()
    bt_present = False
    bt_connected = False
    ptr = ctypes.cast(buf, ctypes.POINTER(_ADAPTER_ADDR))
    while ptr:
        ad = ptr.contents
        iface = ad.FriendlyName or ""
        desc = ad.Description or ""
        if "bluetooth" in f"{iface} {desc}".lower():
            bt_present = True
            if ad.OperStatus == IF_OPER_STATUS_UP:
                bt_connected = True
        if ad.OperStatus == IF_OPER_STATUS_UP:
            u = ad.FirstUnicastAddress
            while u:
                sa = u.contents.Address
                if sa.lpSockaddr and sa.iSockaddrLength >= 8:
                    raw = ctypes.string_at(sa.lpSockaddr, 8)
                    if struct.unpack_from("<H", raw, 0)[0] == AF_INET:
                        ip = socket.inet_ntop(AF_INET, raw[4:8])
                        if ip not in seen and not ip.startswith("169.254."):
                            try:
                                ip_obj = ipaddress.ip_address(ip)
                                if ip_obj.is_private and not ip_obj.is_loopback:
                                    seen.add(ip)
                                    label = _classify_interface(iface, desc, ip)
                                    if ad.IfType == IF_TYPE_IEEE80211 and label == "LAN":
                                        label = "Wi-Fi"
                                    endpoints.append({"ip": ip, "label": label, "iface": iface})
                            except ValueError:
                                pass
                u = u.contents.Next
        ptr = ad.Next
    return endpoints, bt_present, bt_connected


def detect_network_info() -> tuple[list[dict[str, str]], bool, bool]:
    """Return (endpoints, bt_adapter_present, bt_pan_connected)."""
    endpoints: list[dict[str, str]] = []
    bt_present = False
    bt_connected = False

    if sys.platform == "win32":
        try:
            endpoints, bt_present, bt_connected = _detect_windows_adapters()
        except OSError:
            pass

    if not endpoints:
        for ip in detect_lan_ips():
            label = "Hotspot" if ip.startswith("192.168.137.") else "LAN"
            endpoints.append({"ip": ip, "label": label, "iface": ""})

    order = {"Bluetooth": 0, "Wi-Fi": 1, "USB Tethering": 2, "Hotspot": 3, "LAN": 4}
    endpoints.sort(key=lambda e: order.get(e["label"], 9))
    return endpoints, bt_present, bt_connected


def _is_loopback(ip: str) -> bool:
    if ip.startswith("::ffff:"):
        ip = ip[7:]
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def render_host_page(
    endpoints: list[dict[str, str]],
    port: int,
    pin: str,
    bt_present: bool = False,
    bt_connected: bool = False,
    bt_info: tuple[str, int] | None = None,
) -> bytes:
    cards: list[str] = []
    for ep in endpoints:
        ip = ep["ip"]
        label = ep["label"]
        url = f"http://{ip}:{port}/?pin={pin}"
        plain = f"http://{ip}:{port}/"
        svg = qr.render_svg(url, margin=4)
        accent_cls = " card-bt" if label == "Bluetooth" else ""
        cards.append(
            f'<section class="card{accent_cls}">'
            f'<p class="kind">{escape(label)}</p>'
            f'<div class="qr">{svg}</div>'
            f'<div class="meta">'
            f'<p class="url">{escape(plain)}</p>'
            f'<p class="hint">Auto-pair URL encoded in QR</p>'
            f'</div></section>'
        )

    if bt_connected:
        bt_status = "Bluetooth tethering is connected — scan the Bluetooth QR card above."
    elif bt_present:
        bt_status = (
            "Bluetooth adapter ready, tethering not connected yet. "
            "On your tablet turn on Bluetooth tethering, then on Windows connect via "
            "Access point (Personal Area Network) and click Refresh."
        )
    else:
        bt_status = "No Bluetooth network adapter detected on this PC."

    bt_rfcomm_line = ""
    if bt_info:
        bt_addr, bt_ch = bt_info
        bt_rfcomm_line = (
            f'<p class="hint bt-rfcomm">Direct RFCOMM listener active: '
            f'<code>{escape(bt_addr)}</code> channel <code>{bt_ch}</code></p>'
        )

    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TabKeys — Scan to Pair</title>
<style>
  :root {{ color-scheme: dark; }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px;
    background: #1c1b19; color: #f2eee8;
    font-family: "Bahnschrift", "Segoe UI Variable Display", ui-sans-serif, system-ui, sans-serif;
  }}
  main {{ width: 100%; max-width: 760px; display: flex; flex-direction: column; gap: 18px; }}
  .head {{ display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }}
  h1 {{ margin: 0; font-size: 28px; letter-spacing: -0.02em; }}
  p {{ margin: 0; color: #a8a196; line-height: 1.45; }}
  .refresh {{
    color: #f2eee8; text-decoration: none; font-size: 13px; font-weight: 600;
    padding: 8px 14px; border-radius: 7px; background: #292724; border: 1px solid #444039;
  }}
  .refresh:hover {{ border-color: #e05a2b; }}
  .pin-row {{
    display: flex; align-items: baseline; gap: 12px; padding: 12px 16px;
    background: #23211e; border: 1px solid #3a3731; border-radius: 10px;
  }}
  .pin-label {{ color: #a8a196; font-size: 14px; }}
  .pin {{
    font-family: "Cascadia Mono", "Consolas", ui-monospace, monospace;
    font-size: 26px; font-weight: 700; letter-spacing: 0.2em; color: #e05a2b;
    font-variant-numeric: tabular-nums;
  }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }}
  .card {{
    background: #23211e; border: 1px solid #3a3731; border-radius: 12px; padding: 18px;
    display: flex; flex-direction: column; gap: 12px; align-items: center; text-align: center;
  }}
  .card-bt {{ border-color: #e05a2b; }}
  .kind {{
    font-size: 13px; font-weight: 700; color: #f2eee8; align-self: flex-start;
  }}
  .qr {{
    width: 100%; max-width: 256px; border-radius: 14px; overflow: hidden;
    background: #fcfbf8; padding: 10px;
    border: 2px solid #e05a2b;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
  }}
  .qr svg {{ display: block; width: 100%; height: auto; }}
  .url {{
    color: #f2eee8; font-family: "Cascadia Mono", "Consolas", ui-monospace, monospace;
    font-size: 14px; word-break: break-all;
  }}
  .hint {{ font-size: 12px; color: #a8a196; margin-top: 4px; }}
  .bt-box {{
    background: #23211e; border: 1px solid #3a3731; border-radius: 10px; padding: 14px 16px;
    display: flex; flex-direction: column; gap: 6px;
  }}
  .bt-title {{ font-size: 14px; font-weight: 700; color: #f2eee8; }}
  .bt-rfcomm code {{
    font-family: "Cascadia Mono", "Consolas", ui-monospace, monospace; color: #f2eee8;
  }}
  .note {{ font-size: 13px; color: #a8a196; }}
</style>
</head>
<body>
<main>
  <div class="head">
    <div>
      <h1>Scan to pair your tablet</h1>
      <p>Connect over Wi-Fi, Bluetooth tethering, or USB tethering, then scan a QR code.</p>
    </div>
    <a class="refresh" href="/host">Refresh</a>
  </div>
  <div class="pin-row">
    <span class="pin-label">Pairing PIN</span>
    <span class="pin">{escape(pin)}</span>
  </div>
  <div class="grid">{"".join(cards)}</div>
  <section class="bt-box">
    <p class="bt-title">Bluetooth (no Wi-Fi router needed)</p>
    <p class="hint">{escape(bt_status)}</p>
    {bt_rfcomm_line}
  </section>
  <p class="note">This page only opens on this PC (localhost). Keep TabKeys on a private, trusted connection.</p>
</main>
</body>
</html>"""
    return html.encode("utf-8")


class TabKeysHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: TabKeysServer

    def setup(self) -> None:
        super().setup()
        # Disable Nagle's algorithm so tiny keypress frames flush immediately.
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        # Keep console clean; only errors are printed.
        pass

    def _security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; "
            "connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
        )

    def _send_json(self, status: int, body: dict, extra_headers: dict[str, str] | None = None) -> None:
        raw = json.dumps(body).encode("utf-8")
        headers = dict(extra_headers) if extra_headers else {}
        if self.command == "POST" and not getattr(self, "_body_consumed", False):
            try:
                pending = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                pending = 1
            if pending > 0:
                self.close_connection = True
                headers["Connection"] = "close"
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self._security_headers()
        for k, v in headers.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def _drain_small_body(self, max_bytes: int = MAX_BODY_BYTES) -> None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return
        if 0 < length <= max_bytes:
            self.rfile.read(length)
            self._body_consumed = True
        elif length == 0:
            self._body_consumed = True

    def _extract_token(self) -> str | None:
        header_tok = self.headers.get("X-TabKeys-Token")
        if header_tok:
            return header_tok.strip()
        cookie_header = self.headers.get("Cookie")
        if cookie_header:
            cookie = SimpleCookie()
            try:
                cookie.load(cookie_header)
            except Exception:
                return None
            morsel = cookie.get(COOKIE_NAME)
            if morsel:
                return morsel.value
        return None

    def _check_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        parsed = urlparse(origin)
        host = self.headers.get("Host", "")
        return parsed.scheme in ("http", "https") and parsed.netloc == host

    def _read_json(self, max_bytes: int = MAX_BODY_BYTES) -> dict | None:
        ct = self.headers.get("Content-Type", "")
        if "application/json" not in ct.lower():
            self._send_json(415, {"ok": False, "error": "Expected application/json"})
            return None
        try:
            length = int(self.headers.get("Content-Length", "-1"))
        except ValueError:
            self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
            return None
        if length < 0 or length > max_bytes:
            self._send_json(413, {"ok": False, "error": "Payload too large"})
            return None
        raw = self.rfile.read(length)
        self._body_consumed = True
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self._send_json(400, {"ok": False, "error": "Invalid JSON"})
            return None
        return data

    def _ws_send_json(self, body: dict) -> None:
        self.wfile.write(ws_util.encode_frame(ws_util.OP_TEXT, json.dumps(body).encode("utf-8")))
        self.wfile.flush()

    def _handle_websocket(self) -> None:
        if not self._check_origin():
            self._send_json(403, {"ok": False, "error": "Origin mismatch"})
            return
        ws_key = self.headers.get("Sec-WebSocket-Key", "").strip()
        if not ws_key:
            self._send_json(400, {"ok": False, "error": "Missing Sec-WebSocket-Key"})
            return
        tok = self._extract_token()
        if not self.server.auth.is_valid_token(tok):
            self._send_json(401, {"ok": False, "error": "Pairing required"})
            return

        accept = ws_util.accept_key(ws_key)
        resp = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n"
            "\r\n"
        ).encode("ascii")
        self.wfile.write(resp)
        self.wfile.flush()
        self.close_connection = True
        self.connection.settimeout(30.0)

        try:
            self._ws_send_json({"ok": True, "type": "ready", "version": APP_VERSION})
            while True:
                if not self.server.auth.is_valid_token(tok):
                    self._ws_send_json({"ok": False, "type": "unpaired"})
                    break
                try:
                    frame = ws_util.read_frame(self.rfile, max_payload=MAX_BODY_BYTES * 4)
                except socket.timeout:
                    # Keep checking session validity and send lightweight ping.
                    self.wfile.write(ws_util.encode_frame(ws_util.OP_PING, b"tk"))
                    self.wfile.flush()
                    continue
                if frame is None:
                    break
                opcode, payload = frame
                if opcode == ws_util.OP_CLOSE:
                    try:
                        self.wfile.write(ws_util.encode_frame(ws_util.OP_CLOSE))
                        self.wfile.flush()
                    except OSError:
                        pass
                    break
                if opcode == ws_util.OP_PING:
                    self.wfile.write(ws_util.encode_frame(ws_util.OP_PONG, payload))
                    self.wfile.flush()
                    continue
                if opcode == ws_util.OP_PONG:
                    self.server.auth.is_valid_token(tok, touch=True)
                    continue
                if opcode != ws_util.OP_TEXT:
                    continue
                if not self.server.auth.is_valid_token(tok, touch=True):
                    self._ws_send_json({"ok": False, "type": "unpaired"})
                    break
                try:
                    body = json.loads(payload.decode("utf-8"))
                    if isinstance(body, dict) and body.get("type") == "ping":
                        self._ws_send_json({"ok": True, "type": "pong"})
                        continue
                    action = validate_input_payload(body)
                    dispatch_action(self.server.controller, action)
                except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as exc:
                    self._ws_send_json({"ok": False, "type": "error", "error": str(exc)})
                except OSError as exc:
                    self._ws_send_json({"ok": False, "type": "error", "error": str(exc)})
        except (OSError, ValueError):
            pass
        finally:
            self.server.controller.release_all()

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path == "/ws" and self.headers.get("Upgrade", "").lower() == "websocket":
            self._handle_websocket()
            return
        if path == "/api/session":
            authed = self.server.auth.is_valid_token(self._extract_token())
            self._send_json(200, {"ok": True, "paired": authed})
            return
        if path == "/api/health":
            self._send_json(200, {"ok": True, "clients": self.server.auth.active_clients()})
            return
        if path == "/host":
            if not _is_loopback(self.client_address[0]):
                self._send_json(403, {"ok": False, "error": "Host QR page is local-only"})
                return
            if self.server.lan_ips is not None:
                endpoints = [{"ip": ip, "label": "LAN", "iface": ""} for ip in self.server.lan_ips]
                bt_present = False
                bt_connected = False
            else:
                endpoints, bt_present, bt_connected = detect_network_info()
            data = render_host_page(
                endpoints,
                self.server.server_address[1],
                self.server.auth.pin,
                bt_present=bt_present,
                bt_connected=bt_connected,
                bt_info=self.server.bt_info,
            )
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
            )
            self.end_headers()
            self.wfile.write(data)
            return
        entry = STATIC_FILES.get(path)
        if not entry:
            self._send_json(404, {"ok": False, "error": "Not found"})
            return
        filename, content_type = entry
        file_path = STATIC_DIR / filename
        try:
            data = file_path.read_bytes()
        except OSError:
            self._send_json(404, {"ok": False, "error": "Missing asset"})
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        if path == "/sw.js":
            self.send_header("Service-Worker-Allowed", "/")
        self._security_headers()
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self) -> None:
        self._body_consumed = False
        if not self._check_origin():
            self._send_json(403, {"ok": False, "error": "Origin mismatch"})
            return

        path = urlparse(self.path).path
        ip = self.client_address[0]

        if path == "/api/pair":
            limited, retry_after = self.server.auth.is_rate_limited(ip)
            if limited:
                self._send_json(
                    429,
                    {"ok": False, "error": f"Too many attempts. Retry in {retry_after}s."},
                    {"Retry-After": str(retry_after)},
                )
                return
            body = self._read_json()
            if body is None:
                return
            pin = body.get("pin") if isinstance(body, dict) else None
            device = body.get("device") if isinstance(body, dict) else ""
            if not isinstance(pin, str) or not (len(pin) == 6 and pin.isascii() and pin.isdigit()):
                self._send_json(400, {"ok": False, "error": "PIN must be 6 digits"})
                return
            token, retry_after = self.server.auth.try_pair(ip, pin, sanitize_device_name(device))
            if retry_after:
                self._send_json(
                    429,
                    {"ok": False, "error": f"Too many attempts. Retry in {retry_after}s."},
                    {"Retry-After": str(retry_after)},
                )
                return
            if not token:
                self._send_json(401, {"ok": False, "error": "Incorrect PIN"})
                return
            cookie = f"{COOKIE_NAME}={token}; HttpOnly; SameSite=Strict; Path=/"
            self._send_json(200, {"ok": True, "token": token}, {"Set-Cookie": cookie})
            return

        if path == "/api/unpair":
            self._drain_small_body()
            tok = self._extract_token()
            if not self.server.auth.is_valid_token(tok):
                self._send_json(401, {"ok": False, "error": "Not paired"})
                return
            self.server.controller.release_all()
            self.server.auth.revoke(tok)
            clear_cookie = f"{COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"
            self._send_json(200, {"ok": True}, {"Set-Cookie": clear_cookie})
            return

        if path == "/api/clipboard":
            if not self.server.auth.is_valid_token(self._extract_token()):
                self._send_json(401, {"ok": False, "error": "Pairing required"})
                return
            body = self._read_json(max_bytes=MAX_CLIPBOARD_BODY_BYTES)
            if body is None:
                return
            text = body.get("text") if isinstance(body, dict) else None
            paste = body.get("paste", False) if isinstance(body, dict) else False
            if not isinstance(text, str) or not (1 <= len(text) <= MAX_CLIPBOARD_CHARS):
                self._send_json(400, {"ok": False, "error": f"Text length must be 1..{MAX_CLIPBOARD_CHARS}"})
                return
            if type(paste) is not bool:
                self._send_json(400, {"ok": False, "error": "Field 'paste' must be boolean"})
                return
            try:
                self.server.controller.set_clipboard_text(text)
                if paste:
                    if not self.server.controller.dry_run:
                        time.sleep(0.03)
                    self.server.controller.tap_key("V", ["ctrl"])
            except OSError as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
                return
            self._send_json(200, {"ok": True, "length": len(text), "pasted": paste})
            return

        if path == "/api/clipboard/files":
            if not self.server.auth.is_valid_token(self._extract_token()):
                self._send_json(401, {"ok": False, "error": "Pairing required"})
                return
            body = self._read_json(max_bytes=16 * 1024)
            if body is None:
                return
            raw_files = body.get("files") if isinstance(body, dict) else None
            paste = body.get("paste", False) if isinstance(body, dict) else False
            if not isinstance(raw_files, list) or not (1 <= len(raw_files) <= 50):
                self._send_json(400, {"ok": False, "error": "Field 'files' must be 1..50 filenames"})
                return
            if type(paste) is not bool:
                self._send_json(400, {"ok": False, "error": "Field 'paste' must be boolean"})
                return
            base = self.server.received_dir.resolve()
            resolved: list[str] = []
            for item in raw_files:
                if not isinstance(item, str) or not item.strip():
                    self._send_json(400, {"ok": False, "error": "Invalid filename"})
                    return
                safe = sanitize_filename(item)
                candidate = (base / safe).resolve()
                if candidate.parent != base or not candidate.is_file():
                    self._send_json(404, {"ok": False, "error": f"File not found: {safe}"})
                    return
                resolved.append(str(candidate))
            try:
                self.server.controller.set_clipboard_files(resolved)
                if paste:
                    if not self.server.controller.dry_run:
                        time.sleep(0.03)
                    self.server.controller.tap_key("V", ["ctrl"])
            except OSError as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
                return
            self._send_json(200, {"ok": True, "count": len(resolved), "pasted": paste})
            return

        if path == "/api/upload":
            if not self.server.auth.is_valid_token(self._extract_token()):
                self._send_json(401, {"ok": False, "error": "Pairing required"})
                return
            try:
                length = int(self.headers.get("Content-Length", "-1"))
            except ValueError:
                self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
                return
            if length <= 0 or length > MAX_UPLOAD_BYTES:
                self._send_json(413, {"ok": False, "error": "File must be 1 byte..200 MB"})
                return
            raw_name = self.headers.get("X-Filename", "upload.bin")
            if len(raw_name) > 512:
                self._send_json(400, {"ok": False, "error": "Filename too long"})
                return
            safe_name = sanitize_filename(raw_name)
            dest_dir = self.server.received_dir
            dest_dir.mkdir(parents=True, exist_ok=True)
            dest = unique_dest_path(dest_dir, safe_name)
            tmp = dest.with_name(f".{dest.name}.{secrets.token_hex(4)}.part")
            remaining = length
            try:
                with tmp.open("wb") as fh:
                    while remaining > 0:
                        chunk = self.rfile.read(min(UPLOAD_CHUNK_BYTES, remaining))
                        if not chunk:
                            raise OSError("Upload interrupted")
                        fh.write(chunk)
                        remaining -= len(chunk)
                self._body_consumed = True
                # Ensure destination name is still unique before final rename.
                if dest.exists():
                    dest = unique_dest_path(dest_dir, safe_name)
                tmp.replace(dest)
            except OSError as exc:
                try:
                    tmp.unlink(missing_ok=True)
                except OSError:
                    pass
                self._send_json(500, {"ok": False, "error": str(exc)})
                return
            self._send_json(200, {"ok": True, "filename": dest.name, "size": length, "folder": str(dest_dir)})
            return

        if path == "/api/input":
            if not self.server.auth.is_valid_token(self._extract_token()):
                self._send_json(401, {"ok": False, "error": "Pairing required"})
                return
            body = self._read_json()
            if body is None:
                return
            try:
                action = validate_input_payload(body)
                dispatch_action(self.server.controller, action)
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
                return
            except OSError as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
                return
            self._send_json(200, {"ok": True})
            return

        self._send_json(404, {"ok": False, "error": "Not found"})


def detect_lan_ips() -> list[str]:
    ips: list[str] = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            addr = info[4][0]
            ip_obj = ipaddress.ip_address(addr)
            if ip_obj.is_private and not ip_obj.is_loopback and addr not in ips:
                ips.append(addr)
    except OSError:
        pass
    if not ips:
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("8.8.8.8", 80))
                ips.append(s.getsockname()[0])
        except OSError:
            ips.append("127.0.0.1")
    return ips


def resolve_pin() -> str:
    env_pin = os.environ.get("TABKEYS_PIN", "").strip()
    if env_pin:
        if not (len(env_pin) == 6 and env_pin.isascii() and env_pin.isdigit()):
            raise SystemExit("TABKEYS_PIN must be exactly 6 ASCII digits.")
        return env_pin
    return f"{secrets.randbelow(1_000_000):06d}"


def start_discovery_server(
    http_port: int,
    bind_host: str = "0.0.0.0",
    discovery_port: int = DISCOVERY_PORT,
) -> tuple[socket.socket, threading.Event] | None:
    """Reply to LAN UDP discovery probes with this PC's hostname and HTTP port."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(0.5)
    try:
        sock.bind((bind_host, discovery_port))
    except OSError:
        sock.close()
        return None
    stop_event = threading.Event()
    host_name = sanitize_device_name(socket.gethostname()) or "Windows PC"
    reply = json.dumps(
        {"app": "TabKeys", "name": host_name, "port": http_port, "version": APP_VERSION}
    ).encode("utf-8")

    def serve() -> None:
        while not stop_event.is_set():
            try:
                data, addr = sock.recvfrom(256)
            except socket.timeout:
                continue
            except OSError:
                break
            if data == DISCOVERY_MAGIC:
                try:
                    sock.sendto(reply, addr)
                except OSError:
                    pass
        sock.close()

    threading.Thread(target=serve, daemon=True).start()
    return sock, stop_event


def main() -> None:
    parser = argparse.ArgumentParser(description="Turn your tablet screen into a Windows PC keyboard.")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8765, help="Port to listen on (default: 8765)")
    parser.add_argument("--open-host", action="store_true", help="Open local QR pairing page in browser")
    parser.add_argument("--bluetooth", action="store_true", help="Also start optional Bluetooth Classic RFCOMM listener")
    args = parser.parse_args()

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    pin = resolve_pin()
    controller = InputController()
    bt_server = None
    bt_info: tuple[str, int] | None = None

    if args.host == "0.0.0.0":
        endpoints, bt_present, bt_connected = detect_network_info()
        ips_arg = None
    else:
        endpoints = [{"ip": args.host, "label": "LAN", "iface": ""}]
        bt_present = False
        bt_connected = False
        ips_arg = [args.host]

    server = TabKeysServer((args.host, args.port), pin, controller, lan_ips=ips_arg)
    discovery = start_discovery_server(args.port, bind_host=args.host)

    if args.bluetooth:
        try:
            from bt_server import BluetoothRfcommServer

            bt_server = BluetoothRfcommServer(
                server.auth,
                validate_input_payload,
                lambda action: dispatch_action(controller, action),
                controller.release_all,
            )
            bt_server.start()
            bt_info = (bt_server.address, bt_server.channel)
            server.bt_info = bt_info
        except OSError as exc:
            print(f"Bluetooth RFCOMM unavailable: {exc}")

    primary_ip = endpoints[0]["ip"]
    quick_url = f"http://{primary_ip}:{args.port}/?pin={pin}"
    host_url = f"http://127.0.0.1:{args.port}/host"

    print("TabKeys is running.")
    if controller.dry_run:
        print("Mode: DRY RUN (no OS keystrokes sent)")
    print()
    print(f"Pairing PIN: {pin}")
    print("Scan this QR code with your tablet camera:")
    print()
    print(qr.render_terminal(quick_url))
    print()
    print(f"Host QR page (this PC only): {host_url}")
    print("Available addresses:")
    for ep in endpoints:
        print(f"  [{ep['label']}] http://{ep['ip']}:{args.port}/")
    if bt_connected:
        print("Bluetooth PAN: connected (use the Bluetooth QR/URL above)")
    elif bt_present:
        print("Bluetooth PAN: ready (turn on Bluetooth tethering on tablet, connect Access point in Windows, then refresh /host)")
    if bt_info:
        print(f"Bluetooth RFCOMM: {bt_info[0]} channel {bt_info[1]}")
    print()
    print("Press Ctrl+C to stop. (Note: Windows Firewall may prompt once for Python.)")

    if args.open_host:
        webbrowser.open(host_url)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping TabKeys...")
    finally:
        if discovery:
            discovery[1].set()
        if bt_server:
            bt_server.stop()
        controller.release_all()
        server.server_close()


if __name__ == "__main__":
    sys.exit(main())
