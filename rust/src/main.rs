#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod auth;
mod bt_server;
mod input_win;
mod server;
mod tray;
mod ui;
mod updater;
mod version;

use auth::generate_pin;
use eframe::egui;
use server::{bind_server, run_http_server, start_discovery_server, AppContext};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use version::{APP_VERSION, DEFAULT_PORT};

fn resolve_pin() -> String {
    if let Ok(p) = std::env::var("TABKEYS_PIN") {
        let s = p.trim();
        if s.len() == 6 && s.bytes().all(|b| b.is_ascii_digit()) {
            return s.to_string();
        }
    }
    generate_pin()
}

fn received_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("received")))
        .unwrap_or_else(|| PathBuf::from("received"))
}

fn load_window_icon() -> egui::IconData {
    // Render the TabKeys mark at 64x64 RGBA so the taskbar shows TabKeys instead of eframe's default "e".
    const N: usize = 64;
    let mut rgba = vec![0u8; N * N * 4];
    let fill = |buf: &mut [u8], x0: usize, y0: usize, x1: usize, y1: usize, c: [u8; 4]| {
        for y in y0..y1 {
            for x in x0..x1 {
                let i = (y * N + x) * 4;
                buf[i..i + 4].copy_from_slice(&c);
            }
        }
    };
    let ink = [0xf2, 0xee, 0xe8, 0xff];
    let bg = [0x21, 0x1f, 0x1c, 0xff];
    let accent = [0xe0, 0x5a, 0x2b, 0xff];
    let border = [0xf2, 0xee, 0xe8, 0xff];
    let pad_y = 10;
    let body_h = 44;
    let r = 8i32;
    for y in pad_y..pad_y + body_h {
        for x in 0..N {
            let dx = if x < r as usize { r - x as i32 } else if x >= N - r as usize { x as i32 - (N as i32 - r - 1) } else { 0 };
            let dy = if y < pad_y + r as usize { (pad_y + r as usize - y) as i32 } else if y >= pad_y + body_h - r as usize { (y - (pad_y + body_h - r as usize - 1)) as i32 } else { 0 };
            let d2 = dx * dx + dy * dy;
            if d2 <= r * r {
                let is_edge = d2 >= (r - 3) * (r - 3)
                    || x < 3 || x >= N - 3 || y < pad_y + 3 || y >= pad_y + body_h - 3;
                let c = if is_edge { border } else { bg };
                let i = (y * N + x) * 4;
                rgba[i..i + 4].copy_from_slice(&c);
            }
        }
    }
    fill(&mut rgba, 9, 21, 18, 29, ink);
    fill(&mut rgba, 21, 21, 30, 29, ink);
    fill(&mut rgba, 33, 21, 55, 29, accent);
    fill(&mut rgba, 9, 34, 55, 43, ink);
    egui::IconData { rgba, width: N as u32, height: N as u32 }
}

fn main() -> eframe::Result<()> {
    let port: u16 = std::env::var("TABKEYS_PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(DEFAULT_PORT);
    let pin = resolve_pin();

    let listener = match bind_server(port) {
        Ok(l) => l,
        Err(_) => {
            // Focus existing TabKeys window if already running.
            #[cfg(windows)]
            unsafe {
                let title: Vec<u16> = format!("TabKeys v{APP_VERSION}\0").encode_utf16().collect();
                let hwnd = windows_sys::Win32::UI::WindowsAndMessaging::FindWindowW(
                    std::ptr::null(),
                    title.as_ptr(),
                );
                if !hwnd.is_null() {
                    windows_sys::Win32::UI::WindowsAndMessaging::ShowWindow(hwnd, 9);
                    windows_sys::Win32::UI::WindowsAndMessaging::SetForegroundWindow(hwnd);
                }
            }
            return Ok(());
        }
    };

    let ctx = Arc::new(AppContext::new(pin, port, received_dir()));
    let stop_discovery = Arc::new(AtomicBool::new(false));
    let _discovery = start_discovery_server(port, Arc::clone(&stop_discovery));
    if let Some(info) = bt_server::start_rfcomm_server(Arc::clone(&ctx), Arc::clone(&stop_discovery)) {
        *ctx.bt_info.lock().unwrap() = Some(info);
    }

    let ctx_srv = Arc::clone(&ctx);
    thread::spawn(move || run_http_server(listener, ctx_srv));

    let start_minimized = std::env::args().any(|a| a == "--minimized");
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([625.0, 384.0])
            .with_min_inner_size([625.0, 384.0])
            .with_max_inner_size([625.0, 384.0])
            .with_decorations(true)
            .with_resizable(false)
            .with_maximize_button(false)
            .with_visible(!start_minimized)
            .with_icon(load_window_icon())
            .with_title(format!("TabKeys v{APP_VERSION}")),
        ..Default::default()
    };

    let app_ctx = Arc::clone(&ctx);
    let res = eframe::run_native(
        "TabKeys",
        options,
        Box::new(move |cc| Ok(Box::new(ui::TabKeysApp::new(app_ctx, cc.egui_ctx.clone(), start_minimized)))),
    );
    stop_discovery.store(true, Ordering::Relaxed);
    ctx.controller.release_all();
    res
}
