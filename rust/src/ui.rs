use crate::auth::generate_pin;
use crate::server::{detect_network_info, AppContext, Endpoint};
use crate::tray::{self, TrayEvent, TrayHandle};
use crate::updater::{self, UpdateInfo};
use crate::version::APP_VERSION;
use eframe::egui::{self, Color32, FontId, Pos2, Rect, RichText, Rounding, Sense, Stroke, Vec2};
use qrcode::{Color, QrCode};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

const BG: Color32 = Color32::from_rgb(0x18, 0x17, 0x15);
const STAGE_BG: Color32 = Color32::from_rgb(0x14, 0x13, 0x11);
const SURFACE: Color32 = Color32::from_rgb(0x21, 0x1f, 0x1c);
const SURFACE_HI: Color32 = Color32::from_rgb(0x2b, 0x28, 0x24);
const HAIRLINE: Color32 = Color32::from_rgb(0x2b, 0x28, 0x24);
const BORDER: Color32 = Color32::from_rgb(0x36, 0x32, 0x2c);
const BORDER_HI: Color32 = Color32::from_rgb(0x4a, 0x44, 0x3c);
const INK: Color32 = Color32::from_rgb(0xf2, 0xee, 0xe8);
const INK_SOFT: Color32 = Color32::from_rgb(0xc9, 0xc1, 0xb4);
const DIM: Color32 = Color32::from_rgb(0xa3, 0x9b, 0x8e);
const MUTED: Color32 = Color32::from_rgb(0x8a, 0x82, 0x76);
const ACCENT: Color32 = Color32::from_rgb(0xe0, 0x5a, 0x2b);
const ACCENT_TEXT: Color32 = Color32::from_rgb(0xe8, 0x64, 0x35);
const ACCENT_BTN: Color32 = Color32::from_rgb(0xc9, 0x4a, 0x1f);
const ACCENT_BTN_HOVER: Color32 = Color32::from_rgb(0xd8, 0x56, 0x29);
const OK: Color32 = Color32::from_rgb(0x4c, 0xd9, 0x64);
const OK_TINT: Color32 = Color32::from_rgb(0x1e, 0x2e, 0x20);
const OK_BORDER: Color32 = Color32::from_rgb(0x2d, 0x5a, 0x34);
const DANGER: Color32 = Color32::from_rgb(0xf0, 0x6d, 0x5e);
const DANGER_TINT: Color32 = Color32::from_rgb(0x34, 0x21, 0x1e);
const DANGER_BORDER: Color32 = Color32::from_rgb(0x5c, 0x33, 0x2d);
const ACCENT_TINT: Color32 = Color32::from_rgb(0x33, 0x22, 0x1c);
const QR_PAPER: Color32 = Color32::from_rgb(0xfc, 0xfb, 0xf8);
const QR_INK: Color32 = Color32::from_rgb(0x16, 0x15, 0x13);

const RUN_REG_PATH: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_REG_NAME: &str = "TabKeys";

#[derive(Clone)]
enum OtaState {
    Idle,
    Checking,
    UpToDate,
    Available { latest: String, url: Option<String>, digest: Option<String>, page_url: String },
    Downloading { latest: String, pct: f32, label: String },
    Installing,
    Error { title: String, detail: String, retry_url: Option<String>, retry_digest: Option<String>, latest: String },
}

pub struct TabKeysApp {
    ctx: Arc<AppContext>,
    endpoints: Vec<Endpoint>,
    selected_idx: usize,
    bt_present: bool,
    bt_connected: bool,
    autostart: bool,
    flash: Option<(String, String, Instant)>,
    ota: Arc<Mutex<OtaState>>,
    dark_caption_applied: bool,
    minimized_pending: bool,
    show_guide: bool,
    show_welcome: bool,
    quitting: bool,
    last_tooltip: String,
    tray: TrayHandle,
    qr_cache_url: String,
    qr_cache_n: usize,
    qr_cache_bits: Vec<bool>,
}

impl TabKeysApp {
    pub fn new(ctx: Arc<AppContext>, egui_ctx: egui::Context, start_minimized: bool) -> Self {
        let mut fonts = egui::FontDefinitions::default();
        fonts.font_data.insert(
            "cascadia_mono".to_owned(),
            egui::FontData::from_static(include_bytes!("../assets/cascadia-mono-700.ttf")),
        );
        fonts
            .families
            .entry(egui::FontFamily::Monospace)
            .or_default()
            .insert(0, "cascadia_mono".to_owned());
        egui_ctx.set_fonts(fonts);

        let (endpoints, bt_present, bt_connected) = detect_network_info();
        let tray = tray::start_tray(format!("TabKeys v{APP_VERSION}"), egui_ctx, Arc::clone(&ctx));
        Self {
            ctx,
            endpoints,
            selected_idx: 0,
            bt_present,
            bt_connected,
            autostart: is_autostart_enabled(),
            flash: None,
            ota: Arc::new(Mutex::new(OtaState::Idle)),
            dark_caption_applied: false,
            minimized_pending: start_minimized,
            show_guide: false,
            show_welcome: !start_minimized && !has_seen_welcome(),
            quitting: false,
            last_tooltip: String::new(),
            tray,
            qr_cache_url: String::new(),
            qr_cache_n: 0,
            qr_cache_bits: Vec::new(),
        }
    }

    fn hide_to_tray(&self, ctx: &egui::Context) {
        self.tray.hide_main_window();
        ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
    }

    fn show_from_tray(&mut self, ctx: &egui::Context) {
        self.dark_caption_applied = false;
        ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
        ctx.send_viewport_cmd(egui::ViewportCommand::InnerSize(Vec2::new(625.0, 392.0)));
        ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
    }

    fn quit_app(&mut self, ctx: &egui::Context) {
        self.quitting = true;
        self.tray.stop();
        self.ctx.controller.release_all();
        ctx.send_viewport_cmd(egui::ViewportCommand::Close);
    }

    fn current_ep(&self) -> Endpoint {
        self.endpoints
            .get(self.selected_idx)
            .cloned()
            .unwrap_or_else(|| Endpoint {
                ip: "127.0.0.1".into(),
                label: "Local".into(),
            })
    }

    fn flash_msg(&mut self, title: &str, sub: &str) {
        self.flash = Some((title.to_string(), sub.to_string(), Instant::now() + Duration::from_secs(2)));
    }

