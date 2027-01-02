use crate::auth::AuthState;
use crate::input_win::{validate_action, InputAction, InputController};
use crate::version::{APP_VERSION, COOKIE_NAME, DISCOVERY_MAGIC, DISCOVERY_PORT};
use rust_embed::Embed;
use serde::Deserialize;
use serde_json::json;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, TcpListener, TcpStream, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tungstenite::protocol::Role;
use tungstenite::{Message, WebSocket};

const MAX_BODY_BYTES: usize = 4096;
const MAX_CLIPBOARD_BODY_BYTES: usize = 256 * 1024;
const MAX_CLIPBOARD_CHARS: usize = 50_000;
const MAX_UPLOAD_BYTES: u64 = 200 * 1024 * 1024;
const UPLOAD_CHUNK_BYTES: usize = 64 * 1024;

#[derive(Embed)]
#[folder = "../static"]
struct StaticAssets;

#[derive(Clone, Debug)]
pub struct Endpoint {
    pub ip: String,
    pub label: String,
}

pub struct AppContext {
    pub auth: AuthState,
    pub controller: InputController,
    pub port: u16,
    pub received_dir: PathBuf,
    pub bt_info: std::sync::Mutex<Option<(String, u32)>>,
    pub update_requested: AtomicBool,
}

impl AppContext {
    pub fn new(pin: String, port: u16, received_dir: PathBuf) -> Self {
        Self {
            auth: AuthState::new(pin),
            controller: InputController::new(),
            port,
            received_dir,
            bt_info: std::sync::Mutex::new(None),
            update_requested: AtomicBool::new(false),
        }
    }
}

pub fn sanitize_filename(raw: &str) -> String {
    let decoded = percent_decode(raw);
    let base = decoded
        .replace('\\', "/")
        .rsplit('/')
        .next()
        .unwrap_or("")
        .to_string();
    let cleaned: String = base
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(|c| c == ' ' || c == '.');
    if trimmed.is_empty() {
        return "upload.bin".into();
    }
    let p = Path::new(trimmed);
    let stem_raw = p.file_stem().and_then(|s| s.to_str()).unwrap_or("upload");
    let stem: String = stem_raw.chars().take(80).collect::<String>().trim_matches(|c| c == ' ' || c == '.').to_string();
    let stem = if stem.is_empty() { "upload".to_string() } else { stem };
    let upper = stem.to_ascii_uppercase();
    let reserved = matches!(
        upper.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "COM1" | "COM2" | "COM3" | "COM4" | "COM5"
            | "COM6" | "COM7" | "COM8" | "COM9" | "LPT1" | "LPT2" | "LPT3" | "LPT4"
            | "LPT5" | "LPT6" | "LPT7" | "LPT8" | "LPT9"
    );
    let safe_stem = if reserved { format!("_{stem}") } else { stem };
    match p.extension().and_then(|e| e.to_str()) {
        Some(ext) if !ext.is_empty() => {
            let ext_short: String = ext.chars().take(15).collect();
            format!("{safe_stem}.{ext_short}")
        }
        _ => safe_stem,
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(b) = u8::from_str_radix(hex, 16) {
                    out.push(b);
                    i += 3;
                    continue;
                }
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn unique_dest_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }
    let p = Path::new(filename);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("upload");
    let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
    for i in 1..10_000 {
        let name = if ext.is_empty() {
            format!("{stem}_{i}")
        } else {
            format!("{stem}_{i}.{ext}")
        };
        let alt = dir.join(name);
        if !alt.exists() {
            return alt;
        }
    }
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    dir.join(format!("{stem}_{ts}"))
}

fn content_type_for(path: &str) -> &'static str {
    match path.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" => "application/javascript; charset=utf-8",
        "json" => "application/manifest+json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

pub fn get_hostname() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "TabKeys-PC".into())
}

#[cfg(windows)]
fn wide_ptr_to_string(ptr: *const u16) -> String {
    if ptr.is_null() {
        return String::new();
    }
    let mut len = 0;
    unsafe {
        while *ptr.add(len) != 0 {
            len += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len))
    }
}

#[cfg(windows)]
fn detect_windows_adapters() -> (Vec<Endpoint>, bool, bool) {
    #[repr(C)]
    struct SocketAddress {
        lp_sockaddr: *const u8,
        i_sockaddr_length: i32,
    }
    #[repr(C)]
    struct UnicastAddr {
        length: u32,
        flags: u32,
        next: *const UnicastAddr,
        address: SocketAddress,
    }
    #[repr(C)]
    struct AdapterAddr {
        length: u32,
        if_index: u32,
        next: *const AdapterAddr,
        adapter_name: *const u8,
        first_unicast_address: *const UnicastAddr,
        first_anycast_address: *const u8,
        first_multicast_address: *const u8,
        first_dns_server_address: *const u8,
        dns_suffix: *const u16,
        description: *const u16,
        friendly_name: *const u16,
        physical_address: [u8; 8],
        physical_address_length: u32,
        flags: u32,
        mtu: u32,
        if_type: u32,
        oper_status: i32,
    }
    #[link(name = "iphlpapi")]
    extern "system" {
        fn GetAdaptersAddresses(
            family: u32,
            flags: u32,
            reserved: *const core::ffi::c_void,
            adapter_addresses: *mut u8,
            size_pointer: *mut u32,
        ) -> u32;
    }

    const AF_INET: u32 = 2;
    const GAA_SKIP: u32 = 0x0002 | 0x0004 | 0x0008;
    const ERROR_BUFFER_OVERFLOW: u32 = 111;
    const IF_OPER_STATUS_UP: i32 = 1;
    const IF_TYPE_IEEE80211: u32 = 71;

    let mut size: u32 = 16384;
    let mut buf = vec![0u8; size as usize];
    let mut ret = unsafe { GetAdaptersAddresses(AF_INET, GAA_SKIP, std::ptr::null(), buf.as_mut_ptr(), &mut size) };
    if ret == ERROR_BUFFER_OVERFLOW {
        buf.resize(size as usize, 0);
        ret = unsafe { GetAdaptersAddresses(AF_INET, GAA_SKIP, std::ptr::null(), buf.as_mut_ptr(), &mut size) };
    }
    if ret != 0 {
        return (Vec::new(), false, false);
    }

    let mut endpoints: Vec<Endpoint> = Vec::new();
    let mut bt_present = false;
    let mut bt_connected = false;
    let mut ptr = buf.as_ptr() as *const AdapterAddr;
    while !ptr.is_null() {
        let ad = unsafe { &*ptr };
        let iface = wide_ptr_to_string(ad.friendly_name);
        let desc = wide_ptr_to_string(ad.description);
        let lower = format!("{iface} {desc}").to_ascii_lowercase();
        if lower.contains("bluetooth") {
            bt_present = true;
            if ad.oper_status == IF_OPER_STATUS_UP {
                bt_connected = true;
            }
        }
        if ad.oper_status == IF_OPER_STATUS_UP {
            let mut u = ad.first_unicast_address;
            while !u.is_null() {
                let ua = unsafe { &*u };
                if !ua.address.lp_sockaddr.is_null() && ua.address.i_sockaddr_length >= 8 {
                    let raw = unsafe { std::slice::from_raw_parts(ua.address.lp_sockaddr, 8) };
                    let family = u16::from_le_bytes([raw[0], raw[1]]);
                    if family == AF_INET as u16 {
                        let ip_v4 = Ipv4Addr::new(raw[4], raw[5], raw[6], raw[7]);
                        let ip = ip_v4.to_string();
                        if ip_v4.is_private()
                            && !ip_v4.is_loopback()
                            && !ip.starts_with("169.254.")
                            && !endpoints.iter().any(|e| e.ip == ip)
                        {
                            let label = if lower.contains("bluetooth") {
                                "Bluetooth"
                            } else if ip.starts_with("192.168.137.")
                                || lower.contains("local area connection*")
                                || lower.contains("wi-fi direct")
                            {
                                "Hotspot"
                            } else if ad.if_type == IF_TYPE_IEEE80211
                                || lower.contains("wi-fi")
                                || lower.contains("wifi")
                                || lower.contains("wireless")
                            {
                                "Wi-Fi"
                            } else if lower.contains("usb")
                                || lower.contains("rndis")
                                || lower.contains("remote ndis")
                                || lower.contains("ncm")
                            {
                                "USB"
                            } else {
                                "LAN"
                            };
                            endpoints.push(Endpoint {
                                ip,
                                label: label.to_string(),
                            });
                        }
                    }
                }
                u = ua.next;
            }
        }
        ptr = ad.next;
    }
    (endpoints, bt_present, bt_connected)
}

