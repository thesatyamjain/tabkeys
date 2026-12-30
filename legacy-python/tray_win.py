"""Native Windows desktop app + system-tray controller for TabKeys (pure stdlib)."""

from __future__ import annotations

import ctypes
import os
import secrets
import sys
import threading
import tkinter as tk
import tkinter.font as tkfont
import webbrowser
import winreg
from ctypes import wintypes
from pathlib import Path

_REPO_ROOT = str(Path(__file__).resolve().parent.parent)
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from input_win import InputController
import qr
import server
import updater
from version import APP_VERSION, RELEASES_PAGE_URL

WM_DESTROY = 0x0002
WM_COMMAND = 0x0111
WM_USER = 0x0400
WM_TRAYICON = WM_USER + 20
WM_SHOW_TABKEYS = WM_USER + 21
WM_LBUTTONDBLCLK = 0x0203
WM_RBUTTONUP = 0x0205

NIM_ADD = 0x00000000
NIM_DELETE = 0x00000002
NIF_MESSAGE = 0x00000001
NIF_ICON = 0x00000002
NIF_TIP = 0x00000004
MF_STRING = 0x00000000
MF_SEPARATOR = 0x00000800
TPM_BOTTOMALIGN = 0x0020
TPM_LEFTALIGN = 0x0000
IMAGE_ICON = 1
LR_LOADFROMFILE = 0x0010
LR_DEFAULTSIZE = 0x0040
IDI_APPLICATION = 32512
MB_OK = 0x00000000
MB_ICONINFORMATION = 0x00000040
DWMWA_USE_IMMERSIVE_DARK_MODE = 20
DWMWA_CAPTION_COLOR = 35
RUN_REG_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUN_REG_NAME = "TabKeys"

ID_SHOW = 1001
ID_COPY_PIN = 1002
ID_NEW_PIN = 1003
ID_OPEN_RECEIVED = 1004
ID_CHECK_UPDATE = 1005
ID_QUIT = 1006

# Design tokens (warm matte graphite hardware-companion palette, AA contrast verified)
BG = "#181715"
STAGE_BG = "#141311"
SURFACE = "#211f1c"
SURFACE_HI = "#2b2824"
SURFACE_HOVER = "#35312c"
SURFACE_PRESS = "#24211e"
HAIRLINE = "#2b2824"
BORDER = "#36322c"
BORDER_HI = "#4a443c"
INK = "#f2eee8"
INK_SOFT = "#c9c1b4"
DIM = "#a39b8e"
MUTED = "#8a8276"
ACCENT = "#e05a2b"
ACCENT_TEXT = "#e86435"
ACCENT_BTN = "#c94a1f"
ACCENT_BTN_HOVER = "#d85629"
ACCENT_BTN_PRESS = "#b23f19"
OK = "#4cd964"
OK_TINT = "#1e2e20"
OK_BORDER = "#2d5a34"
DANGER = "#f06d5e"
DANGER_TINT = "#34211e"
DANGER_BORDER = "#5c332d"
ACCENT_TINT = "#33221c"
QR_PAPER = "#fcfbf8"
QR_INK = "#161513"
FOCUS_RING = "#e86435"

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)


class WNDCLASSW(ctypes.Structure):
    _fields_ = [
        ("style", wintypes.UINT),
        ("lpfnWndProc", WNDPROC),
        ("cbClsExtra", ctypes.c_int),
        ("cbWndExtra", ctypes.c_int),
        ("hInstance", wintypes.HINSTANCE),
        ("hIcon", wintypes.HICON),
        ("hCursor", wintypes.HANDLE),
        ("hbrBackground", wintypes.HBRUSH),
        ("lpszMenuName", wintypes.LPCWSTR),
        ("lpszClassName", wintypes.LPCWSTR),
    ]


class NOTIFYICONDATAW(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("hWnd", wintypes.HWND),
        ("uID", wintypes.UINT),
        ("uFlags", wintypes.UINT),
        ("uCallbackMessage", wintypes.UINT),
        ("hIcon", wintypes.HICON),
        ("szTip", wintypes.WCHAR * 128),
        ("dwState", wintypes.DWORD),
        ("dwStateMask", wintypes.DWORD),
        ("szInfo", wintypes.WCHAR * 256),
        ("uVersion", wintypes.UINT),
        ("szInfoTitle", wintypes.WCHAR * 64),
        ("dwInfoFlags", wintypes.DWORD),
    ]


def _enable_dpi_awareness() -> None:
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass


def _colorref(hex_color: str) -> int:
    r = int(hex_color[1:3], 16)
    g = int(hex_color[3:5], 16)
    b = int(hex_color[5:7], 16)
    return (b << 16) | (g << 8) | r


def _apply_dark_titlebar(root: tk.Tk) -> None:
    try:
        root.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(root.winfo_id())
        if not hwnd:
            hwnd = root.winfo_id()
        dwm = ctypes.windll.dwmapi
        val = ctypes.c_int(1)
        dwm.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ctypes.byref(val), ctypes.sizeof(val))
        caption_color = ctypes.c_int(_colorref(BG))
        dwm.DwmSetWindowAttribute(hwnd, DWMWA_CAPTION_COLOR, ctypes.byref(caption_color), ctypes.sizeof(caption_color))
    except Exception:
        pass


def _autostart_command() -> str:
    if getattr(sys, "frozen", False):
        return f'"{sys.executable}" --minimized'
    vbs = Path(server.APP_DIR) / "TabKeys.vbs"
    if vbs.exists():
        return f'wscript.exe "{vbs}"'
    return f'"{sys.executable}" "{Path(__file__).resolve()}" --minimized'


def _is_autostart_enabled() -> bool:
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_REG_PATH, 0, winreg.KEY_READ) as key:
            winreg.QueryValueEx(key, RUN_REG_NAME)
            return True
    except OSError:
        return False


def _set_autostart(enabled: bool) -> None:
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_REG_PATH, 0, winreg.KEY_SET_VALUE) as key:
        if enabled:
            winreg.SetValueEx(key, RUN_REG_NAME, 0, winreg.REG_SZ, _autostart_command())
        else:
            try:
                winreg.DeleteValue(key, RUN_REG_NAME)
            except FileNotFoundError:
                pass


