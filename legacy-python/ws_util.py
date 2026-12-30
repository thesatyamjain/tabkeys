"""Minimal pure-stdlib RFC 6455 WebSocket framing helpers for TabKeys."""

from __future__ import annotations

import base64
import hashlib
import struct
from typing import BinaryIO

_WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

OP_CONTINUATION = 0x0
OP_TEXT = 0x1
OP_CLOSE = 0x8
OP_PING = 0x9
OP_PONG = 0xA


def accept_key(sec_websocket_key: str) -> str:
    """Compute the RFC 6455 Sec-WebSocket-Accept header value."""
    digest = hashlib.sha1((sec_websocket_key.strip() + _WS_GUID).encode("ascii")).digest()
    return base64.b64encode(digest).decode("ascii")


def encode_frame(opcode: int, payload: bytes = b"") -> bytes:
    """Encode an unmasked server-to-client WebSocket frame."""
    header = bytearray([0x80 | (opcode & 0x0F)])
    n = len(payload)
    if n < 126:
        header.append(n)
    elif n < 65536:
        header.append(126)
        header.extend(struct.pack("!H", n))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", n))
    return bytes(header) + payload


def _read_exact(stream: BinaryIO, count: int) -> bytes | None:
    buf = bytearray()
    while len(buf) < count:
        chunk = stream.read(count - len(buf))
        if not chunk:
            return None
        buf.extend(chunk)
    return bytes(buf)


def read_frame(stream: BinaryIO, max_payload: int = 8192) -> tuple[int, bytes] | None:
    """Read one masked client-to-server WebSocket frame, enforcing max_payload."""
    head = _read_exact(stream, 2)
    if head is None:
        return None
    b0, b1 = head[0], head[1]
    opcode = b0 & 0x0F
    masked = bool(b1 & 0x80)
    length = b1 & 0x7F
    if not masked:
        raise ValueError("Client WebSocket frame must be masked")
    if length == 126:
        ext = _read_exact(stream, 2)
        if ext is None:
            return None
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = _read_exact(stream, 8)
        if ext is None:
            return None
        length = struct.unpack("!Q", ext)[0]
    if length > max_payload:
        raise ValueError("WebSocket frame exceeds limit")
    mask = _read_exact(stream, 4)
    if mask is None:
        return None
    raw = _read_exact(stream, length) if length else b""
    if raw is None:
        return None
    data = bytes(b ^ mask[i & 3] for i, b in enumerate(raw))
    return opcode, data