pub fn detect_network_info() -> (Vec<Endpoint>, bool, bool) {
    #[cfg(windows)]
    let (mut endpoints, bt_present, bt_connected) = detect_windows_adapters();
    #[cfg(not(windows))]
    let (mut endpoints, bt_present, bt_connected) = (Vec::<Endpoint>::new(), false, false);

    // Prioritize lowest lag & highest stability: USB > Hotspot > Wi-Fi > LAN > Bluetooth
    endpoints.sort_by_key(|e| match e.label.as_str() {
        "USB" => 0,
        "Hotspot" => 1,
        "Wi-Fi" => 2,
        "LAN" => 3,
        "Bluetooth" => 4,
        _ => 5,
    });

    if endpoints.is_empty() {
        let fallback = UdpSocket::bind("0.0.0.0:0")
            .and_then(|s| {
                s.connect("8.8.8.8:80")?;
                s.local_addr()
            })
            .map(|a| a.ip().to_string())
            .unwrap_or_else(|_| "127.0.0.1".into());
        endpoints.push(Endpoint {
            ip: fallback,
            label: "LAN".into(),
        });
    }

    (endpoints, bt_present, bt_connected)
}

fn read_bounded_line(reader: &mut BufReader<TcpStream>, max_bytes: usize) -> Option<String> {
    let mut buf = Vec::new();
    let n = reader.take(max_bytes as u64).read_until(b'\n', &mut buf).ok()?;
    if n == 0 {
        return Some(String::new());
    }
    if n == max_bytes && !buf.ends_with(b"\n") {
        return None;
    }
    String::from_utf8(buf).ok()
}

pub fn start_discovery_server(http_port: u16, stop: Arc<AtomicBool>) -> Option<thread::JoinHandle<()>> {
    let sock = UdpSocket::bind(("0.0.0.0", DISCOVERY_PORT)).ok()?;
    let _ = sock.set_read_timeout(Some(Duration::from_millis(500)));
    let hostname = get_hostname();
    Some(thread::spawn(move || {
        let mut buf = [0u8; 256];
        while !stop.load(Ordering::Relaxed) {
            match sock.recv_from(&mut buf) {
                Ok((n, src)) => {
                    if buf[..n].trim_ascii() == DISCOVERY_MAGIC {
                        let reply = json!({
                            "app": "TabKeys",
                            "service": "tabkeys",
                            "name": hostname,
                            "port": http_port,
                            "version": APP_VERSION,
                        });
                        let _ = sock.send_to(reply.to_string().as_bytes(), src);
                    }
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock || e.kind() == std::io::ErrorKind::TimedOut => {}
                Err(_) => break,
            }
        }
    }))
}

pub fn bind_server(port: u16) -> std::io::Result<TcpListener> {
    TcpListener::bind(("0.0.0.0", port))
}

const MAX_ACTIVE_CONNS: usize = 64;
static UPLOAD_TMP_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);

struct ConnGuard(Arc<std::sync::atomic::AtomicUsize>);
impl Drop for ConnGuard {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::Relaxed);
    }
}

pub fn run_http_server(listener: TcpListener, ctx: Arc<AppContext>) {
    let active = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    for incoming in listener.incoming() {
        let Ok(stream) = incoming else { continue };
        if active.load(Ordering::Relaxed) >= MAX_ACTIVE_CONNS {
            drop(stream);
            continue;
        }
        active.fetch_add(1, Ordering::Relaxed);
        let guard = ConnGuard(Arc::clone(&active));
        let _ = stream.set_nodelay(true);
        let ctx_c = Arc::clone(&ctx);
        thread::spawn(move || {
            let _guard = guard;
            handle_client(stream, ctx_c);
        });
    }
}

struct HttpRequest {
    method: String,
    target: String,
    headers: HashMap<String, String>,
}

fn read_request_head(reader: &mut BufReader<TcpStream>) -> Option<HttpRequest> {
    let line = read_bounded_line(reader, 8192)?;
    if line.is_empty() {
        return None;
    }
    let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
    let mut parts = trimmed.split_whitespace();
    let method = parts.next()?.to_string();
    let target = parts.next()?.to_string();
    let mut headers = HashMap::new();
    let mut count = 0;
    loop {
        let line = read_bounded_line(reader, 8192)?;
        if line.is_empty() {
            break;
        }
        let h = line.trim_end_matches(&['\r', '\n'][..]);
        if h.is_empty() {
            break;
        }
        if count >= 64 {
            return None;
        }
        if let Some((k, v)) = h.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
        count += 1;
    }
    Some(HttpRequest {
        method,
        target,
        headers,
    })
}

