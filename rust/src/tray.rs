use std::sync::mpsc::{self, Receiver, Sender};

#[derive(Clone, Copy, Debug)]
pub enum TrayEvent {
    Show,
    CopyPin,
    NewPin,
    OpenReceived,
    CheckUpdate,
    Quit,
}

#[cfg(windows)]
pub struct TrayHandle {
    pub rx: Receiver<TrayEvent>,
    hwnd: std::sync::Arc<std::sync::atomic::AtomicIsize>,
}

#[cfg(windows)]
impl TrayHandle {
    pub fn set_tooltip(&self, tip: &str) {
        let raw = self.hwnd.load(std::sync::atomic::Ordering::SeqCst);
        if raw == 0 {
            return;
        }
        unsafe {
            use windows_sys::Win32::UI::Shell::{Shell_NotifyIconW, NIF_TIP, NIM_MODIFY, NOTIFYICONDATAW};
            let mut nid: NOTIFYICONDATAW = std::mem::zeroed();
            nid.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
            nid.hWnd = raw as *mut core::ffi::c_void;
            nid.uID = 1;
            nid.uFlags = NIF_TIP;
            let tip_w: Vec<u16> = tip.encode_utf16().take(127).collect();
            nid.szTip[..tip_w.len()].copy_from_slice(&tip_w);
            Shell_NotifyIconW(NIM_MODIFY, &nid);
        }
    }

    pub fn stop(&self) {
        let raw = self.hwnd.load(std::sync::atomic::Ordering::SeqCst);
        if raw != 0 {
            unsafe {
                windows_sys::Win32::UI::WindowsAndMessaging::PostMessageW(
                    raw as *mut core::ffi::c_void,
                    windows_sys::Win32::UI::WindowsAndMessaging::WM_DESTROY,
                    0,
                    0,
                );
            }
        }
    }
}

