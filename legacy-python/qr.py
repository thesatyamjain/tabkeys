"""Minimal ISO/IEC 18004 QR code generator (Byte mode, EC Level L, Versions 1-5).

Zero external dependencies. Covers URLs up to 106 UTF-8 bytes.
"""

from __future__ import annotations

from html import escape

# Version -> (total_codewords, ec_codewords, data_codewords, max_bytes, align_pos)
_VERSIONS: dict[int, tuple[int, int, int, int, int | None]] = {
    1: (26, 7, 19, 17, None),
    2: (44, 10, 34, 32, 18),
    3: (70, 15, 55, 53, 22),
    4: (100, 20, 80, 78, 26),
    5: (134, 26, 108, 106, 30),
}

# GF(256) log/exp tables with primitive polynomial 0x11D
_EXP = [0] * 512
_LOG = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _rs_generator(degree: int) -> list[int]:
    poly = [1]
    for i in range(degree):
        root = _EXP[i]
        nxt = [0] * (len(poly) + 1)
        for j, coeff in enumerate(poly):
            nxt[j] ^= coeff
            nxt[j + 1] ^= _gf_mul(coeff, root)
        poly = nxt
    return poly


def rs_encode(data: list[int], ec_len: int) -> list[int]:
    """Compute Reed-Solomon error correction codewords over GF(256)."""
    gen = _rs_generator(ec_len)
    buf = data + [0] * ec_len
    for i in range(len(data)):
        factor = buf[i]
        if factor != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], factor)
    return buf[len(data) :]


def format_bits(mask: int) -> int:
    """Compute 15-bit format information for EC Level L (01) and given mask."""
    data = (0b01 << 3) | mask
    rem = data << 10
    for bit in range(14, 9, -1):
        if rem & (1 << bit):
            rem ^= 0x537 << (bit - 10)
    return ((data << 10) | rem) ^ 0x5412