    fn refresh_network(&mut self) {
        let (eps, bp, bc) = detect_network_info();
        self.endpoints = eps;
        self.bt_present = bp;
        self.bt_connected = bc;
        if self.selected_idx >= self.endpoints.len() {
            self.selected_idx = 0;
        }
    }

    fn rotate_pin(&mut self) {
        let new_pin = generate_pin();
        self.ctx.controller.release_all();
        self.ctx.auth.rotate_pin(new_pin);
        self.flash_msg("PIN rotated", "Old tablet sessions signed out");
    }

    fn copy_text(&mut self, text: &str, title: &str, sub: &str) {
        match self.ctx.controller.set_clipboard_text(text) {
            Ok(()) => self.flash_msg(title, sub),
            Err(_) => self.flash_msg("Clipboard busy", "Try again in a moment"),
        }
    }

    fn start_update_check(&self) {
        *self.ota.lock().unwrap() = OtaState::Checking;
        let ota = Arc::clone(&self.ota);
        thread::spawn(move || {
            let info: UpdateInfo = updater::check_for_update();
            let mut g = ota.lock().unwrap();
            if !info.ok {
                *g = OtaState::Error {
                    title: "Update Check Failed".into(),
                    detail: info.error.unwrap_or_else(|| "Could not reach GitHub.".into()),
                    retry_url: None,
                    retry_digest: None,
                    latest: String::new(),
                };
            } else if !info.available {
                *g = OtaState::UpToDate;
            } else {
                *g = OtaState::Available {
                    latest: info.latest,
                    url: info.exe_url,
                    digest: info.exe_digest,
                    page_url: info.page_url,
                };
            }
        });
    }

    fn start_download(&self, latest: String, url: String, digest: Option<String>) {
        *self.ota.lock().unwrap() = OtaState::Downloading {
            latest: latest.clone(),
            pct: 0.0,
            label: "0%  Verifies SHA-256".into(),
        };
        let ota = Arc::clone(&self.ota);
        thread::spawn(move || {
            let dest: PathBuf = std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|d| d.join(format!(".TabKeys-rust-{latest}.exe"))))
                .unwrap_or_else(|| PathBuf::from(format!(".TabKeys-rust-{latest}.exe")));
            let ota_p = Arc::clone(&ota);
            let latest_p = latest.clone();
            let res = updater::download_verified_asset(&url, &dest, digest.as_deref(), |done, total| {
                if total > 0 {
                    let pct = (done as f32 / total as f32).clamp(0.0, 1.0);
                    let label = if pct >= 0.999 {
                        "Verifying SHA-256...".into()
                    } else {
                        format!(
                            "{}%  {:.1} / {:.1} MB",
                            (pct * 100.0) as u32,
                            done as f64 / 1_048_576.0,
                            total as f64 / 1_048_576.0
                        )
                    };
                    *ota_p.lock().unwrap() = OtaState::Downloading {
                        latest: latest_p.clone(),
                        pct,
                        label,
                    };
                }
            });
            match res {
                Ok(path) => {
                    *ota.lock().unwrap() = OtaState::Installing;
                    #[cfg(windows)]
                    {
                        let is_installed = std::env::current_exe()
                            .ok()
                            .and_then(|p| p.parent().map(|d| d.join("unins000.exe").exists()))
                            .unwrap_or(false);
                        if is_installed {
                            let _ = updater::launch_installer_update(&path);
                        } else {
                            let _ = updater::apply_exe_update(&path);
                        }
                    }
                    #[cfg(not(windows))]
                    let _ = path;
                    thread::sleep(Duration::from_millis(450));
                    std::process::exit(0);
                }
                Err(e) => {
                    *ota.lock().unwrap() = OtaState::Error {
                        title: "Update Failed".into(),
                        detail: e,
                        retry_url: Some(url),
                        retry_digest: digest,
                        latest,
                    };
                }
            }
        });
    }

    fn ensure_qr(&mut self, text: &str) {
        if self.qr_cache_url == text {
            return;
        }
        if let Ok(code) = QrCode::new(text.as_bytes()) {
            self.qr_cache_n = code.width();
            self.qr_cache_bits = code.to_colors().into_iter().map(|c| c == Color::Dark).collect();
            self.qr_cache_url = text.to_string();
        }
    }

    fn draw_qr(&self, ui: &mut egui::Ui, size: f32, bracket: Color32) -> egui::Response {
        let (rect, resp) = ui.allocate_exact_size(Vec2::splat(size), Sense::click());
        let p = ui.painter();
        let plate = rect.shrink(10.0);
        p.rect_filled(plate, Rounding::same(12.0), QR_PAPER);
        p.rect_stroke(plate, Rounding::same(12.0), Stroke::new(1.0_f32, Color32::from_rgba_unmultiplied(0, 0, 0, 28)));

        let b_len = 18.0;
        let b_pad = 2.0;
        let stroke = Stroke::new(2.5_f32, bracket);
        let l = rect.left() + b_pad;
        let r = rect.right() - b_pad;
        let t = rect.top() + b_pad;
        let b = rect.bottom() - b_pad;
        for pts in [
            [Pos2::new(l, t + b_len), Pos2::new(l, t), Pos2::new(l + b_len, t)],
            [Pos2::new(r - b_len, t), Pos2::new(r, t), Pos2::new(r, t + b_len)],
            [Pos2::new(l, b - b_len), Pos2::new(l, b), Pos2::new(l + b_len, b)],
            [Pos2::new(r - b_len, b), Pos2::new(r, b), Pos2::new(r, b - b_len)],
        ] {
            p.line_segment([pts[0], pts[1]], stroke);
            p.line_segment([pts[1], pts[2]], stroke);
        }

        if self.qr_cache_n > 0 {
            let margin = 3.0;
            let total = self.qr_cache_n as f32 + margin * 2.0;
            let cell = ((size - 28.0) / total).floor().max(2.0);
            let actual = cell * total;
            let ox = rect.left() + (size - actual) * 0.5;
            let oy = rect.top() + (size - actual) * 0.5;
            let n = self.qr_cache_n;
            for row in 0..n {
                for col in 0..n {
                    if self.qr_cache_bits[row * n + col] {
                        let x0 = ox + (col as f32 + margin) * cell;
                        let y0 = oy + (row as f32 + margin) * cell;
                        p.rect_filled(Rect::from_min_size(Pos2::new(x0, y0), Vec2::splat(cell)), Rounding::ZERO, QR_INK);
                    }
                }
            }
        }
        resp
    }
}