fn extract_token(headers: &HashMap<String, String>) -> Option<String> {
    if let Some(tok) = headers.get("x-tabkeys-token") {
        let t = tok.trim();
        if !t.is_empty() {
            return Some(t.to_string());
        }
    }
    if let Some(cookie) = headers.get("cookie") {
        for pair in cookie.split(';') {
            if let Some((k, v)) = pair.trim().split_once('=') {
                if k.trim() == COOKIE_NAME {
                    let t = v.trim();
                    if !t.is_empty() {
                        return Some(t.to_string());
                    }
                }
            }
        }
    }
    None
}

fn check_origin(headers: &HashMap<String, String>) -> bool {
    let Some(origin) = headers.get("origin") else {
        return true;
    };
    let host = headers.get("host").map(|s| s.as_str()).unwrap_or("");
    let rest = if let Some(r) = origin.strip_prefix("http://") {
        r
    } else if let Some(r) = origin.strip_prefix("https://") {
        r
    } else {
        return false;
    };
    let origin_host = rest.split('/').next().unwrap_or("");
    origin_host == host
}

fn send_response(
    stream: &mut TcpStream,
    status: u16,
    reason: &str,
    content_type: &str,
    body: &[u8],
    extra: &[(&str, &str)],
    close: bool,
) -> std::io::Result<()> {
    let mut head = format!(
        "HTTP/1.1 {status} {reason}\r\n\
        Content-Type: {content_type}\r\n\
        Content-Length: {}\r\n\
        X-Content-Type-Options: nosniff\r\n\
        X-Frame-Options: DENY\r\n\
        Referrer-Policy: no-referrer\r\n\
        Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\r\n",
        body.len()
    );
    for (k, v) in extra {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    if close {
        head.push_str("Connection: close\r\n");
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())?;
    stream.write_all(body)?;
    stream.flush()
}

#[cfg(windows)]
fn foreground_title_lower() -> Option<String> {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW};
    let hwnd = unsafe { GetForegroundWindow() };
    if hwnd.is_null() {
        return None;
    }
    let mut buf = [0u16; 256];
    let len = unsafe { GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return None;
    }
    Some(String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase())
}

#[cfg(windows)]
fn list_open_windows() -> Vec<(isize, String, bool)> {
    use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowTextW,
        IsWindowVisible, GWL_EXSTYLE, GW_OWNER, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
    };

    struct Ctx {
        fg: isize,
        out: Vec<(isize, String, bool)>,
    }

    unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam as *mut Ctx);
        if ctx.out.len() >= 24 {
            return 0;
        }
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_TOOLWINDOW) != 0 && (ex & WS_EX_APPWINDOW) == 0 {
            return 1;
        }
        if GetWindow(hwnd, GW_OWNER) != std::ptr::null_mut() && (ex & WS_EX_APPWINDOW) == 0 {
            return 1;
        }
        let mut cloaked: u32 = 0;
        let hr = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED as u32,
            &mut cloaked as *mut u32 as *mut _,
            std::mem::size_of::<u32>() as u32,
        );
        if hr == 0 && cloaked != 0 {
            return 1;
        }
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        if len <= 0 {
            return 1;
        }
        let mut title = String::from_utf16_lossy(&buf[..len as usize]).trim().to_string();
        if title.is_empty()
            || title == "Program Manager"
            || title == "Microsoft Text Input Application"
            || title == "Windows Input Experience"
        {
            return 1;
        }
        if title.chars().count() > 80 {
            title = title.chars().take(77).collect::<String>() + "...";
        }
        let raw = hwnd as isize;
        ctx.out.push((raw, title, raw == ctx.fg));
        1
    }

    let mut ctx = Ctx {
        fg: unsafe { GetForegroundWindow() as isize },
        out: Vec::new(),
    };
    unsafe {
        EnumWindows(Some(enum_cb), &mut ctx as *mut Ctx as LPARAM);
    }
    ctx.out
}

#[cfg(not(windows))]
fn list_open_windows() -> Vec<(isize, String, bool)> {
    Vec::new()
}

#[cfg(windows)]
fn focus_window_by_hwnd(target: isize) -> bool {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        keybd_event, KEYEVENTF_KEYUP, VK_MENU,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, IsIconic,
        SetForegroundWindow, ShowWindow, SW_RESTORE, SW_SHOW,
    };
    // Only allow focusing windows currently in the enumerated top-level list.
    if !list_open_windows().iter().any(|(h, _, _)| *h == target) {
        return false;
    }
    let hwnd = target as HWND;
    unsafe {
        if IsIconic(hwnd) != 0 {
            ShowWindow(hwnd, SW_RESTORE);
        } else {
            ShowWindow(hwnd, SW_SHOW);
        }
        // Tray host usually lacks foreground lock; attach thread input so Win10/11 allows switching.
        let cur_tid = GetCurrentThreadId();
        let fg_hwnd = GetForegroundWindow();
        let fg_tid = if !fg_hwnd.is_null() {
            GetWindowThreadProcessId(fg_hwnd, std::ptr::null_mut())
        } else {
            0
        };
        let tgt_tid = GetWindowThreadProcessId(hwnd, std::ptr::null_mut());
        let att_fg = fg_tid != 0 && fg_tid != cur_tid && AttachThreadInput(cur_tid, fg_tid, 1) != 0;
        let att_tgt = tgt_tid != 0 && tgt_tid != cur_tid && tgt_tid != fg_tid
            && AttachThreadInput(cur_tid, tgt_tid, 1) != 0;

        BringWindowToTop(hwnd);
        SetForegroundWindow(hwnd);

        if GetForegroundWindow() != hwnd {
            keybd_event(VK_MENU as u8, 0, 0, 0);
            keybd_event(VK_MENU as u8, 0, KEYEVENTF_KEYUP, 0);
            BringWindowToTop(hwnd);
            SetForegroundWindow(hwnd);
        }

        if att_tgt {
            AttachThreadInput(cur_tid, tgt_tid, 0);
        }
        if att_fg {
            AttachThreadInput(cur_tid, fg_tid, 0);
        }
        GetForegroundWindow() == hwnd
    }
}

#[cfg(not(windows))]
fn focus_window_by_hwnd(_target: isize) -> bool {
    false
}

fn crc32(data: &[u8]) -> u32 {
    let mut c: u32 = 0xFFFF_FFFF;
    for &b in data {
        c ^= b as u32;
        for _ in 0..8 {
            c = if (c & 1) != 0 { 0xEDB8_8320 ^ (c >> 1) } else { c >> 1 };
        }
    }
    !c
}

