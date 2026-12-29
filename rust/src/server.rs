use crate::auth::AuthState;
use crate::input_win::{validate_action, InputAction, InputController};
use crate::version::{APP_VERSION, COOKIE_NAME, DISCOVERY_MAGIC, DISCOVERY_PORT};
use rust_embed::Embed;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, TcpListener, TcpStream, UdpSocket};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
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
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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
    pub bt_info: Option<(String, u16)>,
}

impl AppContext {
    pub fn new(pin: String, port: u16, received_dir: PathBuf) -> Self {
        Self {
            auth: AuthState::new(pin),
            controller: InputController::new(),
            port,
            received_dir,
            bt_info: None,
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

pub fn detect_network_info() -> (Vec<Endpoint>, bool, bool) {
    let mut endpoints = Vec::new();
    let mut bt_present = false;
    let mut bt_connected = false;

    let ps = r#"
$eps = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object IPAddress, InterfaceAlias | ConvertTo-Json -Compress
$bt = Get-NetAdapter -ErrorAction SilentlyContinue |
  Where-Object { $_.InterfaceDescription -match 'Bluetooth' -or $_.Name -match 'Bluetooth' } |
  Select-Object Status | ConvertTo-Json -Compress
Write-Output "$eps`n$bt"
"#;
    #[cfg(windows)]
    let out = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", ps])
        .stdin(std::process::Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    #[cfg(not(windows))]
    let out: std::io::Result<std::process::Output> = Err(std::io::Error::new(
        std::io::ErrorKind::Unsupported,
        "non-windows",
    ));

    if let Ok(output) = out {
        let text = String::from_utf8_lossy(&output.stdout);
        let mut lines = text.lines();
        if let Some(ep_line) = lines.next() {
            let parsed = serde_json::from_str::<serde_json::Value>(ep_line.trim()).ok();
            let items: Vec<serde_json::Value> = match parsed {
                Some(serde_json::Value::Array(arr)) => arr,
                Some(obj @ serde_json::Value::Object(_)) => vec![obj],
                _ => vec![],
            };
            for item in items {
                let ip = item["IPAddress"].as_str().unwrap_or("").to_string();
                let alias = item["InterfaceAlias"].as_str().unwrap_or("").to_string();
                if ip.is_empty() || !is_private_ipv4(&ip) {
                    continue;
                }
                let lower = alias.to_ascii_lowercase();
                let label = if lower.contains("bluetooth") {
                    "Bluetooth"
                } else if lower.contains("local area connection*") || ip.starts_with("192.168.137.") {
                    "Hotspot"
                } else if lower.contains("usb") || lower.contains("rndis") || lower.contains("remote ndis") {
                    "USB"
                } else if lower.contains("wi-fi") || lower.contains("wifi") || lower.contains("wireless") {
                    "Wi-Fi"
                } else if lower.contains("ethernet") {
                    "Ethernet"
                } else {
                    "LAN"
                };
                if !endpoints.iter().any(|e: &Endpoint| e.ip == ip) {
                    endpoints.push(Endpoint {
                        ip,
                        label: label.to_string(),
                    });
                }
            }
        }
        if let Some(bt_line) = lines.next() {
            let parsed = serde_json::from_str::<serde_json::Value>(bt_line.trim()).ok();
            let items: Vec<serde_json::Value> = match parsed {
                Some(serde_json::Value::Array(arr)) => arr,
                Some(obj @ serde_json::Value::Object(_)) => vec![obj],
                _ => vec![],
            };
            for item in items {
                bt_present = true;
                if item["Status"].as_str().unwrap_or("").eq_ignore_ascii_case("up") {
                    bt_connected = true;
                }
            }
        }
    }

    // Prioritize Wi-Fi > Hotspot > USB > Bluetooth > Ethernet > LAN
    endpoints.sort_by_key(|e| match e.label.as_str() {
        "Wi-Fi" => 0,
        "Hotspot" => 1,
        "USB" => 2,
        "Bluetooth" => 3,
        "Ethernet" => 4,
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

fn is_private_ipv4(ip: &str) -> bool {
    match ip.parse::<Ipv4Addr>() {
        Ok(addr) => addr.is_private(),
        Err(_) => false,
    }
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

pub fn run_http_server(listener: TcpListener, ctx: Arc<AppContext>) {
    for incoming in listener.incoming() {
        let Ok(stream) = incoming else { continue };
        let _ = stream.set_nodelay(true);
        let ctx_c = Arc::clone(&ctx);
        thread::spawn(move || handle_client(stream, ctx_c));
    }
}

struct HttpRequest {
    method: String,
    target: String,
    headers: HashMap<String, String>,
}

fn read_request_head(reader: &mut BufReader<TcpStream>) -> Option<HttpRequest> {
    let mut line = String::new();
    match reader.read_line(&mut line) {
        Ok(0) | Err(_) => return None,
        Ok(_) => {}
    }
    let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
    let mut parts = trimmed.split_whitespace();
    let method = parts.next()?.to_string();
    let target = parts.next()?.to_string();
    let mut headers = HashMap::new();
    let mut count = 0;
    loop {
        line.clear();
        if reader.read_line(&mut line).ok()? == 0 {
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
                "/api/health" => send_json(
                    &mut writer,
                    200,
                    json!({"ok": true, "service": "tabkeys", "name": get_hostname(), "version": APP_VERSION}),
                    &[],
                    wants_close,
                ),
                "/api/session" => {
                    let tok = extract_token(&req.headers);
                    let paired = ctx.auth.is_valid_token(tok.as_deref(), false);
                    send_json(&mut writer, 200, json!({"ok": true, "paired": paired}), &[], wants_close)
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
                    let tmp = dest.with_extension("part");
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
    let mut ws = WebSocket::from_raw_socket(stream, Role::Server, None);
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
                        let _ = ws.send(Message::Text(json!({"ok": true, "type": "pong"}).to_string()));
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
