"""Win32 SendInput keyboard and mouse injector (stdlib only, no dependencies)."""

from __future__ import annotations

import ctypes
import os
import struct
import sys
import time
from ctypes import wintypes
from pathlib import Path
from threading import Lock

CF_UNICODETEXT = 13
CF_HDROP = 15
GMEM_MOVEABLE = 0x0002

INPUT_MOUSE = 0
INPUT_KEYBOARD = 1

KEYEVENTF_EXTENDEDKEY = 0x0001
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_UNICODE = 0x0004

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_MIDDLEDOWN = 0x0020
MOUSEEVENTF_MIDDLEUP = 0x0040
MOUSEEVENTF_WHEEL = 0x0800

# Canonical key code -> (virtual_key, is_extended)
KEY_MAP: dict[str, tuple[int, bool]] = {
    # Letters
    **{chr(c): (c, False) for c in range(ord("A"), ord("Z") + 1)},
    # Top-row digits
    **{str(d): (ord(str(d)), False) for d in range(10)},
    # Function keys
    **{f"F{i}": (0x6F + i, False) for i in range(1, 13)},
    # Numpad
    **{f"Numpad{d}": (0x60 + d, False) for d in range(10)},
    "NumpadMultiply": (0x6A, False),
    "NumpadAdd": (0x6B, False),
    "NumpadSubtract": (0x6D, False),
    "NumpadDecimal": (0x6E, False),
    "NumpadDivide": (0x6F, True),
    "NumpadEnter": (0x0D, True),
    "NumLock": (0x90, True),
    # Whitespace & editing
    "Backspace": (0x08, False),
    "Tab": (0x09, False),
    "Enter": (0x0D, False),
    "Escape": (0x1B, False),
    "Space": (0x20, False),
    "CapsLock": (0x14, False),
    "PrintScreen": (0x2C, True),
    "ScrollLock": (0x91, False),
    "Pause": (0x13, False),
    "Insert": (0x2D, True),
    "Delete": (0x2E, True),
    "Home": (0x24, True),
    "End": (0x23, True),
    "PageUp": (0x21, True),
    "PageDown": (0x22, True),
    # Arrows
    "ArrowLeft": (0x25, True),
    "ArrowUp": (0x26, True),
    "ArrowRight": (0x27, True),
    "ArrowDown": (0x28, True),
    # Punctuation (US OEM virtual keys)
    "Backquote": (0xC0, False),
    "Minus": (0xBD, False),
    "Equal": (0xBB, False),
    "BracketLeft": (0xDB, False),
    "BracketRight": (0xDD, False),
    "Backslash": (0xDC, False),
    "Semicolon": (0xBA, False),
    "Quote": (0xDE, False),
    "Comma": (0xBC, False),
    "Period": (0xBE, False),
    "Slash": (0xBF, False),
    # Modifiers & system
    "ShiftLeft": (0xA0, False),
    "ShiftRight": (0xA1, True),
    "ControlLeft": (0xA2, False),
    "ControlRight": (0xA3, True),
    "AltLeft": (0xA4, False),
    "AltRight": (0xA5, True),
    "MetaLeft": (0x5B, True),
    "MetaRight": (0x5C, True),
    "ContextMenu": (0x5D, True),
    # Media
    "MediaPlayPause": (0xB3, True),
    "MediaNext": (0xB0, True),
    "MediaPrev": (0xB1, True),
    "MediaStop": (0xB2, True),
    "VolumeMute": (0xAD, True),
    "VolumeDown": (0xAE, True),
    "VolumeUp": (0xAF, True),
}

MODIFIER_MAP: dict[str, str] = {
    "ctrl": "ControlLeft",
    "shift": "ShiftLeft",
    "alt": "AltLeft",
    "win": "MetaLeft",
}