fn adler32(data: &[u8]) -> u32 {
    let (mut s1, mut s2): (u32, u32) = (1, 0);
    for &b in data {
        s1 = (s1 + b as u32) % 65521;
        s2 = (s2 + s1) % 65521;
    }
    (s2 << 16) | s1
}

fn png_chunk(out: &mut Vec<u8>, tag: &[u8; 4], body: &[u8]) {
    out.extend_from_slice(&(body.len() as u32).to_be_bytes());
    let start = out.len();
    out.extend_from_slice(tag);
    out.extend_from_slice(body);
    let crc = crc32(&out[start..]);
    out.extend_from_slice(&crc.to_be_bytes());
}

fn encode_rgba_png(size: u32, rgba: &[u8]) -> Vec<u8> {
    let stride = (size * 4) as usize;
    let mut raw = Vec::with_capacity((stride + 1) * size as usize);
    for row in 0..size as usize {
        raw.push(0); // filter type 0 (None)
        let s = row * stride;
        raw.extend_from_slice(&rgba[s..s + stride]);
    }
    let mut zlib = Vec::with_capacity(raw.len() + 16);
    zlib.extend_from_slice(&[0x78, 0x01]);
    // Single stored DEFLATE block (4128 bytes < 65535 limit for 32x32).
    let len = raw.len() as u16;
    zlib.push(0x01);
    zlib.extend_from_slice(&len.to_le_bytes());
    zlib.extend_from_slice(&(!len).to_le_bytes());
    zlib.extend_from_slice(&raw);
    zlib.extend_from_slice(&adler32(&raw).to_be_bytes());

    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&size.to_be_bytes());
    ihdr.extend_from_slice(&size.to_be_bytes());
    ihdr.extend_from_slice(&[8, 6, 0, 0, 0]); // 8-bit RGBA

    let mut png = Vec::with_capacity(zlib.len() + 64);
    png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);
    png_chunk(&mut png, b"IHDR", &ihdr);
    png_chunk(&mut png, b"IDAT", &zlib);
    png_chunk(&mut png, b"IEND", &[]);
    png
}

#[cfg(windows)]
fn window_icon_png(target: isize) -> Option<Vec<u8>> {
    use windows_sys::Win32::Foundation::{CloseHandle, HWND};
    use windows_sys::Win32::Graphics::Gdi::{
        CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::Shell::ExtractIconExW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, DrawIconEx, GetClassLongPtrW, GetWindowThreadProcessId,
        SendMessageTimeoutW, DI_NORMAL, GCLP_HICON, GCLP_HICONSM, HICON, ICON_BIG, ICON_SMALL,
        ICON_SMALL2, SMTO_ABORTIFHUNG, WM_GETICON,
    };

    const SIZE: i32 = 64;
    let hwnd = target as HWND;
    let mut owned_icon: HICON = std::ptr::null_mut();
    let mut hicon: HICON = std::ptr::null_mut();

    // Prefer a native SIZE×SIZE icon from the process executable (crisp on high-DPI screens),
    // falling back to ExtractIconExW, WM_GETICON, and window class icons.
    extern "system" {
        fn PrivateExtractIconsW(
            sz_file_name: *const u16,
            n_icon_index: i32,
            cx_icon: i32,
            cy_icon: i32,
            phicon: *mut HICON,
            piconid: *mut u32,
            n_icons: u32,
            flags: u32,
        ) -> u32;
    }

    unsafe {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0 {
            let proc_h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if !proc_h.is_null() {
                let mut buf = [0u16; 512];
                let mut len = (buf.len() - 1) as u32;
                let ok = QueryFullProcessImageNameW(proc_h, 0, buf.as_mut_ptr(), &mut len);
                CloseHandle(proc_h);
                if ok != 0 && len > 0 {
                    buf[len as usize] = 0;
                    let mut hi_res: HICON = std::ptr::null_mut();
                    let mut icon_id: u32 = 0;
                    let got = PrivateExtractIconsW(
                        buf.as_ptr(),
                        0,
                        SIZE,
                        SIZE,
                        &mut hi_res,
                        &mut icon_id,
                        1,
                        0,
                    );
                    if got > 0 && got != u32::MAX && !hi_res.is_null() {
                        hicon = hi_res;
                        owned_icon = hi_res;
                    } else {
                        let mut large: HICON = std::ptr::null_mut();
                        let mut small: HICON = std::ptr::null_mut();
                        let count = ExtractIconExW(buf.as_ptr(), 0, &mut large, &mut small, 1);
                        if count > 0 {
                            if !large.is_null() {
                                if !small.is_null() { DestroyIcon(small); }
                                hicon = large;
                                owned_icon = large;
                            } else if !small.is_null() {
                                hicon = small;
                                owned_icon = small;
                            }
                        }
                    }
                }
            }
        }
    }

    if hicon.is_null() {
        hicon = unsafe {
            let mut out: usize = 0;
            let try_msg = |kind: usize, out: &mut usize| -> HICON {
                *out = 0;
                let ok = SendMessageTimeoutW(hwnd, WM_GETICON, kind, 0, SMTO_ABORTIFHUNG, 150, out);
                if ok != 0 && *out != 0 { *out as HICON } else { std::ptr::null_mut() }
            };
            let mut h = try_msg(ICON_BIG as usize, &mut out);
            if h.is_null() { h = try_msg(ICON_SMALL2 as usize, &mut out); }
            if h.is_null() { h = try_msg(ICON_SMALL as usize, &mut out); }
            if h.is_null() { h = GetClassLongPtrW(hwnd, GCLP_HICON) as HICON; }
            if h.is_null() { h = GetClassLongPtrW(hwnd, GCLP_HICONSM) as HICON; }
            h
        };
    }

    if hicon.is_null() {
        return None;
    }

    let png = unsafe {
        let screen_dc = GetDC(std::ptr::null_mut());
        let mem_dc = if !screen_dc.is_null() {
            CreateCompatibleDC(screen_dc)
        } else {
            std::ptr::null_mut()
        };
        let mut out = None;
        if !mem_dc.is_null() {
            let mut bmi: BITMAPINFO = std::mem::zeroed();
            bmi.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
            bmi.bmiHeader.biWidth = SIZE;
            bmi.bmiHeader.biHeight = -SIZE; // top-down for PNG scanline order
            bmi.bmiHeader.biPlanes = 1;
            bmi.bmiHeader.biBitCount = 32;
            bmi.bmiHeader.biCompression = BI_RGB;
            let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
            let dib = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits, std::ptr::null_mut(), 0);
            if !dib.is_null() && !bits.is_null() {
                let old = SelectObject(mem_dc, dib as _);
                let px_bytes = (SIZE * SIZE * 4) as usize;

                // Pass 1: draw onto pure black (0x00).
                std::ptr::write_bytes(bits as *mut u8, 0x00, px_bytes);
                let ok_b = DrawIconEx(mem_dc, 0, 0, hicon, SIZE, SIZE, 0, std::ptr::null_mut(), DI_NORMAL) != 0;
                let on_black = if ok_b {
                    std::slice::from_raw_parts(bits as *const u8, px_bytes).to_vec()
                } else {
                    Vec::new()
                };

                // Pass 2: draw onto pure white (0xFF) to recover true alpha without black boxes.
                std::ptr::write_bytes(bits as *mut u8, 0xFF, px_bytes);
                let ok_w = DrawIconEx(mem_dc, 0, 0, hicon, SIZE, SIZE, 0, std::ptr::null_mut(), DI_NORMAL) != 0;
                let on_white = if ok_w {
                    std::slice::from_raw_parts(bits as *const u8, px_bytes).to_vec()
                } else {
                    Vec::new()
                };

                if on_black.len() == px_bytes && on_white.len() == px_bytes {
                    let mut rgba = vec![0u8; px_bytes];
                    let mut any_visible = false;
                    for i in (0..px_bytes).step_by(4) {
                        let (bb, bg, br) = (on_black[i] as i32, on_black[i + 1] as i32, on_black[i + 2] as i32);
                        let (wb, wg, wr) = (on_white[i] as i32, on_white[i + 1] as i32, on_white[i + 2] as i32);
                        let diff = ((wr - br) + (wg - bg) + (wb - bb)) / 3;
                        let a = (255 - diff).clamp(0, 255);
                        if a > 0 {
                            any_visible = true;
                            let r = ((br * 255) / a).clamp(0, 255) as u8;
                            let g = ((bg * 255) / a).clamp(0, 255) as u8;
                            let b = ((bb * 255) / a).clamp(0, 255) as u8;
                            rgba[i] = r;
                            rgba[i + 1] = g;
                            rgba[i + 2] = b;
                            rgba[i + 3] = a as u8;
                        }
                    }
                    if any_visible {
                        out = Some(encode_rgba_png(SIZE as u32, &rgba));
                    }
                }
                SelectObject(mem_dc, old);
                DeleteObject(dib as _);
            }
            DeleteDC(mem_dc);
        }
        if !screen_dc.is_null() { ReleaseDC(std::ptr::null_mut(), screen_dc); }
        if !owned_icon.is_null() { DestroyIcon(owned_icon); }
        out
    };
    png
}

