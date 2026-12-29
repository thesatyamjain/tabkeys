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
            .with_inner_size([625.0, 356.0])
            .with_decorations(false)
            .with_resizable(false)
            .with_maximize_button(false)
            .with_visible(!start_minimized)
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
