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

BG = "#181715"
SURFACE = "#22201d"
SURFACE_HI = "#2c2925"
SURFACE_HOVER = "#3a3630"
BORDER = "#36332e"
INK = "#f2eee8"
DIM = "#9c9589"
ACCENT = "#e05a2b"
ACCENT_HOVER = "#eb6737"
OK = "#4cd964"
DANGER = "#f06d5e"
QR_PAPER = "#fcfbf8"
QR_INK = "#161513"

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


def _apply_dark_titlebar(root: tk.Tk) -> None:
    try:
        root.update_idletasks()
        hwnd = ctypes.windll.user32.GetParent(root.winfo_id())
        if not hwnd:
            hwnd = root.winfo_id()
        dwm = ctypes.windll.dwmapi
        val = ctypes.c_int(1)
        dwm.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ctypes.byref(val), ctypes.sizeof(val))
        # COLORREF is 0x00BBGGRR for #1c1b19 -> 0x00191b1c
        caption_color = ctypes.c_int(0x00191B1C)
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


def _draw_logo(canvas: tk.Canvas, w: int = 32, h: int = 22) -> None:
    sx, sy = w / 36.0, h / 24.0
    canvas.create_rectangle(1 * sx, 1 * sy, 35 * sx, 23 * sy, fill="#2c2925", outline=INK, width=1.6)
    canvas.create_rectangle(5 * sx, 6 * sy, 10 * sx, 10 * sy, fill=INK, outline="")
    canvas.create_rectangle(12 * sx, 6 * sy, 17 * sx, 10 * sy, fill=INK, outline="")
    canvas.create_rectangle(19 * sx, 6 * sy, 31 * sx, 10 * sy, fill=ACCENT, outline="")
    canvas.create_rectangle(5 * sx, 13 * sy, 31 * sx, 18 * sy, fill=INK, outline="")


def _draw_rounded_rect(canvas: tk.Canvas, x0: int, y0: int, x1: int, y1: int, r: int, **kwargs) -> None:
    pts = [
        x0 + r, y0,
        x1 - r, y0,
        x1, y0,
        x1, y0 + r,
        x1, y1 - r,
        x1, y1,
        x1 - r, y1,
        x0 + r, y1,
        x0, y1,
        x0, y1 - r,
        x0, y0 + r,
        x0, y0,
    ]
    canvas.create_polygon(pts, smooth=True, **kwargs)