fn draw_logo(ui: &mut egui::Ui, w: f32, h: f32) {
    let (rect, _) = ui.allocate_exact_size(Vec2::new(w, h), Sense::hover());
    let sx = w / 36.0;
    let sy = h / 24.0;
    let p = ui.painter();
    p.rect(rect, Rounding::same(3.0), SURFACE_HI, Stroke::new(1.5_f32, INK));
    let r = |x0: f32, y0: f32, x1: f32, y1: f32| {
        Rect::from_min_max(
            Pos2::new(rect.left() + x0 * sx, rect.top() + y0 * sy),
            Pos2::new(rect.left() + x1 * sx, rect.top() + y1 * sy),
        )
    };
    p.rect_filled(r(5.0, 6.0, 10.0, 10.0), Rounding::same(1.0), INK);
    p.rect_filled(r(12.0, 6.0, 17.0, 10.0), Rounding::same(1.0), INK);
    p.rect_filled(r(19.0, 6.0, 31.0, 10.0), Rounding::same(1.0), ACCENT);
    p.rect_filled(r(5.0, 13.0, 31.0, 18.0), Rounding::same(1.0), INK);
}

fn ui_btn(ui: &mut egui::Ui, text: &str, primary: bool, ghost: bool) -> egui::Response {
    let (fill, hover, stroke, fg) = if primary {
        (ACCENT_BTN, ACCENT_BTN_HOVER, Stroke::NONE, Color32::from_rgb(0xff, 0xfa, 0xf5))
    } else if ghost {
        (Color32::TRANSPARENT, SURFACE_HI, Stroke::NONE, DIM)
    } else {
        (SURFACE_HI, Color32::from_rgb(0x35, 0x31, 0x2c), Stroke::new(1.0_f32, BORDER), INK)
    };
    let btn = egui::Button::new(RichText::new(text).size(12.5).strong().color(fg))
        .fill(fill)
        .stroke(stroke)
        .rounding(Rounding::same(7.0))
        .min_size(Vec2::new(0.0, 28.0));
    let old_h = ui.style().visuals.widgets.hovered;
    let old_a = ui.style().visuals.widgets.active;
    let mut hovered = old_h;
    hovered.bg_fill = hover;
    hovered.bg_stroke = if ghost { Stroke::new(1.0_f32, BORDER) } else { Stroke::new(1.0_f32, BORDER_HI) };
    let mut active = old_a;
    active.bg_fill = if primary { Color32::from_rgb(0xb8, 0x43, 0x1e) } else { SURFACE };
    active.bg_stroke = Stroke::new(1.0_f32, BORDER_HI);
    ui.style_mut().visuals.widgets.hovered = hovered;
    ui.style_mut().visuals.widgets.active = active;
    let resp = ui.add(btn);
    ui.style_mut().visuals.widgets.hovered = old_h;
    ui.style_mut().visuals.widgets.active = old_a;
    resp.on_hover_cursor(egui::CursorIcon::PointingHand)
}

fn ui_toggle(ui: &mut egui::Ui, on: &mut bool) -> egui::Response {
    let desired = Vec2::new(36.0, 20.0);
    let (rect, mut resp) = ui.allocate_exact_size(desired, Sense::click());
    if resp.clicked() {
        *on = !*on;
        resp.mark_changed();
    }
    let track = if *on { ACCENT_BTN } else { SURFACE_HI };
    let edge = if *on { Stroke::NONE } else { Stroke::new(1.0_f32, BORDER_HI) };
    let p = ui.painter();
    p.rect(rect, Rounding::same(10.0), track, edge);
    let cx = if *on { rect.right() - 10.0 } else { rect.left() + 10.0 };
    p.circle_filled(Pos2::new(cx, rect.center().y), 7.0, if *on { Color32::from_rgb(0xff, 0xfa, 0xf5) } else { DIM });
    resp.on_hover_cursor(egui::CursorIcon::PointingHand)
}