def _setup_win32():
    u32 = ctypes.windll.user32
    k32 = ctypes.windll.kernel32
    shell32 = ctypes.windll.shell32

    k32.GetModuleHandleW.argtypes = (wintypes.LPCWSTR,)
    k32.GetModuleHandleW.restype = wintypes.HMODULE
    u32.RegisterClassW.argtypes = (ctypes.POINTER(WNDCLASSW),)
    u32.RegisterClassW.restype = wintypes.ATOM
    u32.CreateWindowExW.argtypes = (
        wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
        ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
        wintypes.HWND, wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID,
    )
    u32.CreateWindowExW.restype = wintypes.HWND
    u32.DefWindowProcW.argtypes = (wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
    u32.DefWindowProcW.restype = LRESULT
    u32.LoadImageW.argtypes = (wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT)
    u32.LoadImageW.restype = wintypes.HANDLE
    u32.LoadIconW.argtypes = (wintypes.HINSTANCE, wintypes.LPCWSTR)
    u32.LoadIconW.restype = wintypes.HICON
    u32.CreatePopupMenu.restype = wintypes.HMENU
    u32.AppendMenuW.argtypes = (wintypes.HMENU, wintypes.UINT, ctypes.c_size_t, wintypes.LPCWSTR)
    u32.AppendMenuW.restype = wintypes.BOOL
    u32.DestroyMenu.argtypes = (wintypes.HMENU,)
    u32.GetCursorPos.argtypes = (ctypes.POINTER(wintypes.POINT),)
    u32.SetForegroundWindow.argtypes = (wintypes.HWND,)
    u32.TrackPopupMenu.argtypes = (
        wintypes.HMENU, wintypes.UINT, ctypes.c_int, ctypes.c_int,
        ctypes.c_int, wintypes.HWND, wintypes.LPVOID,
    )
    u32.PostQuitMessage.argtypes = (ctypes.c_int,)
    u32.PostMessageW.argtypes = (wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)
    u32.PostMessageW.restype = wintypes.BOOL
    u32.FindWindowW.argtypes = (wintypes.LPCWSTR, wintypes.LPCWSTR)
    u32.FindWindowW.restype = wintypes.HWND
    u32.ShowWindow.argtypes = (wintypes.HWND, ctypes.c_int)
    u32.ShowWindow.restype = wintypes.BOOL
    k32.GetConsoleWindow.restype = wintypes.HWND
    k32.GetConsoleProcessList.argtypes = (ctypes.POINTER(wintypes.DWORD), wintypes.DWORD)
    k32.GetConsoleProcessList.restype = wintypes.DWORD
    u32.DestroyWindow.argtypes = (wintypes.HWND,)
    u32.GetMessageW.argtypes = (ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT)
    u32.TranslateMessage.argtypes = (ctypes.POINTER(wintypes.MSG),)
    u32.DispatchMessageW.argtypes = (ctypes.POINTER(wintypes.MSG),)
    u32.MessageBoxW.argtypes = (wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.UINT)
    shell32.Shell_NotifyIconW.argtypes = (wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW))
    shell32.Shell_NotifyIconW.restype = wintypes.BOOL
    return u32, k32, shell32


def _rounded_points(x0: float, y0: float, x1: float, y1: float, r: float) -> list[float]:
    r = max(0.0, min(r, (x1 - x0) / 2.0, (y1 - y0) / 2.0))
    return [
        x0 + r, y0, x1 - r, y0, x1, y0, x1, y0 + r,
        x1, y1 - r, x1, y1, x1 - r, y1, x0 + r, y1,
        x0, y1, x0, y1 - r, x0, y0 + r, x0, y0,
    ]


def _draw_rounded_rect(canvas: tk.Canvas, x0: float, y0: float, x1: float, y1: float, r: float, **kwargs) -> int:
    return canvas.create_polygon(_rounded_points(x0, y0, x1, y1, r), smooth=True, **kwargs)


def _draw_logo(canvas: tk.Canvas, w: int, h: int) -> None:
    sx, sy = w / 36.0, h / 24.0
    canvas.create_rectangle(1 * sx, 1 * sy, 35 * sx, 23 * sy, fill=SURFACE_HI, outline=INK, width=max(1.2, 1.5 * sy))
    canvas.create_rectangle(5 * sx, 6 * sy, 10 * sx, 10 * sy, fill=INK, outline="")
    canvas.create_rectangle(12 * sx, 6 * sy, 17 * sx, 10 * sy, fill=INK, outline="")
    canvas.create_rectangle(19 * sx, 6 * sy, 31 * sx, 10 * sy, fill=ACCENT, outline="")
    canvas.create_rectangle(5 * sx, 13 * sy, 31 * sx, 18 * sy, fill=INK, outline="")