#[cfg(windows)]
pub fn start_tray(tip: String, ctx: eframe::egui::Context) -> TrayHandle {
    use std::sync::atomic::{AtomicIsize, Ordering};
    use std::sync::{Arc, OnceLock};
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Shell::{
        Shell_NotifyIconW, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE, NOTIFYICONDATAW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu,
        DispatchMessageW, GetCursorPos, GetMessageW, LoadIconW, PostQuitMessage, RegisterClassW,
        SetForegroundWindow, TrackPopupMenu, TranslateMessage, IDI_APPLICATION, MF_SEPARATOR,
        MF_STRING, MSG, TPM_BOTTOMALIGN, TPM_LEFTALIGN, WM_COMMAND, WM_DESTROY, WM_LBUTTONDBLCLK,
        WM_RBUTTONUP, WM_USER, WNDCLASSW,
    };

    const WM_TRAYICON: u32 = WM_USER + 20;
    const ID_SHOW: usize = 1001;
    const ID_COPY_PIN: usize = 1002;
    const ID_NEW_PIN: usize = 1003;
    const ID_RECEIVED: usize = 1004;
    const ID_UPDATE: usize = 1005;
    const ID_QUIT: usize = 1006;

    static TRAY_TX: OnceLock<(Sender<TrayEvent>, eframe::egui::Context)> = OnceLock::new();

    let (tx, rx) = mpsc::channel();
    let _ = TRAY_TX.set((tx, ctx));
    let hwnd_slot = Arc::new(AtomicIsize::new(0));
    let hwnd_bg = Arc::clone(&hwnd_slot);

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn emit(ev: TrayEvent) {
        if let Some((tx, egui_ctx)) = TRAY_TX.get() {
            let _ = tx.send(ev);
            egui_ctx.request_repaint();
        }
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_TRAYICON => {
                let code = lparam as u32;
                if code == WM_RBUTTONUP {
                    let menu = CreatePopupMenu();
                    AppendMenuW(menu, MF_STRING, ID_SHOW, wide("Show TabKeys").as_ptr());
                    AppendMenuW(menu, MF_STRING, ID_COPY_PIN, wide("Copy PIN").as_ptr());
                    AppendMenuW(menu, MF_STRING, ID_NEW_PIN, wide("New PIN").as_ptr());
                    AppendMenuW(menu, MF_STRING, ID_RECEIVED, wide("Open Received Folder").as_ptr());
                    AppendMenuW(menu, MF_STRING, ID_UPDATE, wide("Check for Updates").as_ptr());
                    AppendMenuW(menu, MF_SEPARATOR, 0, std::ptr::null());
                    AppendMenuW(menu, MF_STRING, ID_QUIT, wide("Quit TabKeys").as_ptr());
                    let mut pt = POINT { x: 0, y: 0 };
                    GetCursorPos(&mut pt);
                    SetForegroundWindow(hwnd);
                    TrackPopupMenu(menu, TPM_BOTTOMALIGN | TPM_LEFTALIGN, pt.x, pt.y, 0, hwnd, std::ptr::null());
                    DestroyMenu(menu);
                } else if code == WM_LBUTTONDBLCLK {
                    emit(TrayEvent::Show);
                }
                0
            }
            WM_COMMAND => {
                match wparam & 0xFFFF {
                    ID_SHOW => emit(TrayEvent::Show),
                    ID_COPY_PIN => emit(TrayEvent::CopyPin),
                    ID_NEW_PIN => emit(TrayEvent::NewPin),
                    ID_RECEIVED => emit(TrayEvent::OpenReceived),
                    ID_UPDATE => emit(TrayEvent::CheckUpdate),
                    ID_QUIT => emit(TrayEvent::Quit),
                    _ => {}
                }
                0
            }
            WM_DESTROY => {
                PostQuitMessage(0);
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    std::thread::spawn(move || unsafe {
        let hinst = GetModuleHandleW(std::ptr::null());
        let cls = wide("TabKeysRustTray");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(wnd_proc),
            hInstance: hinst,
            lpszClassName: cls.as_ptr(),
            ..std::mem::zeroed()
        };
        RegisterClassW(&wc);
        let title = wide("TabKeys");
        let hwnd = CreateWindowExW(
            0,
            cls.as_ptr(),
            title.as_ptr(),
            0,
            0,
            0,
            0,
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            hinst,
            std::ptr::null(),
        );
        if hwnd.is_null() {
            return;
        }
        hwnd_bg.store(hwnd as isize, Ordering::SeqCst);

        // winresource embeds the icon at resource ID 1 (32512).
        let mut hicon = LoadIconW(hinst, 1 as *const u16);
        if hicon.is_null() {
            hicon = LoadIconW(std::ptr::null_mut(), IDI_APPLICATION);
        }

        let mut nid: NOTIFYICONDATAW = std::mem::zeroed();
        nid.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
        nid.hWnd = hwnd;
        nid.uID = 1;
        nid.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        nid.uCallbackMessage = WM_TRAYICON;
        nid.hIcon = hicon;
        let tip_w: Vec<u16> = tip.encode_utf16().take(127).collect();
        nid.szTip[..tip_w.len()].copy_from_slice(&tip_w);
        Shell_NotifyIconW(NIM_ADD, &nid);

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        Shell_NotifyIconW(NIM_DELETE, &nid);
    });

    TrayHandle {
        rx,
        hwnd: hwnd_slot,
    }
}

#[cfg(not(windows))]
pub struct TrayHandle {
    pub rx: Receiver<TrayEvent>,
}

#[cfg(not(windows))]
impl TrayHandle {
    pub fn set_tooltip(&self, _tip: &str) {}
    pub fn stop(&self) {}
}

#[cfg(not(windows))]
pub fn start_tray(_tip: String, _ctx: eframe::egui::Context) -> TrayHandle {
    let (_tx, rx) = mpsc::channel();
    TrayHandle { rx }
}
