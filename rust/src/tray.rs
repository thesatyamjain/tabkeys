use crate::auth::generate_pin;
use crate::server::AppContext;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::Arc;

#[derive(Clone, Copy, Debug)]
pub enum TrayEvent {
    Show,
    CheckUpdate,
}

#[cfg(windows)]
pub struct TrayHandle {
    pub rx: Receiver<TrayEvent>,
    hwnd: Arc<std::sync::atomic::AtomicIsize>,
    main_hwnd: Arc<std::sync::atomic::AtomicIsize>,
}

#[cfg(windows)]
impl TrayHandle {
    pub fn set_main_hwnd(&self, raw: isize) {
        self.main_hwnd.store(raw, std::sync::atomic::Ordering::SeqCst);
    }

    pub fn hide_main_window(&self) {
        let raw = self.main_hwnd.load(std::sync::atomic::Ordering::SeqCst);
        if raw != 0 {
            unsafe {
                windows_sys::Win32::UI::WindowsAndMessaging::ShowWindow(
                    raw as windows_sys::Win32::Foundation::HWND,
                    windows_sys::Win32::UI::WindowsAndMessaging::SW_HIDE,
                );
            }
        }
    }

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
pub fn start_tray(tip: String, egui_ctx: eframe::egui::Context, app_ctx: Arc<AppContext>) -> TrayHandle {
    use std::sync::atomic::{AtomicIsize, Ordering};
    use std::sync::OnceLock;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Shell::{
        Shell_NotifyIconW, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE, NOTIFYICONDATAW,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu,
        DispatchMessageW, GetCursorPos, GetMessageW, LoadIconW, PostMessageW, PostQuitMessage,
        RegisterClassW, SetForegroundWindow, ShowWindow, TrackPopupMenu, TranslateMessage,
        IDI_APPLICATION, MF_SEPARATOR, MF_STRING, MSG, SW_RESTORE, SW_SHOW, TPM_BOTTOMALIGN,
        TPM_LEFTALIGN, WM_COMMAND, WM_DESTROY, WM_LBUTTONDBLCLK, WM_LBUTTONUP, WM_RBUTTONUP,
        WM_USER, WNDCLASSW,
    };

    const WM_TRAYICON: u32 = WM_USER + 20;
    const ID_SHOW: usize = 1001;
    const ID_COPY_PIN: usize = 1002;
    const ID_NEW_PIN: usize = 1003;
    const ID_RECEIVED: usize = 1004;
    const ID_UPDATE: usize = 1005;
    const ID_QUIT: usize = 1006;

    struct TrayState {
        tx: Sender<TrayEvent>,
        egui_ctx: eframe::egui::Context,
        app_ctx: Arc<AppContext>,
        main_hwnd: Arc<AtomicIsize>,
        tray_hwnd: Arc<AtomicIsize>,
    }

    static TRAY_STATE: OnceLock<TrayState> = OnceLock::new();

    let (tx, rx) = mpsc::channel();
    let tray_hwnd_slot = Arc::new(AtomicIsize::new(0));
    let main_hwnd_slot = Arc::new(AtomicIsize::new(0));
    let hwnd_bg = Arc::clone(&tray_hwnd_slot);
    let _ = TRAY_STATE.set(TrayState {
        tx,
        egui_ctx,
        app_ctx,
        main_hwnd: Arc::clone(&main_hwnd_slot),
        tray_hwnd: Arc::clone(&tray_hwnd_slot),
    });

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn show_main_window() {
        if let Some(st) = TRAY_STATE.get() {
            let raw = st.main_hwnd.load(Ordering::SeqCst);
            if raw != 0 {
                let hwnd = raw as HWND;
                ShowWindow(hwnd, SW_SHOW);
                ShowWindow(hwnd, SW_RESTORE);
                SetForegroundWindow(hwnd);
            }
            let _ = st.tx.send(TrayEvent::Show);
            st.egui_ctx.request_repaint();
        }
    }

    unsafe fn handle_command(cmd: usize) {
        let Some(st) = TRAY_STATE.get() else {
            return;
        };
        match cmd {
            ID_SHOW => show_main_window(),
            ID_COPY_PIN => {
                let pin = st.app_ctx.auth.pin();
                let _ = st.app_ctx.controller.set_clipboard_text(&pin);
            }
            ID_NEW_PIN => {
                st.app_ctx.controller.release_all();
                st.app_ctx.auth.rotate_pin(generate_pin());
                st.egui_ctx.request_repaint();
            }
            ID_RECEIVED => {
                let _ = std::fs::create_dir_all(&st.app_ctx.received_dir);
                let _ = std::process::Command::new("explorer")
                    .arg(&st.app_ctx.received_dir)
                    .spawn();
            }
            ID_UPDATE => {
                let _ = st.tx.send(TrayEvent::CheckUpdate);
                show_main_window();
            }
            ID_QUIT => {
                st.app_ctx.controller.release_all();
                let raw = st.tray_hwnd.load(Ordering::SeqCst);
                if raw != 0 {
                    let mut nid: NOTIFYICONDATAW = std::mem::zeroed();
                    nid.cbSize = std::mem::size_of::<NOTIFYICONDATAW>() as u32;
                    nid.hWnd = raw as HWND;
                    nid.uID = 1;
                    Shell_NotifyIconW(NIM_DELETE, &nid);
                }
                std::process::exit(0);
            }
            _ => {}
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
                    PostMessageW(hwnd, 0, 0, 0);
                    DestroyMenu(menu);
                } else if code == WM_LBUTTONUP || code == WM_LBUTTONDBLCLK {
                    show_main_window();
                }
                0
            }
            WM_COMMAND => {
                handle_command(wparam & 0xFFFF);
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
        hwnd: tray_hwnd_slot,
        main_hwnd: main_hwnd_slot,
    }
}

#[cfg(not(windows))]
pub struct TrayHandle {
    pub rx: Receiver<TrayEvent>,
}

#[cfg(not(windows))]
impl TrayHandle {
    pub fn set_main_hwnd(&self, _raw: isize) {}
    pub fn hide_main_window(&self) {}
    pub fn set_tooltip(&self, _tip: &str) {}
    pub fn stop(&self) {}
}

#[cfg(not(windows))]
pub fn start_tray(_tip: String, _ctx: eframe::egui::Context, _app_ctx: Arc<AppContext>) -> TrayHandle {
    let (_tx, rx) = mpsc::channel();
    TrayHandle { rx }
}