impl eframe::App for TabKeysApp {
    fn update(&mut self, ctx: &egui::Context, frame: &mut eframe::Frame) {
        if !self.dark_caption_applied {
            #[cfg(windows)]
            {
                use raw_window_handle::{HasWindowHandle, RawWindowHandle};
                if let Ok(h) = frame.window_handle() {
                    if let RawWindowHandle::Win32(win) = h.as_raw() {
                        self.tray.set_main_hwnd(win.hwnd.get());
                    }
                }
            }
            self.dark_caption_applied = true;
        }
        // Always guard WS_POPUP against winit restoring WS_CAPTION/WS_THICKFRAME after startup or restore.
        install_frameless_wndproc(frame, ctx.pixels_per_point());
        if self.minimized_pending {
            self.minimized_pending = false;
            self.hide_to_tray(ctx);
        }
        if ctx.input(|i| i.viewport().close_requested()) && !self.quitting {
            ctx.send_viewport_cmd(egui::ViewportCommand::CancelClose);
            self.hide_to_tray(ctx);
        }
        while let Ok(ev) = self.tray.rx.try_recv() {
            match ev {
                TrayEvent::Show => self.show_from_tray(ctx),
                TrayEvent::CheckUpdate => {
                    self.show_from_tray(ctx);
                    self.start_update_check();
                }
            }
        }
        if self.ctx.update_requested.swap(false, std::sync::atomic::Ordering::Relaxed) {
            self.show_from_tray(ctx);
            self.start_update_check();
        }
        let has_flash = self.flash.is_some();
        let ota_busy = matches!(*self.ota.lock().unwrap(), OtaState::Checking | OtaState::Downloading { .. } | OtaState::Installing);
        let repaint_ms = if has_flash || ota_busy { 500 } else { 2000 };
        ctx.request_repaint_after(Duration::from_millis(repaint_ms));

        let mut visuals = egui::Visuals::dark();
        visuals.panel_fill = BG;
        visuals.window_fill = BG;
        ctx.set_visuals(visuals);

        let devices = self.ctx.auth.active_devices(Duration::from_secs(10));
        let connected = !devices.is_empty();
        let tip = if let Some(d) = devices.first() {
            if devices.len() == 1 {
                if d.ip.is_empty() { format!("TabKeys — {}", d.name) } else { format!("TabKeys — {} ({})", d.name, d.ip) }
            } else {
                format!("TabKeys — {} devices connected", devices.len())
            }
        } else {
            format!("TabKeys v{APP_VERSION} — Waiting to pair")
        };
        if tip != self.last_tooltip {
            self.tray.set_tooltip(&tip);
            self.last_tooltip = tip;
        }
        let pin = self.ctx.auth.pin();
        let pin_fmt = if pin.len() == 6 {
            format!("{} {}", &pin[..3], &pin[3..])
        } else {
            pin.clone()
        };
        let ep = self.current_ep();
        let plain_url = format!("http://{}:{}/", ep.ip, self.ctx.port);
        let full_url = format!("{plain_url}?pin={pin}");
        self.ensure_qr(&full_url);

        if let Some((_, _, until)) = &self.flash {
            if Instant::now() >= *until {
                self.flash = None;
            }
        }

        // Integrated frameless window title bar (drag to move, logo, Refresh, Update, Minimize, Close/Hide)
        egui::TopBottomPanel::top("titlebar")
            .exact_height(36.0)
            .frame(egui::Frame::none().fill(STAGE_BG).inner_margin(egui::Margin::symmetric(14.0, 0.0)))
            .show_separator_line(true)
            .show(ctx, |ui| {
                ui.style_mut().visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0_f32, HAIRLINE);
                ui.horizontal_centered(|ui| {
                    draw_logo(ui, 22.0, 15.0);
                    ui.add_space(4.0);
                    ui.label(RichText::new("TabKeys").size(13.5).strong().color(INK));
                    ui.label(RichText::new(format!("v{APP_VERSION}")).font(FontId::monospace(10.5)).color(MUTED));

                    // Make the empty middle area drag the window
                    let right_reserved = 268.0;
                    let drag_w = (ui.available_width() - right_reserved).max(20.0);
                    let (_drag_rect, drag_resp) = ui.allocate_exact_size(Vec2::new(drag_w, 34.0), Sense::click_and_drag());
                    if drag_resp.drag_started_by(egui::PointerButton::Primary) {
                        ctx.send_viewport_cmd(egui::ViewportCommand::StartDrag);
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        // Custom Close (hides to tray) with red hover
                        let (cr, c_resp) = ui.allocate_exact_size(Vec2::new(30.0, 26.0), Sense::click());
                        let c_bg = if c_resp.hovered() { DANGER_TINT } else { Color32::TRANSPARENT };
                        let c_fg = if c_resp.hovered() { DANGER } else { DIM };
                        ui.painter().rect_filled(cr, Rounding::same(6.0), c_bg);
                        let cc = cr.center();
                        let s = Stroke::new(1.6_f32, c_fg);
                        ui.painter().line_segment([cc + Vec2::new(-4.5, -4.5), cc + Vec2::new(4.5, 4.5)], s);
                        ui.painter().line_segment([cc + Vec2::new(4.5, -4.5), cc + Vec2::new(-4.5, 4.5)], s);
                        if c_resp.on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
                            self.hide_to_tray(ctx);
                        }

                        // Custom Minimize button
                        let (mr, m_resp) = ui.allocate_exact_size(Vec2::new(30.0, 26.0), Sense::click());
                        let m_bg = if m_resp.hovered() { SURFACE_HI } else { Color32::TRANSPARENT };
                        let m_fg = if m_resp.hovered() { INK } else { DIM };
                        ui.painter().rect_filled(mr, Rounding::same(6.0), m_bg);
                        let mc = mr.center();
                        ui.painter().line_segment([mc + Vec2::new(-4.5, 1.0), mc + Vec2::new(4.5, 1.0)], Stroke::new(1.6_f32, m_fg));
                        if m_resp.on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
                            ctx.send_viewport_cmd(egui::ViewportCommand::Minimized(true));
                        }

                        ui.add_space(4.0);
                        if ui_btn(ui, "Update", false, true).clicked() {
                            self.show_guide = false;
                            self.start_update_check();
                        }
                        if ui_btn(ui, "Guide", false, true).clicked() {
                            self.show_guide = !self.show_guide;
                        }
                        if ui_btn(ui, "Refresh", false, true).clicked() {
                            self.refresh_network();
                        }
                    });
                });
            });

        // Bottom utility footer
        egui::TopBottomPanel::bottom("footer")
            .exact_height(50.0)
            .frame(egui::Frame::none().fill(STAGE_BG).inner_margin(egui::Margin::symmetric(18.0, 0.0)))
            .show_separator_line(true)
            .show(ctx, |ui| {
                ui.style_mut().visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0_f32, HAIRLINE);
                ui.horizontal_centered(|ui| {
                    let mut on = self.autostart;
                    if ui_toggle(ui, &mut on).changed() {
                        match set_autostart(on) {
                            Ok(()) => {
                                self.autostart = on;
                                self.flash_msg("Startup updated", if on { "Enabled at Windows sign-in" } else { "Removed from Windows sign-in" });
                            }
                            Err(e) => self.flash_msg("Startup unchanged", &e),
                        }
                    }
                    ui.add_space(6.0);
                    ui.label(RichText::new("Start with Windows").size(12.5).color(INK_SOFT));

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui_btn(ui, "Quit", false, true).clicked() {
                            self.quit_app(ctx);
                        }
                        if ui_btn(ui, "Hide", false, false).clicked() {
                            self.hide_to_tray(ctx);
                        }
                        if ui_btn(ui, "Received", false, false).clicked() {
                            let _ = std::fs::create_dir_all(&self.ctx.received_dir);
                            let _ = std::process::Command::new("explorer").arg(&self.ctx.received_dir).spawn();
                        }
                        if ui_btn(ui, "Copy URL", false, false).clicked() {
                            self.copy_text(&full_url, "Link copied", "Auto-pair URL on clipboard");
                        }
                    });
                });
            });

        let ota_snapshot = self.ota.lock().unwrap().clone();
        if !matches!(ota_snapshot, OtaState::Idle) {
            egui::CentralPanel::default()
                .frame(egui::Frame::none().fill(BG))
                .show(ctx, |ui| {
                    self.render_ota_overlay(ui, ota_snapshot);
                });
        } else if self.show_welcome {
            egui::CentralPanel::default()
                .frame(egui::Frame::none().fill(BG))
                .show(ctx, |ui| {
                    self.render_welcome_overlay(ui);
                });
        } else if self.show_guide {
            egui::CentralPanel::default()
                .frame(egui::Frame::none().fill(BG).inner_margin(egui::Margin::symmetric(20.0, 14.0)))
                .show(ctx, |ui| {
                    self.render_guide_overlay(ui);
                });
        } else {
            // Fixed-width Left QR Stage so vertical_centered never steals right-deck space.
            egui::SidePanel::left("qr_stage")
                .exact_width(260.0)
                .resizable(false)
                .show_separator_line(true)
                .frame(egui::Frame::none().fill(STAGE_BG).inner_margin(egui::Margin::symmetric(20.0, 26.0)))
                .show(ctx, |ui| {
                    ui.style_mut().visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0_f32, HAIRLINE);
                    ui.vertical_centered(|ui| {
                        let bracket = if connected { OK } else { ACCENT };
                        if self.draw_qr(ui, 200.0, bracket).on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
                            self.copy_text(&full_url, "Link copied", "Auto-pair URL on clipboard");
                        }
                        ui.add_space(10.0);
                        if ui.add(egui::Label::new(RichText::new(&plain_url).font(FontId::monospace(12.0)).strong().color(INK)).sense(Sense::click())).clicked() {
                            self.copy_text(&full_url, "Link copied", "Auto-pair URL on clipboard");
                        }
                        ui.add_space(2.0);
                        ui.label(RichText::new("Click QR to copy link").size(11.0).color(MUTED));
                    });
                });

            // Right Control Deck fills exact remaining 365px.
            egui::CentralPanel::default()
                .frame(egui::Frame::none().fill(BG).inner_margin(egui::Margin::symmetric(22.0, 26.0)))
                .show(ctx, |ui| {
                            let (dot, title, sub, sub_col) = if let Some((ft, fs, _)) = &self.flash {
                                (OK, ft.clone(), fs.clone(), OK)
                            } else if let Some(d) = devices.first() {
                                if devices.len() == 1 {
                                    let sub = if d.ip.is_empty() { "Connected".into() } else { format!("Connected at {}", d.ip) };
                                    (OK, d.name.clone(), sub, OK)
                                } else {
                                    (OK, format!("{} devices connected", devices.len()), d.name.clone(), OK)
                                }
                            } else {
                                (MUTED, "Waiting to pair".into(), "Scan the QR code in TabKeys".into(), DIM)
                            };
                            ui.horizontal(|ui| {
                                let (dr, _) = ui.allocate_exact_size(Vec2::splat(10.0), Sense::hover());
                                ui.painter().circle_filled(dr.center(), 4.0, dot);
                                ui.label(RichText::new(title).size(15.0).strong().color(INK));
                            });
                            ui.horizontal(|ui| {
                                ui.add_space(18.0);
                                ui.label(RichText::new(sub).size(12.5).color(sub_col));
                            });

                            ui.add_space(16.0);

                            // Recessed PIN strip
                            egui::Frame::none()
                                .fill(SURFACE)
                                .stroke(Stroke::new(1.0_f32, BORDER))
                                .rounding(Rounding::same(10.0))
                                .inner_margin(egui::Margin::symmetric(14.0, 12.0))
                                .show(ui, |ui| {
                                    ui.horizontal(|ui| {
                                        ui.label(RichText::new("PIN").size(12.0).strong().color(MUTED));
                                        ui.add_space(6.0);
                                        ui.label(RichText::new(&pin_fmt).font(FontId::monospace(24.0)).strong().color(ACCENT_TEXT));
                                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                            if ui_btn(ui, "New", false, false).clicked() {
                                                self.rotate_pin();
                                            }
                                            if ui_btn(ui, "Copy", false, false).clicked() {
                                                self.copy_text(&pin, "PIN copied", &format!("{pin_fmt} on clipboard"));
                                            }
                                        });
                                    });
                                });

                            ui.add_space(14.0);

                            // Network segmented control
                            ui.horizontal(|ui| {
                                ui.label(RichText::new("Network").size(12.5).color(DIM));
                                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                    egui::Frame::none()
                                        .fill(STAGE_BG)
                                        .stroke(Stroke::new(1.0_f32, HAIRLINE))
                                        .rounding(Rounding::same(10.0))
                                        .inner_margin(egui::Margin::same(3.0))
                                        .show(ui, |ui| {
                                            ui.horizontal(|ui| {
                                                for i in (0..self.endpoints.len()).rev() {
                                                    let active = i == self.selected_idx;
                                                    let label = self.endpoints[i].label.clone();
                                                    let btn = egui::Button::new(
                                                        RichText::new(&label)
                                                            .size(11.5)
                                                            .strong()
                                                            .color(if active { INK } else { DIM }),
                                                    )
                                                    .fill(if active { SURFACE_HI } else { Color32::TRANSPARENT })
                                                    .stroke(if active { Stroke::new(1.0_f32, BORDER_HI) } else { Stroke::NONE })
                                                    .rounding(Rounding::same(6.0));
                                                    if ui.add(btn).on_hover_cursor(egui::CursorIcon::PointingHand).clicked() {
                                                        self.selected_idx = i;
                                                    }
                                                }
                                            });
                                        });
                                });
                            });

                            ui.add_space(12.0);
                            let lat_hint = match ep.label.as_str() {
                                "USB" => "~1–3 ms · Lowest lag, charges tablet",
                                "Hotspot" => "~3–8 ms · Direct Wi-Fi, bypasses router",
                                "Wi-Fi" => "~5–15 ms · Everyday wireless link",
                                "Bluetooth" => "~15–40 ms · Backup when offline",
                                _ => "Local network connection",
                            };
                            ui.label(RichText::new(lat_hint).size(11.5).color(INK_SOFT));
                            ui.add_space(4.0);
                            let (nt, nc) = if self.bt_connected {
                                ("Bluetooth PAN connected", OK)
                            } else if self.bt_present {
                                ("Bluetooth ready (enable tethering on tablet)", DIM)
                            } else {
                                ("Same Wi-Fi, hotspot, or USB tethering", DIM)
                            };
                            ui.label(RichText::new(nt).size(11.0).color(nc));
                            if let Some((mac, ch)) = self.ctx.bt_info.lock().unwrap().clone() {
                                ui.add_space(2.0);
                                ui.label(RichText::new(format!("RFCOMM {mac} (ch {ch})")).font(FontId::monospace(10.5)).color(MUTED));
                            }
                });
        }

        // Crisp 1px outer frame border for the frameless window.
        let screen = ctx.screen_rect();
        ctx.layer_painter(egui::LayerId::new(egui::Order::Foreground, egui::Id::new("win_border")))
            .rect_stroke(screen.shrink(0.5), Rounding::ZERO, Stroke::new(1.0_f32, BORDER));
    }
}

