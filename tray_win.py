"""Silent Windows system-tray launcher for TabKeys (pure stdlib ctypes, no console)."""

from __future__ import annotations

import ctypes
import os
import sys
import threading
import webbrowser
from ctypes import wintypes
from pathlib import Path

from input_win import InputController
import server

WM_DESTROY = 0x0002
WM_COMMAND = 0x0111
WM_USER = 0x0400
WM_TRAYICON = WM_USER + 20
WM_LBUTTONDBLCLK = 0x0203
WM_RBUTTONUP = 0x0205

NIM_ADD = 0x00000000
NIM_DELETE = 0x00000002
NIF_MESSAGE = 0x00000001
NIF_ICON = 0x00000002
NIF_TIP = 0x00000004
NIF_INFO = 0x00000010
NIIF_INFO = 0x00000001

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

ID_OPEN_QR = 1001
ID_COPY_PIN = 1002
ID_OPEN_RECEIVED = 1003
ID_QUIT = 1004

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
    u32.DestroyWindow.argtypes = (wintypes.HWND,)
    u32.GetMessageW.argtypes = (ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT)
    u32.TranslateMessage.argtypes = (ctypes.POINTER(wintypes.MSG),)
    u32.DispatchMessageW.argtypes = (ctypes.POINTER(wintypes.MSG),)
    u32.MessageBoxW.argtypes = (wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.UINT)
    shell32.Shell_NotifyIconW.argtypes = (wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW))
    shell32.Shell_NotifyIconW.restype = wintypes.BOOL
    return u32, k32, shell32


def main() -> int:
    if sys.platform != "win32":
        return server.main() or 0

    port = int(os.environ.get("TABKEYS_PORT", "8765"))
    host_url = f"http://127.0.0.1:{port}/host"
    u32, k32, shell32 = _setup_win32()

    pin = server.resolve_pin()
    controller = InputController()
    try:
        httpd = server.TabKeysServer(("0.0.0.0", port), pin, controller)
    except OSError:
        u32.MessageBoxW(None, f"TabKeys is already running on port {port}.\nOpening the QR pairing page.", "TabKeys", MB_OK | MB_ICONINFORMATION)
        webbrowser.open(host_url)
        return 0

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

    srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    srv_thread.start()

    ico_path = server.STATIC_DIR / "tabkeys.ico"
    hicon = None
    if ico_path.exists():
        hicon = u32.LoadImageW(None, str(ico_path), IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
    if not hicon:
        hicon = u32.LoadIconW(None, ctypes.cast(IDI_APPLICATION, wintypes.LPCWSTR))

    def show_menu(hwnd: int) -> None:
        menu = u32.CreatePopupMenu()
        u32.AppendMenuW(menu, MF_STRING, ID_OPEN_QR, "Open QR Pairing Page")
        u32.AppendMenuW(menu, MF_STRING, ID_COPY_PIN, f"Copy PIN ({pin})")
        u32.AppendMenuW(menu, MF_STRING, ID_OPEN_RECEIVED, "Open Received Folder")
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
                webbrowser.open(host_url)
            return 0
        if msg == WM_COMMAND:
            cmd = wparam & 0xFFFF
            if cmd == ID_OPEN_QR:
                webbrowser.open(host_url)
            elif cmd == ID_COPY_PIN:
                try:
                    controller.set_clipboard_text(pin)
                except OSError:
                    pass
            elif cmd == ID_OPEN_RECEIVED:
                httpd.received_dir.mkdir(parents=True, exist_ok=True)
                os.startfile(str(httpd.received_dir))
            elif cmd == ID_QUIT:
                u32.DestroyWindow(hwnd)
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
    nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP | NIF_INFO
    nid.uCallbackMessage = WM_TRAYICON
    nid.hIcon = hicon
    nid.szTip = f"TabKeys (PIN {pin})"
    nid.szInfoTitle = "TabKeys is running"
    nid.szInfo = f"PIN: {pin} — double-click tray icon to show QR."
    nid.dwInfoFlags = NIIF_INFO
    shell32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid))

    webbrowser.open(host_url)

    msg = wintypes.MSG()
    try:
        while u32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            u32.TranslateMessage(ctypes.byref(msg))
            u32.DispatchMessageW(ctypes.byref(msg))
    finally:
        shell32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid))
        if bt_server:
            bt_server.stop()
        controller.release_all()
        httpd.shutdown()
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