def _mask_bit(mask: int, r: int, c: int) -> bool:
    if mask == 0:
        return (r + c) % 2 == 0
    if mask == 1:
        return r % 2 == 0
    if mask == 2:
        return c % 3 == 0
    if mask == 3:
        return (r + c) % 3 == 0
    if mask == 4:
        return (r // 2 + c // 3) % 2 == 0
    if mask == 5:
        return (r * c) % 2 + (r * c) % 3 == 0
    if mask == 6:
        return ((r * c) % 2 + (r * c) % 3) % 2 == 0
    return ((r + c) % 2 + (r * c) % 3) % 2 == 0


def _pick_version(byte_len: int) -> int:
    for v, info in _VERSIONS.items():
        if byte_len <= info[3]:
            return v
    raise ValueError(f"QR payload too long ({byte_len} bytes; max 106)")


def _encode_codewords(payload: bytes, version: int) -> list[int]:
    _, ec_len, data_len, _, _ = _VERSIONS[version]
    bits: list[int] = []

    def push(value: int, width: int) -> None:
        for i in range(width - 1, -1, -1):
            bits.append((value >> i) & 1)

    push(0b0100, 4)  # Byte mode
    push(len(payload), 8)  # 8-bit length for versions 1-9
    for b in payload:
        push(b, 8)
    # Terminator (up to 4 zero bits)
    push(0, min(4, data_len * 8 - len(bits)))
    # Pad to byte boundary
    while len(bits) % 8 != 0:
        bits.append(0)

    data = [0] * (len(bits) // 8)
    for i in range(len(data)):
        byte = 0
        for b in bits[i * 8 : i * 8 + 8]:
            byte = (byte << 1) | b
        data[i] = byte

    pad_bytes = (0xEC, 0x11)
    idx = 0
    while len(data) < data_len:
        data.append(pad_bytes[idx % 2])
        idx += 1

    return data + rs_encode(data, ec_len)


def _base_matrix(version: int) -> tuple[list[list[int]], list[list[bool]]]:
    size = 17 + 4 * version
    mat = [[0] * size for _ in range(size)]
    res = [[False] * size for _ in range(size)]

    def set_fn(r: int, c: int, val: int) -> None:
        mat[r][c] = val
        res[r][c] = True

    def place_finder(top: int, left: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = top + dr, left + dc
                if 0 <= r < size and 0 <= c < size:
                    in_outer = 0 <= dr <= 6 and 0 <= dc <= 6
                    on_border = dr in (0, 6) or dc in (0, 6)
                    in_core = 2 <= dr <= 4 and 2 <= dc <= 4
                    set_fn(r, c, 1 if (in_outer and (on_border or in_core)) else 0)

    place_finder(0, 0)
    place_finder(0, size - 7)
    place_finder(size - 7, 0)

    # Timing patterns
    for i in range(8, size - 8):
        val = 1 if i % 2 == 0 else 0
        set_fn(6, i, val)
        set_fn(i, 6, val)

    # Alignment pattern (single pattern at bottom-right for V2-V5)
    align = _VERSIONS[version][4]
    if align is not None:
        for dr in range(-2, 3):
            for dc in range(-2, 3):
                val = 1 if (abs(dr) == 2 or abs(dc) == 2 or (dr == 0 and dc == 0)) else 0
                set_fn(align + dr, align + dc, val)

    # Reserve format info areas (filled after masking)
    for i in range(9):
        res[8][i] = True
        res[i][8] = True
    for i in range(8):
        res[8][size - 1 - i] = True
        res[size - 1 - i][8] = True

    # Mandatory dark module
    set_fn(4 * version + 9, 8, 1)
    return mat, res


def _place_format_info(mat: list[list[int]], mask: int) -> None:
    size = len(mat)
    fmt = format_bits(mask)

    def bit(i: int) -> int:
        return (fmt >> i) & 1

    # Around top-left finder
    for i in range(6):
        mat[8][i] = bit(14 - i)
    mat[8][7] = bit(8)
    mat[8][8] = bit(7)
    mat[7][8] = bit(6)
    for i in range(6):
        mat[5 - i][8] = bit(5 - i)

    # Bottom-left & top-right strips
    for i in range(7):
        mat[size - 1 - i][8] = bit(14 - i)
    for i in range(8):
        mat[8][size - 8 + i] = bit(7 - i)


def _penalty(mat: list[list[int]]) -> int:
    size = len(mat)
    score = 0

    # N1: runs of 5+ same color in rows and columns
    for is_col in (False, True):
        for i in range(size):
            run_val = mat[0][i] if is_col else mat[i][0]
            run_len = 1
            for j in range(1, size):
                val = mat[j][i] if is_col else mat[i][j]
                if val == run_val:
                    run_len += 1
                else:
                    if run_len >= 5:
                        score += 3 + (run_len - 5)
                    run_val = val
                    run_len = 1
            if run_len >= 5:
                score += 3 + (run_len - 5)

    # N2: 2x2 same-color blocks
    for r in range(size - 1):
        for c in range(size - 1):
            v = mat[r][c]
            if mat[r][c + 1] == v and mat[r + 1][c] == v and mat[r + 1][c + 1] == v:
                score += 3

    # N3: finder-like patterns
    p1 = (1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0)
    p2 = (0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1)
    for r in range(size):
        row = mat[r]
        for c in range(size - 10):
            seg = tuple(row[c : c + 11])
            if seg == p1 or seg == p2:
                score += 40
    for c in range(size):
        for r in range(size - 10):
            seg = tuple(mat[r + k][c] for k in range(11))
            if seg == p1 or seg == p2:
                score += 40

    # N4: dark module balance
    dark = sum(sum(row) for row in mat)
    pct = (dark * 100) // (size * size)
    prev5 = (pct // 5) * 5
    score += min(abs(prev5 - 50) // 5, abs(prev5 + 5 - 50) // 5) * 10
    return score


def make_qr_matrix(text: str) -> list[list[int]]:
    """Return a 2D matrix of 0 (light) and 1 (dark) modules without quiet zone."""
    payload = text.encode("utf-8")
    version = _pick_version(len(payload))
    codewords = _encode_codewords(payload, version)
    bits = [(cw >> i) & 1 for cw in codewords for i in range(7, -1, -1)]
    base, reserved = _base_matrix(version)
    size = len(base)

    # Zigzag data placement
    bit_idx = 0
    col = size - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for c in (col, col - 1):
                if not reserved[r][c]:
                    base[r][c] = bits[bit_idx] if bit_idx < len(bits) else 0
                    bit_idx += 1
        col -= 2
        upward = not upward

    best_score = None
    best_mat = None
    for mask in range(8):
        cand = [row[:] for row in base]
        for r in range(size):
            for c in range(size):
                if not reserved[r][c] and _mask_bit(mask, r, c):
                    cand[r][c] ^= 1
        _place_format_info(cand, mask)
        sc = _penalty(cand)
        if best_score is None or sc < best_score:
            best_score = sc
            best_mat = cand
    return best_mat


def render_svg(text: str, margin: int = 4) -> str:
    """Render a crisp white-backed SVG QR code safe for direct camera scanning."""
    mat = make_qr_matrix(text)
    size = len(mat)
    total = size + margin * 2
    rects = []
    for r, row in enumerate(mat):
        for c, val in enumerate(row):
            if val:
                rects.append(f'<rect x="{c + margin}" y="{r + margin}" width="1" height="1"/>')
    label = escape(f"QR code for {text}", quote=True)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'shape-rendering="crispEdges" role="img" aria-label="{label}">'
        f'<rect width="{total}" height="{total}" fill="#ffffff"/>'
        f'<g fill="#111111">{"".join(rects)}</g></svg>'
    )


def render_terminal(text: str, margin: int = 2) -> str:
    """Render a QR code using Unicode half-blocks (two rows per terminal line)."""
    mat = make_qr_matrix(text)
    size = len(mat)
    padded_size = size + margin * 2

    def get(r: int, c: int) -> int:
        mr, mc = r - margin, c - margin
        if 0 <= mr < size and 0 <= mc < size:
            return mat[mr][mc]
        return 0

    lines: list[str] = []
    # White quiet-zone ink on dark terminals: block = light (0), space = dark (1)
    for r in range(0, padded_size, 2):
        chars: list[str] = []
        for c in range(padded_size):
            top = get(r, c)
            bot = get(r + 1, c) if r + 1 < padded_size else 0
            # Invert so light modules render bright and dark modules render dark on typical dark consoles.
            top_w = top == 0
            bot_w = bot == 0
            if top_w and bot_w:
                chars.append("█")
            elif top_w:
                chars.append("▀")
            elif bot_w:
                chars.append("▄")
            else:
                chars.append(" ")
        lines.append("".join(chars))
    return "\n".join(lines)