impl TabKeysApp {
    fn render_welcome_overlay(&mut self, ui: &mut egui::Ui) {
        let top_pad = ((ui.available_height() - 248.0) * 0.5).max(8.0);
        ui.add_space(top_pad);
        ui.vertical_centered(|ui| {
            egui::Frame::none()
                .fill(SURFACE)
                .stroke(Stroke::new(1.0_f32, BORDER))
                .rounding(Rounding::same(12.0))
                .inner_margin(egui::Margin::symmetric(24.0, 18.0))
                .show(ui, |ui| {
                    ui.set_width(460.0);
                    ui.with_layout(egui::Layout::top_down(egui::Align::Center), |ui| {
                        draw_logo(ui, 36.0, 24.0);
                        ui.add_space(8.0);
                        ui.label(RichText::new("Welcome to TabKeys").size(18.0).strong().color(INK));
                        ui.add_space(3.0);
                        ui.label(RichText::new("Turn your Android tablet or phone into a low-latency PC keyboard, trackpad & bridge.").size(11.5).color(DIM));
                        ui.add_space(12.0);
                    });
                    ui.with_layout(egui::Layout::top_down(egui::Align::LEFT), |ui| {
                        for line in [
                            "1. Pair in seconds — scan the QR code or enter the 6-digit PIN.",
                            "2. Fast links — USB Tethering, Hotspot, Wi-Fi, or Bluetooth HID for lock-screen PIN.",
                            "3. Always ready — lives in the Windows tray with silent verified updates.",
                        ] {
                            ui.label(RichText::new(line).size(11.5).color(INK_SOFT));
                            ui.add_space(4.0);
                        }
                    });
                    ui.add_space(10.0);
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui_btn(ui, "Get Started", true, false).clicked() {
                            mark_welcome_seen();
                            self.show_welcome = false;
                        }
                        if ui_btn(ui, "Open Guide", false, false).clicked() {
                            mark_welcome_seen();
                            self.show_welcome = false;
                            self.show_guide = true;
                        }
                    });
                });
        });
    }

    fn render_guide_overlay(&mut self, ui: &mut egui::Ui) {
        ui.horizontal(|ui| {
            ui.label(RichText::new("TabKeys Complete Guide").size(16.0).strong().color(INK));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                if ui_btn(ui, "Close", false, false).clicked() {
                    self.show_guide = false;
                }
            });
        });
        ui.add_space(8.0);
        let section = |ui: &mut egui::Ui, heading: &str, lines: &[&str]| {
            egui::Frame::none()
                .fill(SURFACE)
                .stroke(Stroke::new(1.0_f32, BORDER))
                .rounding(Rounding::same(8.0))
                .inner_margin(egui::Margin::symmetric(12.0, 9.0))
                .show(ui, |ui| {
                    ui.set_width(ui.available_width());
                    ui.label(RichText::new(heading).size(13.0).strong().color(ACCENT_TEXT));
                    ui.add_space(3.0);
                    for l in lines {
                        ui.add(egui::Label::new(RichText::new(*l).size(11.5).color(INK_SOFT)).wrap());
                    }
                });
            ui.add_space(7.0);
        };
        egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            section(ui, "1. Quick Start & Pairing", &[
                "- Open TabKeys on Android/tablet and scan the QR code on the left.",
                "- Or tap the detected PC and enter the 6-digit PIN (auto-pairs after 6 digits).",
                "- Click the QR code or Copy URL anytime to copy the auto-pair link.",
                "- Click New PIN to rotate the PIN and sign out old tablet sessions.",
            ]);
            section(ui, "2. Networks (Fastest & Most Stable First)", &[
                "1. USB Tethering (~1-3 ms) — rock solid desk setup, also charges tablet.",
                "2. PC Mobile Hotspot (~3-8 ms) — direct Wi-Fi, bypasses router load.",
                "3. Home Wi-Fi 5 GHz (~5-15 ms) — best everyday wireless connection.",
                "4. Bluetooth HID (~8-20 ms) — lock-screen PIN mode (no PC app needed).",
                "5. Bluetooth RFCOMM / Tethering (~15-40 ms) — backup when offline.",
                "- TabKeys auto-sorts USB > Hotspot > Wi-Fi > LAN > Bluetooth. Click Refresh after plugging USB or enabling hotspot.",
            ]);
            section(ui, "3. Lock Screen PIN (Bluetooth HID)", &[
                "- Pair tablet & PC once in Windows Bluetooth settings.",
                "- In TabKeys Android, open Bluetooth picker -> pick PC -> HID Keyboard (Lock Screen · No PIN).",
                "- Wait for 'HID Lock-Screen Ready', lock Windows (Win+L), and type your PIN on Num or Keys tab.",
            ]);
            section(ui, "4. Modes & Features", &[
                "- Keys: Full keyboard, quick-action strip (Undo/Copy/Cut/Paste/Select All/Alt+Tab/Desktop), glide typing, Text/dictation bar, Fn row.",
                "- Trackpad: 1-finger move/tap click, 2-finger scroll & right-click, mouse buttons.",
                "- Numpad: Numbers, navigation, volume & media play/pause.",
                "- Vibe: App profiles for vibe-coding prompts, AI shortcuts & coding symbols.",
                "- Send: Paste text (50,000 chars) or send photos/videos/files (up to 200 MB) straight to received\\ and Windows clipboard (Ctrl+V).",
            ]);
            section(ui, "5. Tray, Auto-Start & Updates", &[
                "- Closing (X) or Hide minimizes to the Windows system tray.",
                "- Single left-click or right-click the tray icon for Show, Copy PIN, New PIN, Open Received Folder, Check for Updates, or Quit.",
                "- Toggle 'Start with Windows' in the bottom footer to launch minimized at sign-in.",
                "- Click Update to download & verify SHA-256 updates silently from GitHub Releases.",
            ]);
            section(ui, "6. Troubleshooting", &[
                "- Stuck Shift/Ctrl/Alt/Win? Use Options -> Unlock stuck keys on tablet.",
                "- Can't connect? Confirm both devices share the same network and click Refresh.",
                "- Bluetooth HID blocked error? That tablet's OS disables BluetoothHidDevice; use Windows lock-screen On-Screen Keyboard instead.",
            ]);
        });
    }

    fn render_ota_overlay(&mut self, ui: &mut egui::Ui, state: OtaState) {
        let (accent, tint, border, title, detail, progress, primary, secondary) = match state {
            OtaState::Checking => (ACCENT_TEXT, ACCENT_TINT, BORDER, "Checking for Updates".to_string(), "Contacting GitHub Releases...".to_string(), None, None, None),
            OtaState::UpToDate => (OK, OK_TINT, OK_BORDER, "Up to Date".into(), format!("TabKeys v{APP_VERSION} is the latest version."), None, Some(("Done", 0u8)), None),
            OtaState::Available { latest, url, .. } => {
                let p_act = if url.is_some() { ("Install Update", 1u8) } else { ("Open Releases", 2u8) };
                (ACCENT_TEXT, ACCENT_TINT, BORDER, "Update Available".into(), format!("v{APP_VERSION} to v{latest}"), None, Some(p_act), Some(("Later", 0u8)))
            }
            OtaState::Downloading { latest, pct, label } => (ACCENT_TEXT, ACCENT_TINT, BORDER, format!("Downloading v{latest}"), label, Some(pct), None, None),
            OtaState::Installing => (OK, OK_TINT, OK_BORDER, "Installing Update".into(), "Restarting TabKeys...".into(), None, None, None),
            OtaState::Error { title, detail, retry_url, .. } => (DANGER, DANGER_TINT, DANGER_BORDER, title, detail, None, Some(("Retry", if retry_url.is_some() { 3u8 } else { 4u8 })), Some(("Close", 0u8))),
            OtaState::Idle => return,
        };

        let has_buttons = primary.is_some() || secondary.is_some();
        let est_h = 158.0
            + if progress.is_some() { 24.0 } else { 0.0 }
            + if has_buttons { 48.0 } else { 0.0 };
        let top_pad = ((ui.available_height() - est_h) * 0.5).max(8.0);
        ui.add_space(top_pad);
        ui.vertical_centered(|ui| {
            egui::Frame::none()
                .fill(SURFACE)
                .stroke(Stroke::new(1.0_f32, border))
                .rounding(Rounding::same(12.0))
                .inner_margin(egui::Margin::symmetric(28.0, 22.0))
                .show(ui, |ui| {
                    ui.set_width(312.0);
                    ui.with_layout(egui::Layout::top_down(egui::Align::Center), |ui| {
                        let (gr, _) = ui.allocate_exact_size(Vec2::splat(56.0), Sense::hover());
                        let p = ui.painter();
                        p.circle(gr.center(), 24.0, tint, Stroke::new(2.0_f32, accent));
                        let c = gr.center();
                        let sw = Stroke::new(2.8_f32, accent);
                        if accent == OK {
                            p.line_segment([c + Vec2::new(-10.0, 1.0), c + Vec2::new(-3.0, 8.0)], sw);
                            p.line_segment([c + Vec2::new(-3.0, 8.0), c + Vec2::new(11.0, -7.0)], sw);
                        } else if accent == DANGER {
                            p.line_segment([c + Vec2::new(-8.0, -8.0), c + Vec2::new(8.0, 8.0)], sw);
                            p.line_segment([c + Vec2::new(8.0, -8.0), c + Vec2::new(-8.0, 8.0)], sw);
                        } else {
                            p.line_segment([c + Vec2::new(0.0, -10.0), c + Vec2::new(0.0, 9.0)], sw);
                            p.line_segment([c + Vec2::new(-8.0, 2.0), c + Vec2::new(0.0, 10.0)], sw);
                            p.line_segment([c + Vec2::new(8.0, 2.0), c + Vec2::new(0.0, 10.0)], sw);
                        }
                        ui.add_space(12.0);
                        ui.label(RichText::new(title).size(19.0).strong().color(INK));
                        ui.add_space(4.0);
                        ui.add(egui::Label::new(RichText::new(detail).size(12.5).color(DIM)).wrap());

                        if let Some(pct) = progress {
                            ui.add_space(16.0);
                            let (tr, _) = ui.allocate_exact_size(Vec2::new(296.0, 8.0), Sense::hover());
                            ui.painter().rect_filled(tr, Rounding::same(4.0), STAGE_BG);
                            let fw = (296.0 * pct).max(if pct > 0.0 { 8.0 } else { 0.0 });
                            if fw > 0.0 {
                                ui.painter().rect_filled(Rect::from_min_size(tr.min, Vec2::new(fw, 8.0)), Rounding::same(4.0), ACCENT);
                            }
                        }

                        if primary.is_some() || secondary.is_some() {
                            ui.add_space(18.0);
                            let pad_x = 16.0_f32;
                            let pad_y = 6.0_f32;
                            let gap = if primary.is_some() && secondary.is_some() { 10.0 } else { 0.0 };
                            let btn_w = |ui: &egui::Ui, label: &str, has_stroke: bool| {
                                let text_w = ui.painter()
                                    .layout_no_wrap(label.to_string(), egui::FontId::proportional(12.5), INK)
                                    .size()
                                    .x;
                                text_w + pad_x * 2.0 + if has_stroke { 2.0 } else { 0.0 }
                            };
                            let sec_w = secondary.map(|(sl, _)| btn_w(ui, sl, true)).unwrap_or(0.0);
                            let pri_w = primary.map(|(pl, _)| btn_w(ui, pl, false)).unwrap_or(0.0);
                            let total_w = sec_w + gap + pri_w;
                            let side = ((ui.available_width() - total_w) * 0.5).max(0.0);
                            ui.horizontal(|ui| {
                                ui.spacing_mut().item_spacing.x = 0.0;
                                ui.spacing_mut().button_padding = Vec2::new(pad_x, pad_y);
                                ui.add_space(side);
                                if let Some((slabel, _)) = secondary {
                                    if ui_btn(ui, slabel, false, false).clicked() {
                                        *self.ota.lock().unwrap() = OtaState::Idle;
                                    }
                                    if primary.is_some() {
                                        ui.add_space(gap);
                                    }
                                }
                                if let Some((plabel, action)) = primary {
                                    if ui_btn(ui, plabel, true, false).clicked() {
                                        let snap = self.ota.lock().unwrap().clone();
                                        match action {
                                            0 => *self.ota.lock().unwrap() = OtaState::Idle,
                                            1 => {
                                                if let OtaState::Available { latest, url: Some(u), digest, .. } = snap {
                                                    self.start_download(latest, u, digest);
                                                }
                                            }
                                            2 => {
                                                if let OtaState::Available { page_url, .. } = snap {
                                                    #[cfg(windows)]
                                                    {
                                                        use std::os::windows::process::CommandExt;
                                                        let _ = std::process::Command::new("cmd")
                                                            .args(["/C", "start", "", &page_url])
                                                            .creation_flags(0x0800_0000)
                                                            .spawn();
                                                    }
                                                }
                                                *self.ota.lock().unwrap() = OtaState::Idle;
                                            }
                                            3 => {
                                                if let OtaState::Error { retry_url: Some(u), retry_digest, latest, .. } = snap {
                                                    self.start_download(latest, u, retry_digest);
                                                }
                                            }
                                            _ => self.start_update_check(),
                                        }
                                    }
                                }
                            });
                        }
                    });
                });
        });
    }
}