def _draw_qr_canvas(canvas: tk.Canvas, text: str, frame_size: int = 264, margin: int = 3, bracket_color: str = ACCENT) -> None:
    canvas.delete("all")
    mat = qr.make_qr_matrix(text)
    n = len(mat)
    pad = 16
    qr_area = frame_size - pad * 2
    total = n + margin * 2
    # Snap module size to whole pixels so adjacent dark modules have zero hairline seams.
    cell = max(2, qr_area // total)
    actual = cell * total
    ox = (frame_size - actual) // 2
    oy = (frame_size - actual) // 2

    # Warm-white rounded QR plate
    _draw_rounded_rect(canvas, pad - 4, pad - 4, frame_size - pad + 4, frame_size - pad + 4, 14, fill=QR_PAPER, outline="")

    # Corner scan finder brackets (vermilion when waiting, green when connected)
    b_len = 22
    b_pad = 3
    bw = 3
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


def _make_btn(parent: tk.Widget, text: str, cmd, primary: bool = False) -> tk.Button:
    bg = ACCENT if primary else SURFACE_HI
    hover = ACCENT_HOVER if primary else SURFACE_HOVER
    fg = "#fffaf5" if primary else INK
    btn = tk.Button(
        parent,
        text=text,
        command=cmd,
        bg=bg,
        fg=fg,
        activebackground=hover,
        activeforeground=fg,
        relief="flat",
        bd=0,
        padx=12,
        pady=7,
        font=("Segoe UI", 9, "bold"),
        cursor="hand2",
    )
    btn.bind("<Enter>", lambda _e: btn.configure(bg=hover) if str(btn.cget("bg")) != ACCENT or primary else None)
    btn.bind("<Leave>", lambda _e: btn.configure(bg=bg) if str(btn.cget("bg")) != ACCENT or primary else None)
    return btn


class TabKeysApp:
    def __init__(self, httpd: server.TabKeysServer, controller: InputController, pin: str, port: int) -> None:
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
        self._last_connected = False
        self._ota_overlay: tk.Frame | None = None
        self._ota_mono = "Consolas"
        self._ota_after_id: str | None = None

        self.root = tk.Tk()
        self.root.title(f"TabKeys v{APP_VERSION}")
        self.root.configure(bg=BG)
        self.root.resizable(False, False)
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
        _apply_dark_titlebar(self.root)
        self._center()
        self._poll_clients()

    def _center(self) -> None:
        self.root.update_idletasks()
        w = self.root.winfo_reqwidth()
        h = self.root.winfo_reqheight()
        x = (self.root.winfo_screenwidth() - w) // 2
        y = max(40, (self.root.winfo_screenheight() - h) // 2)
        self.root.geometry(f"{w}x{h}+{x}+{y}")

    def _build_ui(self) -> None:
        mono = "Cascadia Mono" if "Cascadia Mono" in tkfont.families(self.root) else "Consolas"
        self._ota_mono = mono
        wrap = tk.Frame(self.root, bg=BG, padx=22, pady=20)
        wrap.pack(fill="both", expand=True)

        header = tk.Frame(wrap, bg=BG)
        header.pack(fill="x")
        logo = tk.Canvas(header, width=32, height=22, bg=BG, highlightthickness=0)
        logo.pack(side="left", pady=(3, 0))
        _draw_logo(logo)
        tk.Label(header, text="TabKeys", bg=BG, fg=INK, font=("Segoe UI", 17, "bold")).pack(side="left", padx=(9, 0))
        tk.Label(header, text=f"v{APP_VERSION}", bg=BG, fg=DIM, font=(mono, 9)).pack(side="left", padx=(8, 0), pady=(6, 0))
        _make_btn(header, "Update", self.check_update).pack(side="right", padx=(6, 0))
        _make_btn(header, "Refresh", self.refresh_network).pack(side="right")

        live_row = tk.Frame(wrap, bg=BG)
        live_row.pack(fill="x", pady=(7, 14))
        self.status_dot = tk.Canvas(live_row, width=10, height=10, bg=BG, highlightthickness=0)
        self.status_dot.pack(side="left", pady=(1, 0))
        self.dot_id = self.status_dot.create_oval(1, 1, 9, 9, fill=DIM, outline="")
        self.status_label = tk.Label(live_row, text="Waiting for tablet to scan QR", bg=BG, fg=DIM, font=("Segoe UI", 9))
        self.status_label.pack(side="left", padx=(7, 0))

        pin_bar = tk.Frame(wrap, bg=SURFACE, highlightbackground=BORDER, highlightthickness=1, padx=14, pady=10)
        pin_bar.pack(fill="x")
        tk.Label(pin_bar, text="PIN", bg=SURFACE, fg=DIM, font=("Segoe UI", 9, "bold")).pack(side="left")
        self.pin_label = tk.Label(pin_bar, text=_format_pin(self.pin), bg=SURFACE, fg=ACCENT, font=(mono, 20, "bold"))
        self.pin_label.pack(side="left", padx=(12, 0))
        _make_btn(pin_bar, "New", self.regenerate_pin).pack(side="right", padx=(6, 0))
        _make_btn(pin_bar, "Copy", self.copy_pin).pack(side="right")

        self.iface_bar = tk.Frame(wrap, bg=BG)
        self.iface_bar.pack(fill="x", pady=(14, 8))

        qr_card = tk.Frame(wrap, bg=SURFACE, highlightbackground=BORDER, highlightthickness=1, padx=20, pady=18)
        qr_card.pack(fill="x")
        self.qr_canvas = tk.Canvas(qr_card, width=264, height=264, bg=SURFACE, highlightthickness=0, cursor="hand2")
        self.qr_canvas.pack()
        self.qr_canvas.bind("<Button-1>", lambda _e: self.copy_url())
        self.url_label = tk.Label(qr_card, text="", bg=SURFACE, fg=INK, font=(mono, 10, "bold"), cursor="hand2")
        self.url_label.pack(pady=(12, 2))
        self.url_label.bind("<Button-1>", lambda _e: self.copy_url())
        self.net_hint = tk.Label(qr_card, text="", bg=SURFACE, fg=DIM, font=("Segoe UI", 8), wraplength=320, justify="center")
        self.net_hint.pack()

        opts = tk.Frame(wrap, bg=BG)
        opts.pack(fill="x", pady=(12, 0))
        tk.Checkbutton(
            opts,
            text="Start TabKeys when I sign in to Windows",
            variable=self.autostart_var,
            command=self.toggle_autostart,
            bg=BG,
            fg=DIM,
            activebackground=BG,
            activeforeground=INK,
            selectcolor=SURFACE,
            font=("Segoe UI", 9),
            highlightthickness=0,
            bd=0,
            cursor="hand2",
        ).pack(side="left")

        actions = tk.Frame(wrap, bg=BG)
        actions.pack(fill="x", pady=(12, 0))
        _make_btn(actions, "Copy URL", self.copy_url).pack(side="left", padx=(0, 6))
        _make_btn(actions, "Received", self.open_received).pack(side="left", padx=(0, 6))
        _make_btn(actions, "Hide", self.hide).pack(side="left")
        _make_btn(actions, "Quit", self.quit).pack(side="right")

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
                label = f"Connected: {d['name']} ({d['ip']})" if d["ip"] else f"Connected: {d['name']}"
            else:
                names = ", ".join(d["name"] for d in devices[:2])
                extra = f" (+{len(devices) - 2})" if len(devices) > 2 else ""
                label = f"{len(devices)} connected: {names}{extra}"
            self.status_label.configure(text=label, fg=OK)
            self.status_dot.itemconfigure(self.dot_id, fill=OK)
        else:
            self.status_label.configure(text="Waiting for tablet to scan QR", fg=DIM)
            self.status_dot.itemconfigure(self.dot_id, fill=DIM)
        if connected != self._last_connected:
            self._last_connected = connected
            self._render_selected()

    def _update_net_hint(self) -> None:
        notes: list[str] = []
        if self.bt_connected:
            notes.append("Bluetooth PAN connected")
        elif self.bt_present:
            notes.append("BT ready (turn on Bluetooth tethering, connect Access point, then Refresh)")
        if self.httpd.bt_info:
            notes.append(f"RFCOMM {self.httpd.bt_info[0]} ch {self.httpd.bt_info[1]}")
        self.net_hint.configure(text=" · ".join(notes) if notes else "Scan with TabKeys app or click QR to copy link")

    def _poll_clients(self) -> None:
        self._update_status_line()
        self.root.after(2500, self._poll_clients)

    def _render_selected(self) -> None:
        ep = self._current_endpoint()
        plain = f"http://{ep['ip']}:{self.port}/"
        full = f"{plain}?pin={self.pin}"
        bracket = OK if self._last_connected else ACCENT
        _draw_qr_canvas(self.qr_canvas, full, bracket_color=bracket)
        self.url_label.configure(text=plain)
        for i, child in enumerate(self.iface_bar.winfo_children()):
            active = i == self.selected_idx
            child.configure(
                bg=ACCENT if active else SURFACE_HI,
                fg="#fffaf5" if active else INK,
            )
        self._update_net_hint()

    def select_iface(self, idx: int) -> None:
        self.selected_idx = idx
        self._render_selected()

    def refresh_network(self) -> None:
        self.endpoints, self.bt_present, self.bt_connected = server.detect_network_info()
        if self.selected_idx >= len(self.endpoints):
            self.selected_idx = 0
        for child in self.iface_bar.winfo_children():
            child.destroy()
        for i, ep in enumerate(self.endpoints):
            btn = _make_btn(self.iface_bar, ep["label"], lambda idx=i: self.select_iface(idx))
            btn.pack(side="left", padx=(0, 6))
        self._render_selected()

    def regenerate_pin(self) -> None:
        new_pin = f"{secrets.randbelow(1_000_000):06d}"
        self.pin = new_pin
        self.controller.release_all()
        self.httpd.auth.rotate_pin(new_pin)
        self.pin_label.configure(text=_format_pin(new_pin))
        self._last_connected = False
        self._render_selected()
        self._flash(f"New PIN {_format_pin(new_pin)} — old sessions signed out")

    def toggle_autostart(self) -> None:
        try:
            _set_autostart(bool(self.autostart_var.get()))
            self._flash("Auto-start enabled" if self.autostart_var.get() else "Auto-start disabled")
        except OSError as exc:
            self.autostart_var.set(_is_autostart_enabled())
            self._flash(f"Could not update startup: {exc}")

    def _flash(self, message: str) -> None:
        self._flashing = True
        self.status_label.configure(text=message, fg=INK)

        def done() -> None:
            self._flashing = False
            self._update_status_line()

        self.root.after(1800, done)

    def copy_pin(self) -> None:
        try:
            self.controller.set_clipboard_text(self.pin)
            self._flash(f"Copied PIN {self.pin}")
        except OSError:
            self._flash("Clipboard busy — try again")

    def copy_url(self) -> None:
        ep = self._current_endpoint()
        url = f"http://{ep['ip']}:{self.port}/?pin={self.pin}"
        try:
            self.controller.set_clipboard_text(url)
            self._flash("Copied auto-pair URL")
        except OSError:
            self._flash("Clipboard busy — try again")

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
        color = OK if kind == "ok" else (DANGER if kind == "error" else ACCENT)
        ring_bg = "#253526" if kind == "ok" else ("#372320" if kind == "error" else "#37261f")
        canvas.create_oval(5, 5, 59, 59, fill=ring_bg, outline=color, width=3)
        if kind == "ok":
            canvas.create_line(20, 33, 29, 42, 45, 23, fill=color, width=3.5, capstyle="round", joinstyle="round")
        elif kind == "error":
            canvas.create_line(22, 22, 42, 42, fill=color, width=3.5, capstyle="round")
            canvas.create_line(42, 22, 22, 42, fill=color, width=3.5, capstyle="round")
        else:
            canvas.create_line(32, 19, 32, 40, fill=color, width=3.5, capstyle="round")
            canvas.create_line(23, 32, 32, 41, 41, 32, fill=color, width=3.5, capstyle="round", joinstyle="round")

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
        border = OK if kind == "ok" else (DANGER if kind == "error" else BORDER)
        overlay = tk.Frame(self.root, bg=BG)
        overlay.place(relx=0, rely=0, relwidth=1, relheight=1)
        card = tk.Frame(overlay, bg=SURFACE, highlightbackground=border, highlightthickness=1, padx=26, pady=24)
        card.place(relx=0.5, rely=0.5, anchor="center", width=330)

        glyph = tk.Canvas(card, width=64, height=64, bg=SURFACE, highlightthickness=0)
        glyph.pack()
        self._draw_ota_glyph(glyph, kind)

        tk.Label(card, text=title, bg=SURFACE, fg=INK, font=("Segoe UI", 14, "bold")).pack(pady=(12, 4))
        detail_lbl = tk.Label(
            card,
            text=detail,
            bg=SURFACE,
            fg=DIM,
            font=(self._ota_mono if kind in ("ok", "update") else "Segoe UI", 9),
            wraplength=272,
            justify="center",
        )
        detail_lbl.pack()

        widgets: dict[str, tk.Widget] = {"detail": detail_lbl}
        if show_progress:
            track = tk.Canvas(card, width=264, height=8, bg=BG, highlightthickness=0)
            track.pack(pady=(16, 0))
            bar_id = track.create_rectangle(0, 0, 0, 8, fill=ACCENT, outline="")
            widgets["track"] = track
            widgets["bar_id"] = bar_id  # type: ignore[assignment]

        if primary or secondary:
            row = tk.Frame(card, bg=SURFACE)
            row.pack(fill="x", pady=(18, 0))
            if secondary:
                _make_btn(row, secondary[0], secondary[1]).pack(side="left", expand=True, fill="x", padx=(0, 6 if primary else 0))
            if primary:
                _make_btn(row, primary[0], primary[1], primary=True).pack(side="left", expand=True, fill="x")

        self._ota_overlay = overlay
        if auto_close_ms > 0:
            self._ota_after_id = self.root.after(auto_close_ms, self._close_ota_overlay)
        return widgets

    def check_update(self) -> None:
        self._show_ota_card("update", "Checking for Updates", "Contacting GitHub Releases…")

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
                f"v{APP_VERSION}  →  v{latest}",
                primary=("Install Update", lambda: self._start_ota_download(latest, asset_info, is_onedir)),
                secondary=("Later", self._close_ota_overlay),
            )
            return

        self._show_ota_card(
            "update",
            "Update Available",
            f"v{APP_VERSION}  →  v{latest}",
            primary=("Open Releases", lambda: (self._close_ota_overlay(), webbrowser.open(page_url))),
            secondary=("Later", self._close_ota_overlay),
        )

    def _start_ota_download(self, latest: str, asset_info: dict, is_onedir: bool) -> None:
        widgets = self._show_ota_card(
            "update",
            f"Downloading v{latest}",
            "0% · Verifies SHA-256",
            show_progress=True,
        )
        track: tk.Canvas = widgets["track"]  # type: ignore[assignment]
        bar_id: int = widgets["bar_id"]  # type: ignore[assignment]
        detail_lbl: tk.Label = widgets["detail"]  # type: ignore[assignment]
        last_pct = [-1]

        def on_progress(done: int, total: int) -> None:
            if total <= 0:
                return
            pct = min(100, int(done * 100 / total))
            if pct != last_pct[0] and (pct % 2 == 0 or pct == 100):
                last_pct[0] = pct
                w = int(264 * pct / 100)
                text = "Verifying SHA-256…" if pct >= 100 else f"{pct}% · {done / (1024 * 1024):.1f} / {total / (1024 * 1024):.1f} MB"

                def ui() -> None:
                    if self._ota_overlay is not None:
                        track.coords(bar_id, 0, 0, w, 8)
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
        self._show_ota_card("ok", "Installing Update", "Restarting TabKeys…")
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

    app = TabKeysApp(httpd, controller, pin, port)
    stop_tray = _start_tray_thread(app)
    app.on_quit_callback = stop_tray
    if start_minimized:
        app.hide()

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