MOUSE_BUTTONS: dict[str, tuple[int, int]] = {
    "left": (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
    "right": (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
    "middle": (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
}

ULONG_PTR = ctypes.c_size_t


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [
        ("mi", MOUSEINPUT),
        ("ki", KEYBDINPUT),
        ("hi", HARDWAREINPUT),
    ]


class INPUT(ctypes.Structure):
    _fields_ = [
        ("type", wintypes.DWORD),
        ("union", _INPUT_UNION),
    ]


def _make_key_input(vk: int, scan: int = 0, flags: int = 0) -> INPUT:
    return INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(ki=KEYBDINPUT(wVk=vk, wScan=scan, dwFlags=flags, time=0, dwExtraInfo=0)),
    )


def _make_mouse_input(dx: int = 0, dy: int = 0, data: int = 0, flags: int = 0) -> INPUT:
    return INPUT(
        type=INPUT_MOUSE,
        union=_INPUT_UNION(mi=MOUSEINPUT(dx=dx, dy=dy, mouseData=data, dwFlags=flags, time=0, dwExtraInfo=0)),
    )


def build_hdrop_bytes(paths: list[str]) -> bytes:
    """Encode file paths as a Win32 CF_HDROP payload (DROPFILES + UTF-16LE double-null list)."""
    if not paths:
        raise ValueError("At least one file path is required")
    header = struct.pack("<IIIII", 20, 0, 0, 0, 1)  # pFiles=20, pt=(0,0), fNC=0, fWide=1
    body = b"".join(p.encode("utf-16-le") + b"\x00\x00" for p in paths) + b"\x00\x00"
    return header + body


def encode_unicode_units(text: str) -> list[int]:
    """Encode a Python string into UTF-16LE code units for KEYEVENTF_UNICODE."""
    raw = text.encode("utf-16-le")
    return [int.from_bytes(raw[i : i + 2], "little") for i in range(0, len(raw), 2)]


class InputController:
    """Thread-safe Windows SendInput controller with dry-run support."""

    def __init__(self, dry_run: bool | None = None) -> None:
        if dry_run is None:
            dry_run = os.environ.get("TABKEYS_DRY_RUN") == "1" or sys.platform != "win32"
        self.dry_run = dry_run
        self._lock = Lock()
        self._held_mods: set[str] = set()
        self.recorded: list[tuple] = []
        self.last_clipboard: str = ""
        self.last_clipboard_files: tuple[str, ...] = ()

        if not self.dry_run:
            self._send_input = ctypes.windll.user32.SendInput
            self._send_input.argtypes = (wintypes.UINT, ctypes.POINTER(INPUT), ctypes.c_int)
            self._send_input.restype = wintypes.UINT
            self._map_vk = ctypes.windll.user32.MapVirtualKeyW
            self._map_vk.argtypes = (wintypes.UINT, wintypes.UINT)
            self._map_vk.restype = wintypes.UINT
            self._init_clipboard_api()
        else:
            self._send_input = None
            self._map_vk = None

    def _init_clipboard_api(self) -> None:
        u32 = ctypes.windll.user32
        k32 = ctypes.windll.kernel32
        u32.OpenClipboard.argtypes = (wintypes.HWND,)
        u32.OpenClipboard.restype = wintypes.BOOL
        u32.EmptyClipboard.argtypes = ()
        u32.EmptyClipboard.restype = wintypes.BOOL
        u32.SetClipboardData.argtypes = (wintypes.UINT, ctypes.c_void_p)
        u32.SetClipboardData.restype = ctypes.c_void_p
        u32.CloseClipboard.argtypes = ()
        u32.CloseClipboard.restype = wintypes.BOOL
        k32.GlobalAlloc.argtypes = (wintypes.UINT, ctypes.c_size_t)
        k32.GlobalAlloc.restype = ctypes.c_void_p
        k32.GlobalLock.argtypes = (ctypes.c_void_p,)
        k32.GlobalLock.restype = ctypes.c_void_p
        k32.GlobalUnlock.argtypes = (ctypes.c_void_p,)
        k32.GlobalUnlock.restype = wintypes.BOOL
        k32.GlobalFree.argtypes = (ctypes.c_void_p,)
        k32.GlobalFree.restype = ctypes.c_void_p
        self._u32 = u32
        self._k32 = k32

    def _set_clipboard_raw(self, fmt: int, data: bytes) -> None:
        u32, k32 = self._u32, self._k32
        opened = False
        for _ in range(5):
            if u32.OpenClipboard(None):
                opened = True
                break
            time.sleep(0.015)
        if not opened:
            raise OSError("Could not open Windows clipboard (locked by another app).")
        hmem = None
        try:
            if not u32.EmptyClipboard():
                raise OSError("Could not clear Windows clipboard.")
            hmem = k32.GlobalAlloc(GMEM_MOVEABLE, len(data))
            if not hmem:
                raise OSError("Could not allocate clipboard memory.")
            ptr = k32.GlobalLock(hmem)
            if not ptr:
                raise OSError("Could not lock clipboard memory.")
            try:
                ctypes.memmove(ptr, data, len(data))
            finally:
                k32.GlobalUnlock(hmem)
            if not u32.SetClipboardData(fmt, hmem):
                raise OSError("Could not set Windows clipboard data.")
            hmem = None  # Ownership transferred to the OS.
        finally:
            if hmem:
                k32.GlobalFree(hmem)
            u32.CloseClipboard()

    def set_clipboard_text(self, text: str) -> None:
        """Place UTF-16LE text onto the Windows clipboard safely."""
        with self._lock:
            self.last_clipboard = text
            self.recorded.append(("clipboard", text))
            if self.dry_run:
                return
            self._set_clipboard_raw(CF_UNICODETEXT, text.encode("utf-16-le") + b"\x00\x00")

    def set_clipboard_files(self, paths: list[str]) -> None:
        """Place one or more file paths onto the Windows clipboard as CF_HDROP."""
        resolved = [str(Path(p).resolve()) for p in paths if p]
        if not resolved:
            raise ValueError("At least one file path is required")
        with self._lock:
            self.last_clipboard_files = tuple(resolved)
            self.recorded.append(("clipboard_files", tuple(resolved)))
            if self.dry_run:
                return
            self._set_clipboard_raw(CF_HDROP, build_hdrop_bytes(resolved))

    def _emit(self, events: list[INPUT]) -> None:
        if not events:
            return
        if self.dry_run:
            return
        arr = (INPUT * len(events))(*events)
        sent = self._send_input(len(events), arr, ctypes.sizeof(INPUT))
        if sent != len(events):
            raise OSError(f"SendInput injected {sent}/{len(events)} events (error {ctypes.get_last_error()})")

    def _key_event(self, key_code: str, down: bool) -> INPUT:
        vk, extended = KEY_MAP[key_code]
        scan = int(self._map_vk(vk, 0)) if self._map_vk else 0
        flags = KEYEVENTF_EXTENDEDKEY if extended else 0
        if not down:
            flags |= KEYEVENTF_KEYUP
        return _make_key_input(vk=vk, scan=scan, flags=flags)

    def set_modifier(self, mod: str, down: bool) -> None:
        if mod not in MODIFIER_MAP:
            raise ValueError(f"Unsupported modifier: {mod}")
        key_code = MODIFIER_MAP[mod]
        with self._lock:
            if down:
                self._held_mods.add(mod)
            else:
                self._held_mods.discard(mod)
            self.recorded.append(("mod", mod, down))
            self._emit([self._key_event(key_code, down)])

    def tap_key(self, code: str, mods: list[str] | None = None) -> None:
        if code not in KEY_MAP:
            raise ValueError(f"Unsupported key code: {code}")
        extra_mods: list[str] = []
        for m in mods or []:
            if m not in MODIFIER_MAP:
                raise ValueError(f"Unsupported modifier: {m}")
            if m not in self._held_mods and m not in extra_mods:
                extra_mods.append(m)

        with self._lock:
            # Re-check under lock so concurrent modifier toggles stay balanced.
            press_mods = [m for m in extra_mods if m not in self._held_mods]
            self.recorded.append(("key", code, tuple(mods or [])))
            if press_mods and not self.dry_run:
                # Stage modifier down -> key down/up -> modifier up so Electron/Chromium/Win+V register chords reliably.
                self._emit([self._key_event(MODIFIER_MAP[m], True) for m in press_mods])
                time.sleep(0.015)
                self._emit([self._key_event(code, True)])
                time.sleep(0.01)
                self._emit([self._key_event(code, False)])
                time.sleep(0.01)
                self._emit([self._key_event(MODIFIER_MAP[m], False) for m in reversed(press_mods)])
                return
            events: list[INPUT] = []
            for m in press_mods:
                events.append(self._key_event(MODIFIER_MAP[m], True))
            events.append(self._key_event(code, True))
            events.append(self._key_event(code, False))
            for m in reversed(press_mods):
                events.append(self._key_event(MODIFIER_MAP[m], False))
            self._emit(events)

    def type_text(self, text: str) -> None:
        units = encode_unicode_units(text)
        events: list[INPUT] = []
        for u in units:
            events.append(_make_key_input(vk=0, scan=u, flags=KEYEVENTF_UNICODE))
            events.append(_make_key_input(vk=0, scan=u, flags=KEYEVENTF_UNICODE | KEYEVENTF_KEYUP))
        with self._lock:
            self.recorded.append(("text", text))
            # Send in modest chunks to avoid hitting OS queue caps.
            for i in range(0, len(events), 64):
                self._emit(events[i : i + 64])

    def move_mouse(self, dx: int, dy: int) -> None:
        with self._lock:
            self.recorded.append(("mouse_move", dx, dy))
            self._emit([_make_mouse_input(dx=dx, dy=dy, flags=MOUSEEVENTF_MOVE)])

    def click_mouse(self, button: str) -> None:
        if button not in MOUSE_BUTTONS:
            raise ValueError(f"Unsupported button: {button}")
        down_flag, up_flag = MOUSE_BUTTONS[button]
        with self._lock:
            self.recorded.append(("mouse_click", button))
            self._emit([_make_mouse_input(flags=down_flag), _make_mouse_input(flags=up_flag)])

    def set_mouse_button(self, button: str, down: bool) -> None:
        if button not in MOUSE_BUTTONS:
            raise ValueError(f"Unsupported button: {button}")
        down_flag, up_flag = MOUSE_BUTTONS[button]
        with self._lock:
            self.recorded.append(("mouse_down" if down else "mouse_up", button))
            self._emit([_make_mouse_input(flags=down_flag if down else up_flag)])

    def scroll_mouse(self, dy: int) -> None:
        with self._lock:
            self.recorded.append(("mouse_scroll", dy))
            self._emit([_make_mouse_input(data=dy & 0xFFFFFFFF, flags=MOUSEEVENTF_WHEEL)])

    def release_all(self) -> None:
        with self._lock:
            held = list(self._held_mods)
            self._held_mods.clear()
            self.recorded.append(("release_all",))
            events = [self._key_event(MODIFIER_MAP[m], False) for m in MODIFIER_MAP if m in held]
            # Always release every modifier once as a safety net for out-of-band state.
            if not events:
                events = [self._key_event(code, False) for code in MODIFIER_MAP.values()]
            self._emit(events)