#[cfg(windows)]
fn welcome_flag_path() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("TabKeys").join("welcomed"))
}

#[cfg(not(windows))]
fn welcome_flag_path() -> Option<PathBuf> {
    None
}

fn has_seen_welcome() -> bool {
    welcome_flag_path().map(|p| p.exists()).unwrap_or(true)
}

fn mark_welcome_seen() {
    if let Some(p) = welcome_flag_path() {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, "1");
    }
}

#[cfg(windows)]
fn is_autostart_enabled() -> bool {
    winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(RUN_REG_PATH)
        .and_then(|k| k.get_value::<String, _>(RUN_REG_NAME))
        .is_ok()
}

#[cfg(not(windows))]
fn is_autostart_enabled() -> bool {
    false
}

#[cfg(windows)]
fn set_autostart(enabled: bool) -> Result<(), String> {
    let hkcu = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER);
    let (key, _) = hkcu.create_subkey(RUN_REG_PATH).map_err(|e| e.to_string())?;
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        key.set_value(RUN_REG_NAME, &format!("\"{}\" --minimized", exe.display()))
            .map_err(|e| e.to_string())?;
    } else {
        let _ = key.delete_value(RUN_REG_NAME);
    }
    Ok(())
}

#[cfg(not(windows))]
fn set_autostart(_enabled: bool) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
static ORIG_WNDPROC: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);