def _draw_qr_canvas(canvas: tk.Canvas, text: str, frame_size: int, margin: int = 3, bracket_color: str = ACCENT) -> None:
    canvas.delete("all")
    mat = qr.make_qr_matrix(text)
    n = len(mat)
    pad = max(12, frame_size // 15)
    qr_area = frame_size - pad * 2
    total = n + margin * 2
    # Snap module size to whole pixels so adjacent dark modules have zero hairline seams.
    cell = max(2, qr_area // total)
    actual = cell * total
    ox = (frame_size - actual) // 2
    oy = (frame_size - actual) // 2

    plate_pad = max(8, pad - 5)
    _draw_rounded_rect(canvas, plate_pad, plate_pad, frame_size - plate_pad, frame_size - plate_pad, max(10, frame_size // 18), fill=QR_PAPER, outline="")

    b_len = max(16, frame_size // 11)
    b_pad = 2
    bw = max(2, round(frame_size / 84))
    coords = [
        (b_pad, b_pad + b_len, b_pad, b_pad, b_pad + b_len, b_pad),
        (frame_size - b_pad - b_len, b_pad, frame_size - b_pad, b_pad, frame_size - b_pad, b_pad + b_len),
        (b_pad, frame_size - b_pad - b_len, b_pad, frame_size - b_pad, b_pad + b_len, frame_size - b_pad),
        (frame_size - b_pad - b_len, frame_size - b_pad, frame_size - b_pad, frame_size - b_pad, frame_size - b_pad, frame_size - b_pad - b_len),
    ]
    for c in coords:
        canvas.create_line(*c, fill=bracket_color, width=bw, capstyle="round", joinstyle="round")

    for r, row in enumerate(mat):
        y0 = oy + (r + margin) * cell
        y1 = y0 + cell
        for c, val in enumerate(row):
            if val:
                x0 = ox + (c + margin) * cell
                x1 = x0 + cell
                canvas.create_rectangle(x0, y0, x1, y1, fill=QR_INK, outline="")


def _format_pin(pin: str) -> str:
    return f"{pin[:3]} {pin[3:]}" if len(pin) == 6 else pin


class _RoundBtn(tk.Canvas):
    """Canvas-drawn rounded button with hover, pressed, and keyboard focus states."""

    def __init__(
        self,
        parent: tk.Widget,
        text: str,
        command,
        parent_bg: str,
        scale: float = 1.0,
        variant: str = "secondary",
        pad_x: int = 12,
        height: int = 30,
        radius: int = 7,
        font_spec: tuple = ("Segoe UI", 9, "bold"),
        width: int | None = None,
    ) -> None:
        self._text = text
        self._cmd = command
        self._variant = variant
        self._scale = scale
        self._radius = int(round(radius * scale))
        self._font = tkfont.Font(root=parent, family=font_spec[0], size=font_spec[1], weight=font_spec[2] if len(font_spec) > 2 else "normal")
        self._hovered = False
        self._pressed = False
        self._focused = False

        h = int(round(height * scale))
        w = int(round(width * scale)) if width is not None else max(int(round(48 * scale)), self._font.measure(text) + int(round(pad_x * 2 * scale)))
        super().__init__(parent, width=w, height=h, bg=parent_bg, highlightthickness=0, bd=0, cursor="hand2", takefocus=1)
        self._cw = w
        self._ch = h
        self._draw()

        self.bind("<Enter>", self._on_enter)
        self.bind("<Leave>", self._on_leave)
        self.bind("<ButtonPress-1>", self._on_press)
        self.bind("<ButtonRelease-1>", self._on_release)
        self.bind("<FocusIn>", self._on_focus_in)
        self.bind("<FocusOut>", self._on_focus_out)
        self.bind("<Return>", lambda _e: self._invoke())
        self.bind("<space>", lambda _e: self._invoke())
        self.bind("<Configure>", self._on_configure)

    def _palette(self) -> tuple[str, str, str]:
        if self._variant == "primary":
            fill = ACCENT_BTN_PRESS if self._pressed else (ACCENT_BTN_HOVER if self._hovered else ACCENT_BTN)
            edge = FOCUS_RING if self._focused else fill
            return fill, edge, "#fffaf5"
        if self._variant == "ghost":
            fill = SURFACE_PRESS if self._pressed else (SURFACE_HI if self._hovered else self.cget("bg"))
            edge = FOCUS_RING if self._focused else (BORDER if self._hovered else fill)
            fg = INK if (self._hovered or self._focused) else DIM
            return fill, edge, fg
        # secondary
        fill = SURFACE_PRESS if self._pressed else (SURFACE_HOVER if self._hovered else SURFACE_HI)
        edge = FOCUS_RING if self._focused else (BORDER_HI if self._hovered else BORDER)
        return fill, edge, INK

    def _draw(self) -> None:
        self.delete("all")
        fill, edge, fg = self._palette()
        _draw_rounded_rect(self, 1, 1, self._cw - 2, self._ch - 2, self._radius, fill=fill, outline=edge, width=1.5 if self._focused else 1)
        self.create_text(self._cw / 2, self._ch / 2, text=self._text, fill=fg, font=self._font)

    def _on_configure(self, event: tk.Event) -> None:
        if event.width > 4 and event.height > 4 and (event.width != self._cw or event.height != self._ch):
            self._cw = event.width
            self._ch = event.height
            self._draw()

    def _on_enter(self, _e) -> None:
        self._hovered = True
        self._draw()

    def _on_leave(self, _e) -> None:
        self._hovered = False
        self._pressed = False
        self._draw()

    def _on_press(self, _e) -> None:
        self._pressed = True
        self._draw()

    def _on_release(self, event: tk.Event) -> None:
        was_pressed = self._pressed
        self._pressed = False
        inside = 0 <= event.x <= self._cw and 0 <= event.y <= self._ch
        self._draw()
        if was_pressed and inside:
            self._invoke()

    def _on_focus_in(self, _e) -> None:
        self._focused = True
        self._draw()

    def _on_focus_out(self, _e) -> None:
        self._focused = False
        self._draw()

    def _invoke(self) -> None:
        if self._cmd:
            self._cmd()


def _draw_pill(canvas: tk.Canvas, x0: float, y0: float, x1: float, y1: float, fill: str, outline: str = "", width: float = 1.0) -> None:
    h = y1 - y0
    if h <= 0 or x1 <= x0:
        return
    r = h / 2.0
    if x1 - x0 < h:
        canvas.create_oval(x0, y0, x1, y1, fill=fill, outline=outline, width=width)
        return
    if outline and width > 0:
        # Outer stroke layer avoids internal seam between arcs and rectangle.
        canvas.create_oval(x0, y0, x0 + h, y1, fill=outline, outline="")
        canvas.create_oval(x1 - h, y0, x1, y1, fill=outline, outline="")
        canvas.create_rectangle(x0 + r, y0, x1 - r, y1, fill=outline, outline="")
        ix0, iy0, ix1, iy1 = x0 + width, y0 + width, x1 - width, y1 - width
        ih = max(0.0, iy1 - iy0)
        ir = ih / 2.0
        canvas.create_oval(ix0, iy0, ix0 + ih, iy1, fill=fill, outline="")
        canvas.create_oval(ix1 - ih, iy0, ix1, iy1, fill=fill, outline="")
        canvas.create_rectangle(ix0 + ir, iy0, ix1 - ir, iy1, fill=fill, outline="")
    else:
        canvas.create_oval(x0, y0, x0 + h, y1, fill=fill, outline="")
        canvas.create_oval(x1 - h, y0, x1, y1, fill=fill, outline="")
        canvas.create_rectangle(x0 + r, y0, x1 - r, y1, fill=fill, outline="")


class _ToggleSwitch(tk.Canvas):
    """Pill toggle switch matching TabKeys' tablet Options toggles."""

    def __init__(self, parent: tk.Widget, variable: tk.BooleanVar, command, parent_bg: str, scale: float = 1.0) -> None:
        self._var = variable
        self._cmd = command
        self._scale = scale
        self._hovered = False
        self._focused = False
        w = int(round(36 * scale))
        h = int(round(20 * scale))
        super().__init__(parent, width=w, height=h, bg=parent_bg, highlightthickness=0, bd=0, cursor="hand2", takefocus=1)
        self._cw = w
        self._ch = h
        self._draw()
        self.bind("<Enter>", lambda _e: self._set_hover(True))
        self.bind("<Leave>", lambda _e: self._set_hover(False))
        self.bind("<ButtonRelease-1>", lambda _e: self.toggle())
        self.bind("<FocusIn>", lambda _e: self._set_focus(True))
        self.bind("<FocusOut>", lambda _e: self._set_focus(False))
        self.bind("<Return>", lambda _e: self.toggle())
        self.bind("<space>", lambda _e: self.toggle())

    def _set_hover(self, state: bool) -> None:
        self._hovered = state
        self._draw()

    def _set_focus(self, state: bool) -> None:
        self._focused = state
        self._draw()

    def toggle(self) -> None:
        self._var.set(not self._var.get())
        self._draw()
        if self._cmd:
            self._cmd()

    def sync(self) -> None:
        self._draw()

    def _draw(self) -> None:
        self.delete("all")
        on = bool(self._var.get())
        track = (ACCENT_BTN_HOVER if self._hovered else ACCENT_BTN) if on else (SURFACE_HOVER if self._hovered else SURFACE_HI)
        edge = FOCUS_RING if self._focused else (track if on else BORDER_HI)
        stroke = 1.5 if self._focused else 1.0
        _draw_pill(self, 0, 1, self._cw - 1, self._ch - 1, fill=track, outline=edge, width=stroke)
        pad = max(3, int(round(3.5 * self._scale)))
        d = max(6, self._ch - 2 - pad * 2)
        y0 = (self._ch - d) / 2.0
        x0 = (self._cw - 1 - pad - d) if on else pad
        knob_fill = "#fffaf5" if on else DIM
        self.create_oval(x0, y0, x0 + d, y0 + d, fill=knob_fill, outline="")


class _SegmentedControl(tk.Frame):
    """Unified recessed segmented control for switching network interfaces."""

    def __init__(self, parent: tk.Widget, parent_bg: str, on_select, scale: float = 1.0) -> None:
        super().__init__(parent, bg=STAGE_BG, highlightbackground=HAIRLINE, highlightthickness=1, padx=3, pady=3)
        self._on_select = on_select
        self._scale = scale
        self._items: list[str] = []
        self._selected = 0
        self._hovered: int | None = None
        self._buttons: list[tk.Canvas] = []
        self._font = tkfont.Font(root=parent, family="Segoe UI", size=9, weight="bold")
        self._font_dim = tkfont.Font(root=parent, family="Segoe UI", size=9)

    def set_items(self, labels: list[str], selected: int) -> None:
        self._items = labels
        self._selected = max(0, min(selected, max(0, len(labels) - 1)))
        for b in self._buttons:
            b.destroy()
        self._buttons.clear()

        h = int(round(27 * self._scale))
        pad_x = int(round(14 * self._scale))
        for i, label in enumerate(labels):
            w = max(int(round(62 * self._scale)), self._font.measure(label) + pad_x * 2)
            c = tk.Canvas(self, width=w, height=h, bg=STAGE_BG, highlightthickness=0, bd=0, cursor="hand2", takefocus=1)
            c.pack(side="left", padx=(0 if i == 0 else 2, 0))
            c.bind("<ButtonRelease-1>", lambda _e, idx=i: self._on_select(idx))
            c.bind("<Return>", lambda _e, idx=i: self._on_select(idx))
            c.bind("<space>", lambda _e, idx=i: self._on_select(idx))
            c.bind("<Enter>", lambda _e, idx=i: self._set_hover(idx))
            c.bind("<Leave>", lambda _e, idx=i: self._clear_hover(idx))
            c.bind("<FocusIn>", lambda _e, idx=i: self._redraw_one(idx, focused=True))
            c.bind("<FocusOut>", lambda _e, idx=i: self._redraw_one(idx, focused=False))
            self._buttons.append(c)
        self.set_selected(self._selected)

    def _set_hover(self, idx: int) -> None:
        self._hovered = idx
        self._redraw_one(idx)

    def _clear_hover(self, idx: int) -> None:
        if self._hovered == idx:
            self._hovered = None
        self._redraw_one(idx)

    def set_selected(self, idx: int) -> None:
        self._selected = max(0, min(idx, max(0, len(self._buttons) - 1)))
        for i in range(len(self._buttons)):
            self._redraw_one(i)

    def _redraw_one(self, idx: int, focused: bool = False) -> None:
        if idx < 0 or idx >= len(self._buttons):
            return
        c = self._buttons[idx]
        c.delete("all")
        w = int(c.cget("width"))
        h = int(c.cget("height"))
        active = idx == self._selected
        hovered = idx == self._hovered
        r = max(5, int(round(6 * self._scale)))
        if active:
            _draw_rounded_rect(c, 0, 0, w - 1, h - 1, r, fill=SURFACE_HI, outline=FOCUS_RING if focused else BORDER_HI, width=1.5 if focused else 1)
            c.create_text(w / 2, h / 2, text=self._items[idx], fill=INK, font=self._font)
        else:
            if hovered or focused:
                _draw_rounded_rect(c, 0, 0, w - 1, h - 1, r, fill=SURFACE, outline=FOCUS_RING if focused else SURFACE, width=1)
            c.create_text(w / 2, h / 2, text=self._items[idx], fill=INK_SOFT if hovered else DIM, font=self._font_dim)


class TabKeysApp:
    def __init__(self, httpd: server.TabKeysServer, controller: InputController, pin: str, port: int, start_minimized: bool = False) -> None:
        self.httpd = httpd
        self.controller = controller
        self.pin = pin
        self.port = port
        self.endpoints: list[dict[str, str]] = []
        self.selected_idx = 0
        self.bt_present = False
        self.bt_connected = False
        self.on_quit_callback = None
        self._flashing = False
        self._flash_id: str | None = None
        self._last_connected = False
        self._ota_overlay: tk.Frame | None = None
        self._ota_after_id: str | None = None

        self.root = tk.Tk()
        # Stay hidden until the dark UI and network scan finish (no 200x200 white flash).
        self.root.withdraw()
        self.root.title(f"TabKeys v{APP_VERSION}")
        self.root.configure(bg=BG)
        self.root.resizable(False, False)
        self._scale = max(1.0, min(2.0, self.root.winfo_fpixels("1i") / 96.0))
        ico = server.STATIC_DIR / "tabkeys.ico"
        if ico.exists():
            try:
                self.root.iconbitmap(str(ico))
            except tk.TclError:
                pass

        self.root.protocol("WM_DELETE_WINDOW", self.hide)
        self.autostart_var = tk.BooleanVar(value=_is_autostart_enabled())
        self._build_ui()
        self.refresh_network()
        self._center()
        self.root.update_idletasks()
        if not start_minimized:
            self.root.attributes("-alpha", 0.0)
            self.root.deiconify()
            _apply_dark_titlebar(self.root)
            self.root.update()
            self.root.attributes("-alpha", 1.0)
        self._poll_clients()

    def _sc(self, px: int) -> int:
        return int(round(px * self._scale))

    def _center(self) -> None:
        self.root.update_idletasks()
        w = self.root.winfo_reqwidth()
        h = self.root.winfo_reqheight()
        x = (self.root.winfo_screenwidth() - w) // 2
        y = max(40, (self.root.winfo_screenheight() - h) // 2)
        self.root.geometry(f"{w}x{h}+{x}+{y}")

    def _build_ui(self) -> None:
        s = self._sc
        mono = "Cascadia Mono" if "Cascadia Mono" in tkfont.families(self.root) else "Consolas"
        self._ota_mono = mono
        self._qr_size = s(212)

        # Top split console: QR stage (left) + hairline + control deck (right)
        body = tk.Frame(self.root, bg=BG)
        body.pack(fill="both", expand=True)

        # --- Left: QR Pairing Stage (no outer card wrapper) ---
        stage = tk.Frame(body, bg=STAGE_BG, padx=s(24), pady=s(24))
        stage.pack(side="left", fill="y")

        self.qr_canvas = tk.Canvas(stage, width=self._qr_size, height=self._qr_size, bg=STAGE_BG, highlightthickness=0, cursor="hand2")
        self.qr_canvas.pack()
        self.qr_canvas.bind("<Button-1>", lambda _e: self.copy_url())

        self.url_label = tk.Label(stage, text="", bg=STAGE_BG, fg=INK, font=(mono, 9, "bold"), cursor="hand2")
        self.url_label.pack(pady=(s(10), s(2)))
        self.url_label.bind("<Button-1>", lambda _e: self.copy_url())

        self.qr_hint = tk.Label(stage, text="Click QR to copy link", bg=STAGE_BG, fg=MUTED, font=("Segoe UI", 8), cursor="hand2")
        self.qr_hint.pack()
        self.qr_hint.bind("<Button-1>", lambda _e: self.copy_url())

        tk.Frame(body, bg=HAIRLINE, width=1).pack(side="left", fill="y")

        # --- Right: Control Deck (open hairline rhythm, zero nested cards) ---
        deck = tk.Frame(body, bg=BG, padx=s(24), pady=s(20), width=s(364), height=s(318))
        deck.pack(side="left", fill="both", expand=True)
        deck.pack_propagate(False)

        header = tk.Frame(deck, bg=BG)
        header.pack(fill="x")
        lw, lh = s(28), s(19)
        logo = tk.Canvas(header, width=lw, height=lh, bg=BG, highlightthickness=0)
        logo.pack(side="left", pady=(s(2), 0))
        _draw_logo(logo, lw, lh)
        tk.Label(header, text="TabKeys", bg=BG, fg=INK, font=("Segoe UI", 15, "bold")).pack(side="left", padx=(s(8), 0))
        tk.Label(header, text=f"v{APP_VERSION}", bg=BG, fg=MUTED, font=(mono, 8)).pack(side="left", padx=(s(7), 0), pady=(s(5), 0))
        _RoundBtn(header, "Update", self.check_update, BG, self._scale, variant="ghost", pad_x=9, height=26, font_spec=("Segoe UI", 8, "bold")).pack(side="right", padx=(s(4), 0), pady=(s(2), 0))
        _RoundBtn(header, "Refresh", self.refresh_network, BG, self._scale, variant="ghost", pad_x=9, height=26, font_spec=("Segoe UI", 8, "bold")).pack(side="right", pady=(s(2), 0))

        tk.Frame(deck, bg=HAIRLINE, height=1).pack(fill="x", pady=(s(14), s(14)))

        # Live connection readout
        status_wrap = tk.Frame(deck, bg=BG)
        status_wrap.pack(fill="x")
        status_top = tk.Frame(status_wrap, bg=BG)
        status_top.pack(fill="x")
        ds = s(8)
        self.status_dot = tk.Canvas(status_top, width=ds + 2, height=ds + 2, bg=BG, highlightthickness=0)
        self.status_dot.pack(side="left", pady=(s(2), 0))
        self.dot_id = self.status_dot.create_oval(1, 1, ds + 1, ds + 1, fill=MUTED, outline="")
        self.status_title = tk.Label(status_top, text="Waiting to pair", bg=BG, fg=INK, font=("Segoe UI", 11, "bold"), anchor="w")
        self.status_title.pack(side="left", padx=(s(8), 0))
        self.status_sub = tk.Label(status_wrap, text="Scan the QR code in TabKeys", bg=BG, fg=DIM, font=("Segoe UI", 9), anchor="w")
        self.status_sub.pack(fill="x", padx=(ds + s(10), 0), pady=(s(2), 0))

        # Recessed PIN strip (single rounded container drawn via Canvas outline)
        pin_h = s(58)
        pin_shell = tk.Frame(deck, bg=BG)
        pin_shell.pack(fill="x", pady=(s(16), s(14)))
        self._pin_bg = tk.Canvas(pin_shell, height=pin_h, bg=BG, highlightthickness=0)
        self._pin_bg.pack(fill="x")
        pin_inner = tk.Frame(self._pin_bg, bg=SURFACE)
        pin_inner.place(relx=0, rely=0.5, relwidth=1.0, anchor="w", x=s(14), width=-s(28))

        def _paint_pin_shell(event: tk.Event) -> None:
            self._pin_bg.delete("bg_rect")
            _draw_rounded_rect(self._pin_bg, 1, 1, event.width - 2, event.height - 2, s(10), fill=SURFACE, outline=BORDER, width=1, tags="bg_rect")
            self._pin_bg.tag_lower("bg_rect")

        self._pin_bg.bind("<Configure>", _paint_pin_shell)

        tk.Label(pin_inner, text="PIN", bg=SURFACE, fg=MUTED, font=("Segoe UI", 9, "bold")).pack(side="left")
        self.pin_label = tk.Label(pin_inner, text=_format_pin(self.pin), bg=SURFACE, fg=ACCENT_TEXT, font=(mono, 19, "bold"))
        self.pin_label.pack(side="left", padx=(s(10), 0))
        _RoundBtn(pin_inner, "New", self.regenerate_pin, SURFACE, self._scale, variant="secondary", pad_x=10, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="right", padx=(s(6), 0))
        _RoundBtn(pin_inner, "Copy", self.copy_pin, SURFACE, self._scale, variant="secondary", pad_x=10, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="right")

        # Network segmented control
        iface_row = tk.Frame(deck, bg=BG)
        iface_row.pack(fill="x")
        tk.Label(iface_row, text="Network", bg=BG, fg=DIM, font=("Segoe UI", 9)).pack(side="left")
        self.iface_ctrl = _SegmentedControl(iface_row, BG, self.select_iface, scale=self._scale)
        self.iface_ctrl.pack(side="right")

        # Concise transport note (never wraps into a noisy prose paragraph)
        self.net_hint = tk.Label(deck, text="", bg=BG, fg=DIM, font=("Segoe UI", 8), anchor="w")
        self.net_hint.pack(fill="x", pady=(s(12), 0))
        self.bt_detail = tk.Label(deck, text="", bg=BG, fg=MUTED, font=(mono, 8), anchor="w")
        self.bt_detail.pack(fill="x", pady=(s(2), 0))

        # --- Bottom Utility Footer ---
        tk.Frame(self.root, bg=HAIRLINE, height=1).pack(fill="x")
        footer = tk.Frame(self.root, bg=STAGE_BG, padx=s(20), pady=s(11))
        footer.pack(fill="x")

        auto_wrap = tk.Frame(footer, bg=STAGE_BG, cursor="hand2")
        auto_wrap.pack(side="left")
        self.autostart_toggle = _ToggleSwitch(auto_wrap, self.autostart_var, self.toggle_autostart, STAGE_BG, scale=self._scale)
        self.autostart_toggle.pack(side="left")
        auto_lbl = tk.Label(auto_wrap, text="Start with Windows", bg=STAGE_BG, fg=INK_SOFT, font=("Segoe UI", 9), cursor="hand2")
        auto_lbl.pack(side="left", padx=(s(9), 0))
        auto_lbl.bind("<ButtonRelease-1>", lambda _e: self.autostart_toggle.toggle())

        btns = tk.Frame(footer, bg=STAGE_BG)
        btns.pack(side="right")
        _RoundBtn(btns, "Copy URL", self.copy_url, STAGE_BG, self._scale, variant="secondary", pad_x=11, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="left", padx=(0, s(6)))
        _RoundBtn(btns, "Received", self.open_received, STAGE_BG, self._scale, variant="secondary", pad_x=11, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="left", padx=(0, s(6)))
        _RoundBtn(btns, "Hide", self.hide, STAGE_BG, self._scale, variant="secondary", pad_x=11, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="left", padx=(0, s(6)))
        _RoundBtn(btns, "Quit", self.quit, STAGE_BG, self._scale, variant="ghost", pad_x=10, height=28, font_spec=("Segoe UI", 8, "bold")).pack(side="left")

    def _current_endpoint(self) -> dict[str, str]:
        if not self.endpoints:
            return {"ip": "127.0.0.1", "label": "Local", "iface": ""}
        idx = min(self.selected_idx, len(self.endpoints) - 1)
        return self.endpoints[idx]

    def _update_status_line(self) -> None:
        if self._flashing:
            return
        devices = self.httpd.auth.active_devices(10.0)
        connected = bool(devices)
        if devices:
            if len(devices) == 1:
                d = devices[0]
                title = d["name"]
                sub = f"Connected at {d['ip']}" if d["ip"] else "Connected"
            else:
                names = ", ".join(d["name"] for d in devices[:2])
                extra = f" (+{len(devices) - 2})" if len(devices) > 2 else ""
                title = f"{len(devices)} devices connected"
                sub = f"{names}{extra}"
            self.status_title.configure(text=title, fg=INK)
            self.status_sub.configure(text=sub, fg=OK)
            self.status_dot.itemconfigure(self.dot_id, fill=OK)
        else:
            self.status_title.configure(text="Waiting to pair", fg=INK)
            self.status_sub.configure(text="Scan the QR code in TabKeys", fg=DIM)
            self.status_dot.itemconfigure(self.dot_id, fill=MUTED)
        if connected != self._last_connected:
            self._last_connected = connected
            self._render_selected()

    def _update_net_hint(self) -> None:
        if self.bt_connected:
            self.net_hint.configure(text="Bluetooth PAN connected", fg=OK)
        elif self.bt_present:
            self.net_hint.configure(text="Bluetooth ready (enable tethering on tablet)", fg=DIM)
        else:
            self.net_hint.configure(text="Same Wi-Fi, hotspot, or USB tethering", fg=DIM)
        if self.httpd.bt_info:
            self.bt_detail.configure(text=f"RFCOMM {self.httpd.bt_info[0]} (ch {self.httpd.bt_info[1]})")
        else:
            self.bt_detail.configure(text="")

    def _poll_clients(self) -> None:
        self._update_status_line()
        self.root.after(2500, self._poll_clients)

    def _render_selected(self) -> None:
        ep = self._current_endpoint()
        plain = f"http://{ep['ip']}:{self.port}/"
        full = f"{plain}?pin={self.pin}"
        bracket = OK if self._last_connected else ACCENT
        _draw_qr_canvas(self.qr_canvas, full, frame_size=self._qr_size, bracket_color=bracket)
        self.url_label.configure(text=plain)
        self.iface_ctrl.set_selected(self.selected_idx)
        self._update_net_hint()

    def select_iface(self, idx: int) -> None:
        self.selected_idx = idx
        self._render_selected()

    def refresh_network(self) -> None:
        self.endpoints, self.bt_present, self.bt_connected = server.detect_network_info()
        if self.selected_idx >= len(self.endpoints):
            self.selected_idx = 0
        labels = [ep["label"] for ep in self.endpoints] or ["Local"]
        self.iface_ctrl.set_items(labels, self.selected_idx)
        self._render_selected()

    def regenerate_pin(self) -> None:
        new_pin = f"{secrets.randbelow(1_000_000):06d}"
        self.pin = new_pin
        self.controller.release_all()
        self.httpd.auth.rotate_pin(new_pin)
        self.pin_label.configure(text=_format_pin(new_pin))
        self._last_connected = False
        self._render_selected()
        self._flash("PIN rotated", "Old tablet sessions signed out")

    def toggle_autostart(self) -> None:
        try:
            _set_autostart(bool(self.autostart_var.get()))
            msg = "Enabled at Windows sign-in" if self.autostart_var.get() else "Removed from Windows sign-in"
            self._flash("Startup updated", msg)
        except OSError as exc:
            self.autostart_var.set(_is_autostart_enabled())
            self.autostart_toggle.sync()
            self._flash("Startup unchanged", str(exc))

    def _flash(self, title: str, subtitle: str = "", qr_msg: str | None = None) -> None:
        if self._flash_id:
            try:
                self.root.after_cancel(self._flash_id)
            except tk.TclError:
                pass
        self._flashing = True
        self.status_title.configure(text=title, fg=INK)
        self.status_sub.configure(text=subtitle, fg=OK if subtitle else DIM)
        if qr_msg:
            self.qr_hint.configure(text=qr_msg, fg=OK)

        def done() -> None:
            self._flash_id = None
            self._flashing = False
            self.qr_hint.configure(text="Click QR to copy link", fg=MUTED)
            self._update_status_line()

        self._flash_id = self.root.after(1800, done)

    def copy_pin(self) -> None:
        try:
            self.controller.set_clipboard_text(self.pin)
            self._flash("PIN copied", f"{_format_pin(self.pin)} on clipboard")
        except OSError:
            self._flash("Clipboard busy", "Try again in a moment")

    def copy_url(self) -> None:
        ep = self._current_endpoint()
        url = f"http://{ep['ip']}:{self.port}/?pin={self.pin}"
        try:
            self.controller.set_clipboard_text(url)
            self._flash("Link copied", "Auto-pair URL on clipboard", qr_msg="Copied to clipboard")
        except OSError:
            self._flash("Clipboard busy", "Try again in a moment")

    def open_received(self) -> None:
        self.httpd.received_dir.mkdir(parents=True, exist_ok=True)
        os.startfile(str(self.httpd.received_dir))

    def _close_ota_overlay(self) -> None:
        if self._ota_after_id:
            try:
                self.root.after_cancel(self._ota_after_id)
            except tk.TclError:
                pass
            self._ota_after_id = None
        if self._ota_overlay is not None:
            self._ota_overlay.destroy()
            self._ota_overlay = None

    def _draw_ota_glyph(self, canvas: tk.Canvas, kind: str) -> None:
        canvas.delete("all")
        s = self._sc
        size = s(56)
        color = OK if kind == "ok" else (DANGER if kind == "error" else ACCENT_TEXT)
        ring_bg = OK_TINT if kind == "ok" else (DANGER_TINT if kind == "error" else ACCENT_TINT)
        canvas.create_oval(s(4), s(4), size - s(4), size - s(4), fill=ring_bg, outline=color, width=max(2, s(2)))
        sw = max(2.5, 3.0 * self._scale)
        if kind == "ok":
            canvas.create_line(s(18), s(29), s(25), s(36), s(39), s(20), fill=color, width=sw, capstyle="round", joinstyle="round")
        elif kind == "error":
            canvas.create_line(s(20), s(20), s(36), s(36), fill=color, width=sw, capstyle="round")
            canvas.create_line(s(36), s(20), s(20), s(36), fill=color, width=sw, capstyle="round")
        else:
            canvas.create_line(s(28), s(16), s(28), s(35), fill=color, width=sw, capstyle="round")
            canvas.create_line(s(20), s(28), s(28), s(36), s(36), s(28), fill=color, width=sw, capstyle="round", joinstyle="round")

    def _show_ota_card(
        self,
        kind: str,
        title: str,
        detail: str,
        primary: tuple[str, object] | None = None,
        secondary: tuple[str, object] | None = None,
        show_progress: bool = False,
        auto_close_ms: int = 0,
    ) -> dict[str, tk.Widget]:
        self._close_ota_overlay()
        s = self._sc
        card_w = s(368)
        border = DANGER_BORDER if kind == "error" else (OK_BORDER if kind == "ok" else BORDER)
        overlay = tk.Frame(self.root, bg=BG)
        overlay.place(relx=0, rely=0, relwidth=1, relheight=1)
        card = tk.Frame(overlay, bg=SURFACE, highlightbackground=border, highlightthickness=1, padx=s(28), pady=s(24))
        card.place(relx=0.5, rely=0.5, anchor="center", width=card_w)

        gs = s(56)
        glyph = tk.Canvas(card, width=gs, height=gs, bg=SURFACE, highlightthickness=0)
        glyph.pack()
        self._draw_ota_glyph(glyph, kind)

        tk.Label(card, text=title, bg=SURFACE, fg=INK, font=("Segoe UI", 14, "bold")).pack(pady=(s(12), s(4)))
        detail_lbl = tk.Label(
            card,
            text=detail,
            bg=SURFACE,
            fg=DIM,
            font=(self._ota_mono if kind in ("ok", "update") else "Segoe UI", 9),
            wraplength=s(300),
            justify="center",
        )
        detail_lbl.pack()

        widgets: dict[str, tk.Widget] = {"detail": detail_lbl}
        if show_progress:
            tw, th = s(310), s(8)
            track = tk.Canvas(card, width=tw, height=th, bg=SURFACE, highlightthickness=0)
            track.pack(pady=(s(16), 0))
            _draw_pill(track, 0, 0, tw, th, fill=STAGE_BG)
            widgets["track"] = track
            widgets["track_w"] = tw  # type: ignore[assignment]
            widgets["track_h"] = th  # type: ignore[assignment]

        if primary or secondary:
            row = tk.Frame(card, bg=SURFACE)
            row.pack(fill="x", pady=(s(18), 0))
            inner_w = 310
            btn_w = 151 if (primary and secondary) else inner_w
            if secondary:
                _RoundBtn(row, secondary[0], secondary[1], SURFACE, self._scale, variant="secondary", height=34, width=btn_w).pack(side="left", padx=(0, s(8) if primary else 0))
            if primary:
                _RoundBtn(row, primary[0], primary[1], SURFACE, self._scale, variant="primary", height=34, width=btn_w).pack(side="left")

        self._ota_overlay = overlay
        if auto_close_ms > 0:
            self._ota_after_id = self.root.after(auto_close_ms, self._close_ota_overlay)
        return widgets

    def check_update(self) -> None:
        self._show_ota_card("update", "Checking for Updates", "Contacting GitHub Releases...")

        def worker() -> None:
            info = updater.check_for_update(APP_VERSION)
            self.root.after(0, lambda: self._handle_update_result(info))

        threading.Thread(target=worker, daemon=True).start()

    def _handle_update_result(self, info: dict) -> None:
        if not info.get("ok"):
            err = info.get("error", "Could not check GitHub Releases.")
            page_url = info.get("page_url", RELEASES_PAGE_URL)
            if info.get("private_or_unavailable"):
                self._show_ota_card(
                    "error",
                    "Releases Unavailable",
                    err,
                    primary=("Open Releases", lambda: (self._close_ota_overlay(), webbrowser.open(page_url))),
                    secondary=("Close", self._close_ota_overlay),
                )
            else:
                self._show_ota_card(
                    "error",
                    "Update Check Failed",
                    err,
                    primary=("Retry", self.check_update),
                    secondary=("Close", self._close_ota_overlay),
                )
            return

        if not info.get("available"):
            self._show_ota_card(
                "ok",
                "Up to Date",
                f"TabKeys v{APP_VERSION} is the latest version.",
                primary=("Done", self._close_ota_overlay),
                auto_close_ms=2200,
            )
            return

        latest = info.get("latest", "")
        page_url = info.get("page_url", RELEASES_PAGE_URL)
        is_onedir = (server.APP_DIR / "_internal").is_dir()
        asset_info = info.get("setup") if is_onedir else info.get("exe")
        if getattr(sys, "frozen", False) and asset_info and asset_info.get("url"):
            self._show_ota_card(
                "update",
                "Update Available",
                f"v{APP_VERSION} to v{latest}",
                primary=("Install Update", lambda: self._start_ota_download(latest, asset_info, is_onedir)),
                secondary=("Later", self._close_ota_overlay),
            )
            return

        self._show_ota_card(
            "update",
            "Update Available",
            f"v{APP_VERSION} to v{latest}",
            primary=("Open Releases", lambda: (self._close_ota_overlay(), webbrowser.open(page_url))),
            secondary=("Later", self._close_ota_overlay),
        )

    def _start_ota_download(self, latest: str, asset_info: dict, is_onedir: bool) -> None:
        widgets = self._show_ota_card(
            "update",
            f"Downloading v{latest}",
            "0%  Verifies SHA-256",
            show_progress=True,
        )
        track: tk.Canvas = widgets["track"]  # type: ignore[assignment]
        detail_lbl: tk.Label = widgets["detail"]  # type: ignore[assignment]
        tw: int = widgets["track_w"]  # type: ignore[assignment]
        th: int = widgets["track_h"]  # type: ignore[assignment]
        last_pct = [-1]

        def on_progress(done: int, total: int) -> None:
            if total <= 0:
                return
            pct = min(100, int(done * 100 / total))
            if pct != last_pct[0] and (pct % 2 == 0 or pct == 100):
                last_pct[0] = pct
                w = max(th, int(tw * pct / 100)) if pct > 0 else 0
                text = "Verifying SHA-256..." if pct >= 100 else f"{pct}%  {done / (1024 * 1024):.1f} / {total / (1024 * 1024):.1f} MB"

                def ui() -> None:
                    if self._ota_overlay is not None:
                        track.delete("all")
                        _draw_pill(track, 0, 0, tw, th, fill=STAGE_BG)
                        if w > 0:
                            _draw_pill(track, 0, 0, w, th, fill=ACCENT)
                        detail_lbl.configure(text=text)

                self.root.after(0, ui)

        def dl_worker() -> None:
            try:
                fname = f".TabKeys-Setup-{latest}.exe" if is_onedir else f".TabKeys-{latest}.exe"
                dest = server.APP_DIR / fname
                updater.download_verified_asset(
                    asset_info["url"],
                    dest,
                    expected_digest=asset_info.get("digest", ""),
                    progress_cb=on_progress,
                )
                self.root.after(0, lambda: self._finish_exe_update(dest, is_onedir=is_onedir))
            except Exception as exc:
                self.root.after(
                    0,
                    lambda: self._show_ota_card(
                        "error",
                        "Update Failed",
                        str(exc),
                        primary=("Retry", lambda: self._start_ota_download(latest, asset_info, is_onedir)),
                        secondary=("Close", self._close_ota_overlay),
                    ),
                )

        threading.Thread(target=dl_worker, daemon=True).start()

    def _finish_exe_update(self, new_exe, is_onedir: bool = False) -> None:
        self._show_ota_card("ok", "Installing Update", "Restarting TabKeys...")
        if is_onedir:
            updater.launch_windows_installer_update(new_exe)
        else:
            updater.apply_windows_exe_update(new_exe)
        self.root.after(450, self.quit)

    def show(self) -> None:
        self.root.deiconify()
        self.root.lift()
        _apply_dark_titlebar(self.root)
        try:
            self.root.focus_force()
        except tk.TclError:
            pass

    def hide(self) -> None:
        self.root.withdraw()

    def quit(self) -> None:
        if self.on_quit_callback:
            self.on_quit_callback()
        self.root.quit()


def _start_tray_thread(app: TabKeysApp):
    u32, k32, shell32 = _setup_win32()
    state = {"hwnd": None, "nid": None}

    def run_tray() -> None:
        ico_path = server.STATIC_DIR / "tabkeys.ico"
        hicon = None
        if ico_path.exists():
            hicon = u32.LoadImageW(None, str(ico_path), IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
        if not hicon:
            hicon = u32.LoadIconW(None, ctypes.cast(IDI_APPLICATION, wintypes.LPCWSTR))

        def show_menu(hwnd: int) -> None:
            menu = u32.CreatePopupMenu()
            u32.AppendMenuW(menu, MF_STRING, ID_SHOW, "Show TabKeys")
            u32.AppendMenuW(menu, MF_STRING, ID_COPY_PIN, f"Copy PIN ({app.pin})")
            u32.AppendMenuW(menu, MF_STRING, ID_NEW_PIN, "New PIN (Sign out tablets)")
            u32.AppendMenuW(menu, MF_STRING, ID_OPEN_RECEIVED, "Open Received Folder")
            u32.AppendMenuW(menu, MF_STRING, ID_CHECK_UPDATE, "Check for Updates")
            u32.AppendMenuW(menu, MF_SEPARATOR, 0, None)
            u32.AppendMenuW(menu, MF_STRING, ID_QUIT, "Quit TabKeys")
            pt = wintypes.POINT()
            u32.GetCursorPos(ctypes.byref(pt))
            u32.SetForegroundWindow(hwnd)
            u32.TrackPopupMenu(menu, TPM_BOTTOMALIGN | TPM_LEFTALIGN, pt.x, pt.y, 0, hwnd, None)
            u32.DestroyMenu(menu)

        def wnd_proc(hwnd, msg, wparam, lparam):
            if msg == WM_TRAYICON:
                if lparam == WM_RBUTTONUP:
                    show_menu(hwnd)
                elif lparam == WM_LBUTTONDBLCLK:
                    app.root.after(0, app.show)
                return 0
            if msg == WM_SHOW_TABKEYS:
                app.root.after(0, app.show)
                return 0
            if msg == WM_COMMAND:
                cmd = wparam & 0xFFFF
                if cmd == ID_SHOW:
                    app.root.after(0, app.show)
                elif cmd == ID_COPY_PIN:
                    app.root.after(0, app.copy_pin)
                elif cmd == ID_NEW_PIN:
                    app.root.after(0, app.regenerate_pin)
                elif cmd == ID_OPEN_RECEIVED:
                    app.root.after(0, app.open_received)
                elif cmd == ID_CHECK_UPDATE:
                    app.root.after(0, app.show)
                    app.root.after(50, app.check_update)
                elif cmd == ID_QUIT:
                    app.root.after(0, app.quit)
                return 0
            if msg == WM_DESTROY:
                u32.PostQuitMessage(0)
                return 0
            return u32.DefWindowProcW(hwnd, msg, wparam, lparam)

        proc = WNDPROC(wnd_proc)
        hinst = k32.GetModuleHandleW(None)
        cls_name = "TabKeysTrayWindow"
        wc = WNDCLASSW(lpfnWndProc=proc, hInstance=hinst, lpszClassName=cls_name)
        u32.RegisterClassW(ctypes.byref(wc))
        hwnd = u32.CreateWindowExW(0, cls_name, "TabKeys", 0, 0, 0, 0, 0, None, None, hinst, None)
        nid = NOTIFYICONDATAW()
        nid.cbSize = ctypes.sizeof(NOTIFYICONDATAW)
        nid.hWnd = hwnd
        nid.uID = 1
        nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP
        nid.uCallbackMessage = WM_TRAYICON
        nid.hIcon = hicon
        nid.szTip = f"TabKeys v{APP_VERSION}"
        shell32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid))
        state["hwnd"] = hwnd
        state["nid"] = nid

        msg = wintypes.MSG()
        while u32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            u32.TranslateMessage(ctypes.byref(msg))
            u32.DispatchMessageW(ctypes.byref(msg))
        shell32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid))

    t = threading.Thread(target=run_tray, daemon=True)
    t.start()

    def stop_tray() -> None:
        if state["hwnd"]:
            u32.PostMessageW(state["hwnd"], WM_DESTROY, 0, 0)

    return stop_tray


def main() -> int:
    if sys.platform != "win32":
        return server.main() or 0

    _enable_dpi_awareness()
    port = int(os.environ.get("TABKEYS_PORT", "8765"))
    start_minimized = "--minimized" in sys.argv
    u32, k32, _ = _setup_win32()
    # Hide the console only when Explorer spawned a dedicated one for tray_win.py.
    if not getattr(sys, "frozen", False):
        con = k32.GetConsoleWindow()
        if con:
            pids = (wintypes.DWORD * 2)()
            if k32.GetConsoleProcessList(pids, 2) == 1:
                u32.ShowWindow(con, 0)

    pin = server.resolve_pin()
    controller = InputController()
    try:
        httpd = server.TabKeysServer(("0.0.0.0", port), pin, controller)
    except OSError:
        existing = u32.FindWindowW("TabKeysTrayWindow", None)
        if existing:
            u32.PostMessageW(existing, WM_SHOW_TABKEYS, 0, 0)
            return 0
        u32.MessageBoxW(
            None,
            f"Port {port} is already in use by another program or an older TabKeys window.",
            "TabKeys",
            MB_OK | MB_ICONINFORMATION,
        )
        return 0

    discovery = server.start_discovery_server(port)
    bt_server = None
    try:
        from bt_server import BluetoothRfcommServer

        bt_server = BluetoothRfcommServer(
            httpd.auth,
            server.validate_input_payload,
            lambda action: server.dispatch_action(controller, action),
            controller.release_all,
        )
        bt_server.start()
        httpd.bt_info = (bt_server.address, bt_server.channel)
    except OSError:
        bt_server = None

    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    app = TabKeysApp(httpd, controller, pin, port, start_minimized=start_minimized)
    stop_tray = _start_tray_thread(app)
    app.on_quit_callback = stop_tray

    try:
        app.root.mainloop()
    finally:
        stop_tray()
        if discovery:
            discovery[1].set()
        if bt_server:
            bt_server.stop()
        controller.release_all()
        httpd.shutdown()
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