#[cfg(not(windows))]
fn window_icon_png(_target: isize) -> Option<Vec<u8>> {
    None
}

#[cfg(windows)]
fn active_vibe_bucket() -> &'static str {
    let Some(t) = foreground_title_lower() else {
        return "";
    };
    if t.contains("antigravity") {
        "antigravity"
    } else if t.contains("cursor") {
        "cursor"
    } else if t.contains("windsurf") {
        "windsurf"
    } else if t.contains("claude") {
        "claude"
    } else if t.contains("visual studio code") || t.contains("vscode") {
        "vscode"
    } else {
        ""
    }
}

#[cfg(not(windows))]
fn active_vibe_bucket() -> &'static str {
    ""
}

#[cfg(windows)]
fn active_app_bucket() -> &'static str {
    let Some(t) = foreground_title_lower() else {
        return "general";
    };
    if ["visual studio", "cursor", "windsurf", "antigravity", "intellij", "pycharm", "webstorm", "neovim", "sublime text"]
        .iter()
        .any(|k| t.contains(k))
    {
        "code"
    } else if ["powershell", "windows terminal", "command prompt", "cmd.exe", "bash", "wsl"]
        .iter()
        .any(|k| t.contains(k))
    {
        "terminal"
    } else if ["spotify", "vlc", "media player", "music", "netflix", "youtube"]
        .iter()
        .any(|k| t.contains(k))
    {
        "media"
    } else if ["chrome", "edge", "firefox", "brave", "opera"]
        .iter()
        .any(|k| t.contains(k))
    {
        "browser"
    } else if ["file explorer", "windows explorer"].iter().any(|k| t.contains(k)) {
        "files"
    } else if ["word", "excel", "powerpoint", "google docs", "notion", "obsidian", "acrobat"]
        .iter()
        .any(|k| t.contains(k))
    {
        "office"
    } else {
        "general"
    }
}

#[cfg(not(windows))]
fn active_app_bucket() -> &'static str {
    "general"
}

fn send_json(
    stream: &mut TcpStream,
    status: u16,
    val: serde_json::Value,
    extra: &[(&str, &str)],
    close: bool,
) -> std::io::Result<()> {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        413 => "Payload Too Large",
        415 => "Unsupported Media Type",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
        _ => "Status",
    };
    let mut hdrs = vec![("Cache-Control", "no-store")];
    hdrs.extend_from_slice(extra);
    let bytes = val.to_string().into_bytes();
    send_response(stream, status, reason, "application/json; charset=utf-8", &bytes, &hdrs, close)
}

fn content_length(headers: &HashMap<String, String>) -> Option<u64> {
    headers.get("content-length").and_then(|s| s.parse::<u64>().ok())
}

fn read_exact_body(reader: &mut BufReader<TcpStream>, len: usize) -> Option<Vec<u8>> {
    let mut buf = vec![0u8; len];
    reader.read_exact(&mut buf).ok()?;
    Some(buf)
}

fn drain_small_body(reader: &mut BufReader<TcpStream>, headers: &HashMap<String, String>) -> bool {
    match content_length(headers) {
        None | Some(0) => true,
        Some(n) if n <= MAX_BODY_BYTES as u64 => read_exact_body(reader, n as usize).is_some(),
        _ => false,
    }
}