#[cfg(windows)]
unsafe extern "system" fn frameless_wndproc(
    hwnd: windows_sys::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows_sys::Win32::Foundation::WPARAM,
    lparam: windows_sys::Win32::Foundation::LPARAM,
) -> windows_sys::Win32::Foundation::LRESULT {
    use windows_sys::Win32::UI::WindowsAndMessaging::{CallWindowProcW, WM_NCCALCSIZE};
    // Returning 0 when wParam == TRUE makes the entire window rect the client area (0px top caption band).
    if msg == WM_NCCALCSIZE && wparam != 0 {
        return 0;
    }
    let orig = ORIG_WNDPROC.load(std::sync::atomic::Ordering::Relaxed);
    if orig != 0 {
        let proc: windows_sys::Win32::UI::WindowsAndMessaging::WNDPROC = Some(std::mem::transmute(orig));
        return CallWindowProcW(proc, hwnd, msg, wparam, lparam);
    }
    0
}

#[cfg(windows)]
fn install_frameless_wndproc(frame: &eframe::Frame, ppp: f32) {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};
    use std::sync::atomic::Ordering;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, GetWindowLongW, SetWindowLongPtrW, SetWindowLongW, SetWindowPos,
        GWLP_WNDPROC, GWL_STYLE, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOZORDER,
        WS_CAPTION, WS_MAXIMIZEBOX, WS_POPUP, WS_THICKFRAME,
    };
    if let Ok(handle) = frame.window_handle() {
        if let RawWindowHandle::Win32(win) = handle.as_raw() {
            let hwnd = win.hwnd.get() as windows_sys::Win32::Foundation::HWND;
            unsafe {
                if ORIG_WNDPROC.load(Ordering::Relaxed) == 0 {
                    let prev = GetWindowLongPtrW(hwnd, GWLP_WNDPROC) as usize;
                    if prev != 0 && prev != frameless_wndproc as *const () as usize {
                        ORIG_WNDPROC.store(prev, Ordering::Relaxed);
                        SetWindowLongPtrW(
                            hwnd,
                            GWLP_WNDPROC,
                            frameless_wndproc as *const () as isize,
                        );
                    }
                }
                // Verified live on Win10: strip caption/thickframe/maximize and switch to WS_POPUP
                // so winit/DWM renders zero black top band and shows the full 625x392 footer.
                let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
                let bad = WS_CAPTION | WS_THICKFRAME | WS_MAXIMIZEBOX;
                if (style & bad) != 0 {
                    let next = (style & !bad) | WS_POPUP;
                    SetWindowLongW(hwnd, GWL_STYLE, next as i32);
                    let w = (625.0 * ppp.max(1.0)).round() as i32;
                    let h = (392.0 * ppp.max(1.0)).round() as i32;
                    SetWindowPos(
                        hwnd,
                        std::ptr::null_mut(),
                        0,
                        0,
                        w,
                        h,
                        SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                    );
                }
            }
        }
    }
}

#[cfg(not(windows))]
fn install_frameless_wndproc(_frame: &eframe::Frame, _ppp: f32) {}