fn handle_client(stream: TcpStream, ctx: Arc<AppContext>) {
    let peer_ip = stream
        .peer_addr()
        .map(|a| a.ip())
        .unwrap_or(IpAddr::V4(Ipv4Addr::LOCALHOST));
    let ip_str = peer_ip.to_string();
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let Ok(write_clone) = stream.try_clone() else {
        return;
    };
    let mut reader = BufReader::new(stream);
    let mut writer = write_clone;

    loop {
        let Some(req) = read_request_head(&mut reader) else {
            break;
        };
        let path = req.target.split('?').next().unwrap_or("/");
        let wants_close = req
            .headers
            .get("connection")
            .map(|c| c.eq_ignore_ascii_case("close"))
            .unwrap_or(false);

        if req.method == "GET" {
            if path == "/ws"
                && req
                    .headers
                    .get("upgrade")
                    .map(|u| u.eq_ignore_ascii_case("websocket"))
                    .unwrap_or(false)
            {
                handle_websocket(reader.into_inner(), &req.headers, ctx);
                return;
            }
            let _ = match path {
                "/api/health" => {
                    let local_ip = reader.get_ref().local_addr().ok().map(|a| a.ip());
                    let mode: Option<String> = match local_ip {
                        Some(ip) if ip.is_loopback() => Some("Local".to_string()),
                        Some(ip) => {
                            let s = ip.to_string();
                            detect_network_info()
                                .0
                                .into_iter()
                                .find(|e| e.ip == s)
                                .map(|e| e.label)
                        }
                        None => None,
                    };
                    send_json(
                        &mut writer,
                        200,
                        json!({"ok": true, "service": "tabkeys", "name": get_hostname(), "version": APP_VERSION, "mode": mode}),
                        &[],
                        wants_close,
                    )
                }
                "/api/windows" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], wants_close)
                    } else {
                        let list: Vec<_> = list_open_windows()
                            .into_iter()
                            .map(|(hwnd, title, active)| {
                                json!({"hwnd": hwnd, "title": title, "active": active})
                            })
                            .collect();
                        send_json(&mut writer, 200, json!({"ok": true, "windows": list}), &[], wants_close)
                    }
                }
                "/api/window-icon" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], wants_close)
                    } else {
                        let hwnd = req
                            .target
                            .split_once('?')
                            .and_then(|(_, q)| q.split('&').find_map(|p| p.strip_prefix("hwnd=")))
                            .and_then(|s| s.parse::<isize>().ok());
                        let valid = hwnd.filter(|h| list_open_windows().iter().any(|(w, _, _)| w == h));
                        match valid.and_then(window_icon_png) {
                            Some(png) => send_response(
                                &mut writer,
                                200,
                                "OK",
                                "image/png",
                                &png,
                                &[("Cache-Control", "private, max-age=120")],
                                wants_close,
                            ),
                            None => send_json(&mut writer, 404, json!({"ok": false, "error": "No icon"}), &[], wants_close),
                        }
                    }
                }
                "/api/session" => {
                    let tok = extract_token(&req.headers);
                    let paired = ctx.auth.is_valid_token(tok.as_deref(), false);
                    let body = if paired {
                        json!({
                            "ok": true,
                            "paired": true,
                            "app": active_app_bucket(),
                            "vibe": active_vibe_bucket(),
                        })
                    } else {
                        json!({"ok": true, "paired": false})
                    };
                    send_json(&mut writer, 200, body, &[], wants_close)
                }
                _ => {
                    let asset_key = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
                    if let Some(asset) = StaticAssets::get(asset_key) {
                        let mut extra = vec![("Cache-Control", "no-cache")];
                        if path == "/sw.js" {
                            extra.push(("Service-Worker-Allowed", "/"));
                        }
                        send_response(
                            &mut writer,
                            200,
                            "OK",
                            content_type_for(asset_key),
                            asset.data.as_ref(),
                            &extra,
                            wants_close,
                        )
                    } else {
                        send_json(&mut writer, 404, json!({"ok": false, "error": "Not found"}), &[], wants_close)
                    }
                }
            };
            if wants_close {
                break;
            }
            continue;
        }

        if req.method == "POST" {
            if !check_origin(&req.headers) {
                let _ = send_json(&mut writer, 403, json!({"ok": false, "error": "Origin mismatch"}), &[], true);
                break;
            }
            #[allow(unused_assignments)]
            let mut body_consumed = false;
            let has_pending_body = content_length(&req.headers).unwrap_or(0) > 0;
            let close_after = |consumed: bool| wants_close || (has_pending_body && !consumed);

            match path {
                "/api/pair" => {
                    let (limited, retry) = ctx.auth.is_rate_limited(&ip_str);
                    if limited {
                        let r = retry.to_string();
                        let _ = send_json(
                            &mut writer,
                            429,
                            json!({"ok": false, "error": format!("Too many attempts. Retry in {retry}s.")}),
                            &[("Retry-After", &r)],
                            true,
                        );
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n <= MAX_BODY_BYTES as u64) else {
                        let _ = send_json(&mut writer, 413, json!({"ok": false, "error": "Payload too large"}), &[], true);
                        break;
                    };
                    let Some(raw) = read_exact_body(&mut reader, len as usize) else { break };
                    body_consumed = true;
                    #[derive(Deserialize)]
                    struct PairReq {
                        pin: Option<String>,
                        device: Option<String>,
                    }
                    let Ok(parsed) = serde_json::from_slice::<PairReq>(&raw) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid JSON"}), &[], wants_close);
                        if wants_close { break; } else { continue; }
                    };
                    let pin = parsed.pin.unwrap_or_default();
                    if pin.len() != 6 || !pin.bytes().all(|b| b.is_ascii_digit()) {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "PIN must be 6 digits"}), &[], wants_close);
                        if wants_close { break; } else { continue; }
                    }
                    let device = parsed.device.unwrap_or_default();
                    let (tok_opt, retry) = ctx.auth.try_pair(&ip_str, &pin, &device);
                    if retry > 0 {
                        let r = retry.to_string();
                        let _ = send_json(&mut writer, 429, json!({"ok": false, "error": format!("Too many attempts. Retry in {retry}s.")}), &[("Retry-After", &r)], wants_close);
                    } else if let Some(tok) = tok_opt {
                        let cookie = format!("{COOKIE_NAME}={tok}; HttpOnly; SameSite=Strict; Path=/");
                        let _ = send_json(&mut writer, 200, json!({"ok": true, "token": tok}), &[("Set-Cookie", &cookie)], wants_close);
                    } else {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Incorrect PIN"}), &[], wants_close);
                    }
                }
                "/api/focus" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        drain_small_body(&mut reader, &req.headers);
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n > 0 && n <= 1024) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid body"}), &[], true);
                        break;
                    };
                    let Some(raw) = read_exact_body(&mut reader, len as usize) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid body"}), &[], true);
                        break;
                    };
                    body_consumed = true;
                    let Ok(val) = serde_json::from_slice::<serde_json::Value>(&raw) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid JSON"}), &[], close_after(body_consumed));
                        break;
                    };
                    let Some(hwnd) = val.get("hwnd").and_then(|v| v.as_i64()) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Missing hwnd"}), &[], close_after(body_consumed));
                        break;
                    };
                    if focus_window_by_hwnd(hwnd as isize) {
                        let _ = send_json(&mut writer, 200, json!({"ok": true}), &[], close_after(body_consumed));
                    } else {
                        let _ = send_json(&mut writer, 404, json!({"ok": false, "error": "Window not found"}), &[], close_after(body_consumed));
                    }
                }
                "/api/update-check" => {
                    body_consumed = drain_small_body(&mut reader, &req.headers);
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], close_after(body_consumed));
                    } else {
                        ctx.update_requested.store(true, Ordering::Relaxed);
                        let _ = send_json(&mut writer, 200, json!({"ok": true}), &[], close_after(body_consumed));
                    }
                }
                "/api/unpair" => {
                    body_consumed = drain_small_body(&mut reader, &req.headers);
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), false) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Not paired"}), &[], close_after(body_consumed));
                    } else {
                        ctx.controller.release_all();
                        ctx.auth.revoke(tok.as_deref());
                        let clear = format!("{COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
                        let _ = send_json(&mut writer, 200, json!({"ok": true}), &[("Set-Cookie", &clear)], close_after(body_consumed));
                    }
                }
                "/api/input" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n <= MAX_BODY_BYTES as u64) else {
                        let _ = send_json(&mut writer, 413, json!({"ok": false, "error": "Payload too large"}), &[], true);
                        break;
                    };
                    let Some(raw) = read_exact_body(&mut reader, len as usize) else { break };
                    body_consumed = true;
                    let Ok(action) = serde_json::from_slice::<InputAction>(&raw) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid input action"}), &[], wants_close);
                        if wants_close { break; } else { continue; }
                    };
                    if let Err(e) = validate_action(&action).and_then(|_| ctx.controller.dispatch(&action)) {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": e}), &[], wants_close);
                    } else {
                        let _ = send_json(&mut writer, 200, json!({"ok": true}), &[], wants_close);
                    }
                }
                "/api/clipboard" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n <= MAX_CLIPBOARD_BODY_BYTES as u64) else {
                        let _ = send_json(&mut writer, 413, json!({"ok": false, "error": "Payload too large"}), &[], true);
                        break;
                    };
                    let Some(raw) = read_exact_body(&mut reader, len as usize) else { break };
                    body_consumed = true;
                    #[derive(Deserialize)]
                    struct ClipReq {
                        text: Option<String>,
                        #[serde(default)]
                        paste: bool,
                    }
                    let Ok(parsed) = serde_json::from_slice::<ClipReq>(&raw) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid JSON"}), &[], wants_close);
                        if wants_close { break; } else { continue; }
                    };
                    let text = parsed.text.unwrap_or_default();
                    let char_len = text.chars().count();
                    if char_len == 0 || char_len > MAX_CLIPBOARD_CHARS {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": format!("Text length must be 1..{MAX_CLIPBOARD_CHARS}")}), &[], wants_close);
                    } else if let Err(e) = ctx.controller.set_clipboard_text(&text).and_then(|_| {
                        if parsed.paste { ctx.controller.paste_after_clipboard() } else { Ok(()) }
                    }) {
                        let _ = send_json(&mut writer, 500, json!({"ok": false, "error": e}), &[], wants_close);
                    } else {
                        let _ = send_json(&mut writer, 200, json!({"ok": true, "length": char_len, "pasted": parsed.paste}), &[], wants_close);
                    }
                }
                "/api/clipboard/files" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n <= 16 * 1024) else {
                        let _ = send_json(&mut writer, 413, json!({"ok": false, "error": "Payload too large"}), &[], true);
                        break;
                    };
                    let Some(raw) = read_exact_body(&mut reader, len as usize) else { break };
                    body_consumed = true;
                    #[derive(Deserialize)]
                    struct ClipFilesReq {
                        files: Option<Vec<String>>,
                        #[serde(default)]
                        paste: bool,
                    }
                    let Ok(parsed) = serde_json::from_slice::<ClipFilesReq>(&raw) else {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Invalid JSON"}), &[], wants_close);
                        if wants_close { break; } else { continue; }
                    };
                    let files = parsed.files.unwrap_or_default();
                    if files.is_empty() || files.len() > 50 {
                        let _ = send_json(&mut writer, 400, json!({"ok": false, "error": "Field 'files' must be 1..50 filenames"}), &[], wants_close);
                    } else if let Ok(base) = fs::canonicalize(&ctx.received_dir) {
                        let mut resolved = Vec::with_capacity(files.len());
                        let mut missing = None;
                        for f in &files {
                            let safe = sanitize_filename(f);
                            let cand = base.join(&safe);
                            if let Ok(canon) = fs::canonicalize(&cand) {
                                if canon.parent() == Some(base.as_path()) && canon.is_file() {
                                    resolved.push(canon.to_string_lossy().trim_start_matches(r"\\?\").to_string());
                                    continue;
                                }
                            }
                            missing = Some(safe);
                            break;
                        }
                        if let Some(m) = missing {
                            let _ = send_json(&mut writer, 404, json!({"ok": false, "error": format!("File not found: {m}")}), &[], wants_close);
                        } else if let Err(e) = ctx.controller.set_clipboard_files(&resolved).and_then(|_| {
                            if parsed.paste { ctx.controller.paste_after_clipboard() } else { Ok(()) }
                        }) {
                            let _ = send_json(&mut writer, 500, json!({"ok": false, "error": e}), &[], wants_close);
                        } else {
                            let _ = send_json(&mut writer, 200, json!({"ok": true, "count": resolved.len(), "pasted": parsed.paste}), &[], wants_close);
                        }
                    } else {
                        let _ = send_json(&mut writer, 404, json!({"ok": false, "error": "Received folder empty"}), &[], wants_close);
                    }
                }
                "/api/upload" => {
                    let tok = extract_token(&req.headers);
                    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                        let _ = send_json(&mut writer, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
                        break;
                    }
                    let Some(len) = content_length(&req.headers).filter(|&n| n > 0 && n <= MAX_UPLOAD_BYTES) else {
                        let _ = send_json(&mut writer, 413, json!({"ok": false, "error": "File must be 1 byte..200 MB"}), &[], true);
                        break;
                    };
                    let raw_name = req.headers.get("x-filename").map(|s| s.as_str()).unwrap_or("upload.bin");
                    let safe_name = sanitize_filename(raw_name);
                    if let Err(e) = fs::create_dir_all(&ctx.received_dir) {
                        let _ = send_json(&mut writer, 500, json!({"ok": false, "error": e.to_string()}), &[], true);
                        break;
                    }
                    let dest = unique_dest_path(&ctx.received_dir, &safe_name);
                    let seq = UPLOAD_TMP_SEQ.fetch_add(1, Ordering::Relaxed);
                    let tmp = dest.with_file_name(format!(
                        "{}.part.{seq}",
                        dest.file_name().and_then(|s| s.to_str()).unwrap_or("upload.bin")
                    ));
                    let res = (|| -> std::io::Result<()> {
                        let mut f = File::create(&tmp)?;
                        let mut remaining = len;
                        let mut buf = vec![0u8; UPLOAD_CHUNK_BYTES];
                        while remaining > 0 {
                            let want = (remaining as usize).min(UPLOAD_CHUNK_BYTES);
                            let n = reader.read(&mut buf[..want])?;
                            if n == 0 {
                                return Err(std::io::Error::new(std::io::ErrorKind::UnexpectedEof, "Upload interrupted"));
                            }
                            f.write_all(&buf[..n])?;
                            remaining -= n as u64;
                        }
                        f.flush()?;
                        drop(f);
                        fs::rename(&tmp, &dest)?;
                        Ok(())
                    })();
                    match res {
                        Ok(()) => {
                            body_consumed = true;
                            let fname = dest.file_name().and_then(|s| s.to_str()).unwrap_or("upload.bin");
                            let _ = send_json(&mut writer, 200, json!({"ok": true, "filename": fname, "size": len, "folder": ctx.received_dir.to_string_lossy()}), &[], wants_close);
                        }
                        Err(e) => {
                            let _ = fs::remove_file(&tmp);
                            let _ = send_json(&mut writer, 500, json!({"ok": false, "error": e.to_string()}), &[], true);
                            break;
                        }
                    }
                }
                _ => {
                    let _ = send_json(&mut writer, 404, json!({"ok": false, "error": "Not found"}), &[], true);
                    break;
                }
            }

            if close_after(body_consumed) {
                break;
            }
            continue;
        }

        let _ = send_json(&mut writer, 404, json!({"ok": false, "error": "Method not allowed"}), &[], true);
        break;
    }
}

fn handle_websocket(mut stream: TcpStream, headers: &HashMap<String, String>, ctx: Arc<AppContext>) {
    if !check_origin(headers) {
        let _ = send_json(&mut stream, 403, json!({"ok": false, "error": "Origin mismatch"}), &[], true);
        return;
    }
    let tok = extract_token(headers);
    if !ctx.auth.is_valid_token(tok.as_deref(), true) {
        let _ = send_json(&mut stream, 401, json!({"ok": false, "error": "Pairing required"}), &[], true);
        return;
    }
    let Some(ws_key) = headers.get("sec-websocket-key") else {
        let _ = send_json(&mut stream, 400, json!({"ok": false, "error": "Missing Sec-WebSocket-Key"}), &[], true);
        return;
    };
    let accept = tungstenite::handshake::derive_accept_key(ws_key.as_bytes());
    let resp = format!(
        "HTTP/1.1 101 Switching Protocols\r\n\
        Upgrade: websocket\r\n\
        Connection: Upgrade\r\n\
        Sec-WebSocket-Accept: {accept}\r\n\r\n"
    );
    if stream.write_all(resp.as_bytes()).is_err() || stream.flush().is_err() {
        return;
    }
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let mut ws_cfg = tungstenite::protocol::WebSocketConfig::default();
    ws_cfg.max_frame_size = Some(16 * 1024);
    ws_cfg.max_message_size = Some(16 * 1024);
    struct ReleaseOnDrop<'a>(&'a InputController);
    impl Drop for ReleaseOnDrop<'_> {
        fn drop(&mut self) {
            self.0.release_all();
        }
    }
    let _release_guard = ReleaseOnDrop(&ctx.controller);

    let mut ws = WebSocket::from_raw_socket(stream, Role::Server, Some(ws_cfg));
    let _ = ws.send(Message::Text(json!({"ok": true, "type": "ready", "version": APP_VERSION}).to_string()));

    while ctx.auth.is_valid_token(tok.as_deref(), false) {
        match ws.read() {
            Ok(Message::Text(txt)) => {
                if !ctx.auth.is_valid_token(tok.as_deref(), true) {
                    let _ = ws.send(Message::Text(json!({"ok": false, "type": "unpaired"}).to_string()));
                    break;
                }
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&txt) {
                    if val.get("type").and_then(|t| t.as_str()) == Some("ping") {
                        let _ = ws.send(Message::Text(
                            json!({
                                "ok": true,
                                "type": "pong",
                                "app": active_app_bucket(),
                                "vibe": active_vibe_bucket(),
                            })
                            .to_string(),
                        ));
                        continue;
                    }
                    match serde_json::from_value::<InputAction>(val) {
                        Ok(action) => {
                            if let Err(e) = validate_action(&action).and_then(|_| ctx.controller.dispatch(&action)) {
                                let _ = ws.send(Message::Text(json!({"ok": false, "error": e}).to_string()));
                            }
                        }
                        Err(_) => {
                            let _ = ws.send(Message::Text(json!({"ok": false, "error": "Unknown input action"}).to_string()));
                        }
                    }
                }
            }
            Ok(Message::Ping(p)) => {
                let _ = ws.send(Message::Pong(p));
            }
            Ok(Message::Pong(_)) => {
                let _ = ctx.auth.is_valid_token(tok.as_deref(), true);
            }
            Ok(Message::Close(_)) => break,
            Ok(_) => {}
            Err(tungstenite::Error::Io(e)) if e.kind() == std::io::ErrorKind::TimedOut || e.kind() == std::io::ErrorKind::WouldBlock => {
                if !ctx.auth.is_valid_token(tok.as_deref(), false) {
                    let _ = ws.send(Message::Text(json!({"ok": false, "type": "unpaired"}).to_string()));
                    break;
                }
                let _ = ws.send(Message::Ping(b"tk".to_vec()));
            }
            Err(_) => break,
        }
    }
    let _ = ws.close(None);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filename_sanitization() {
        assert_eq!(sanitize_filename("../../CON.png"), "_CON.png");
        assert_eq!(sanitize_filename("photo%201.jpg"), "photo 1.jpg");
        assert_eq!(sanitize_filename("a\\b\\c:d?.txt"), "c_d_.txt");
    }

    #[test]
    fn embedded_static_assets_present() {
        assert!(StaticAssets::get("index.html").is_some());
        assert!(StaticAssets::get("app.js").is_some());
        assert!(StaticAssets::get("fonts/cascadia-mono-700.woff2").is_some());
    }
}
