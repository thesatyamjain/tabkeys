//! Optional Windows Bluetooth Classic RFCOMM line-delimited JSON server (matches bt_server.py).
//!
//! shortcut: does not publish a Windows SDP record (WSASetService); clients connect by
//! the displayed adapter MAC + RFCOMM channel. Use Bluetooth PAN for browser-only pairing.

#[cfg(windows)]
pub use win::start_rfcomm_server;

#[cfg(not(windows))]
pub fn start_rfcomm_server(
    _ctx: std::sync::Arc<crate::server::AppContext>,
    _stop: std::sync::Arc<std::sync::atomic::AtomicBool>,
) -> Option<(String, u32)> {
    None
}

#[cfg(windows)]
mod win {
    use crate::input_win::{validate_action, InputAction};
    use crate::server::AppContext;
    use serde_json::json;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::thread;

    const AF_BTH: i32 = 32;
    const SOCK_STREAM: i32 = 1;
    const BTHPROTO_RFCOMM: i32 = 3;
    const BT_PORT_ANY: u32 = 0xFFFF_FFFF;
    const INVALID_SOCKET: usize = !0;
    const MAX_LINE_BYTES: usize = 4096;

    #[repr(C, packed)]
    #[derive(Clone, Copy)]
    struct SockAddrBth {
        address_family: u16,
        bt_addr: u64,
        service_class_id: [u8; 16],
        port: u32,
    }

    #[repr(C)]
    struct WsaData {
        _data: [u8; 408],
    }

    #[link(name = "ws2_32")]
    extern "system" {
        fn WSAStartup(version: u16, wsa_data: *mut WsaData) -> i32;
        fn socket(af: i32, kind: i32, protocol: i32) -> usize;
        fn bind(s: usize, name: *const SockAddrBth, namelen: i32) -> i32;
        fn listen(s: usize, backlog: i32) -> i32;
        fn getsockname(s: usize, name: *mut SockAddrBth, namelen: *mut i32) -> i32;
        fn accept(s: usize, addr: *mut SockAddrBth, addrlen: *mut i32) -> usize;
        fn recv(s: usize, buf: *mut u8, len: i32, flags: i32) -> i32;
        fn send(s: usize, buf: *const u8, len: i32, flags: i32) -> i32;
        fn closesocket(s: usize) -> i32;
    }

    fn format_bt_addr(addr: u64) -> String {
        let b = addr.to_be_bytes();
        format!("{:02X}:{:02X}:{:02X}:{:02X}:{:02X}:{:02X}", b[2], b[3], b[4], b[5], b[6], b[7])
    }

    fn send_json(sock: usize, val: serde_json::Value) -> bool {
        let mut msg = val.to_string();
        msg.push('\n');
        let bytes = msg.as_bytes();
        let mut off = 0;
        while off < bytes.len() {
            let n = unsafe { send(sock, bytes[off..].as_ptr(), (bytes.len() - off) as i32, 0) };
            if n <= 0 {
                return false;
            }
            off += n as usize;
        }
        true
    }

    pub fn start_rfcomm_server(ctx: Arc<AppContext>, stop: Arc<AtomicBool>) -> Option<(String, u32)> {
        unsafe {
            let mut wsa: WsaData = std::mem::zeroed();
            if WSAStartup(0x0202, &mut wsa) != 0 {
                return None;
            }
            let srv = socket(AF_BTH, SOCK_STREAM, BTHPROTO_RFCOMM);
            if srv == INVALID_SOCKET {
                return None;
            }
            let addr = SockAddrBth {
                address_family: AF_BTH as u16,
                bt_addr: 0,
                service_class_id: [0; 16],
                port: BT_PORT_ANY,
            };
            if bind(srv, &addr, std::mem::size_of::<SockAddrBth>() as i32) != 0
                || listen(srv, 4) != 0
            {
                closesocket(srv);
                return None;
            }
            let mut local = addr;
            let mut len = std::mem::size_of::<SockAddrBth>() as i32;
            if getsockname(srv, &mut local, &mut len) != 0 {
                closesocket(srv);
                return None;
            }
            let bt_addr = local.bt_addr;
            let bt_port = local.port;
            let mac = format_bt_addr(bt_addr);

            thread::spawn(move || {
                while !stop.load(Ordering::Relaxed) {
                    let mut peer = SockAddrBth {
                        address_family: 0,
                        bt_addr: 0,
                        service_class_id: [0; 16],
                        port: 0,
                    };
                    let mut plen = std::mem::size_of::<SockAddrBth>() as i32;
                    let conn = accept(srv, &mut peer, &mut plen);
                    if conn == INVALID_SOCKET {
                        break;
                    }
                    let peer_mac = format_bt_addr(peer.bt_addr);
                    let ctx_c = Arc::clone(&ctx);
                    let stop_c = Arc::clone(&stop);
                    thread::spawn(move || handle_client(conn, peer_mac, ctx_c, stop_c));
                }
                closesocket(srv);
            });

            Some((mac, bt_port))
        }
    }

    fn handle_client(conn: usize, peer_mac: String, ctx: Arc<AppContext>, stop: Arc<AtomicBool>) {
        let peer_id = format!("bt:{peer_mac}");
        let mut token: Option<String> = None;
        let mut buf: Vec<u8> = Vec::new();
        let mut chunk = [0u8; 1024];

        while !stop.load(Ordering::Relaxed) {
            let n = unsafe { recv(conn, chunk.as_mut_ptr(), chunk.len() as i32, 0) };
            if n <= 0 {
                break;
            }
            buf.extend_from_slice(&chunk[..n as usize]);
            if buf.len() > MAX_LINE_BYTES && !buf.contains(&b'\n') {
                let _ = send_json(conn, json!({"ok": false, "error": "Line too large"}));
                break;
            }
            while let Some(pos) = buf.iter().position(|&b| b == b'\n') {
                let line: Vec<u8> = buf.drain(..=pos).collect();
                let raw = line[..pos].trim_ascii();
                if raw.is_empty() {
                    continue;
                }
                if raw.len() > MAX_LINE_BYTES {
                    let _ = send_json(conn, json!({"ok": false, "error": "Line too large"}));
                    continue;
                }
                let Ok(val) = serde_json::from_slice::<serde_json::Value>(raw) else {
                    let _ = send_json(conn, json!({"ok": false, "error": "Invalid JSON"}));
                    continue;
                };
                if token.is_none() {
                    let pin = val.get("pin").and_then(|v| v.as_str()).unwrap_or("");
                    let device = val.get("device").and_then(|v| v.as_str()).unwrap_or("BT Tablet");
                    if pin.len() != 6 || !pin.bytes().all(|b| b.is_ascii_digit()) {
                        let _ = send_json(conn, json!({"ok": false, "error": "Pair first with 6-digit pin"}));
                        continue;
                    }
                    let (tok, retry) = ctx.auth.try_pair(&peer_id, pin, device);
                    if retry > 0 {
                        let _ = send_json(conn, json!({"ok": false, "error": format!("Rate limited. Retry in {retry}s.")}));
                    } else if let Some(t) = tok {
                        token = Some(t);
                        let _ = send_json(conn, json!({"ok": true, "paired": true}));
                    } else {
                        let _ = send_json(conn, json!({"ok": false, "error": "Incorrect PIN"}));
                    }
                    continue;
                }
                if !ctx.auth.is_valid_token(token.as_deref(), true) {
                    token = None;
                    let _ = send_json(conn, json!({"ok": false, "error": "Session ended"}));
                    continue;
                }
                match val.get("type").and_then(|v| v.as_str()) {
                    Some("unpair") => {
                        ctx.controller.release_all();
                        ctx.auth.revoke(token.as_deref());
                        token = None;
                        let _ = send_json(conn, json!({"ok": true}));
                        unsafe { closesocket(conn) };
                        return;
                    }
                    Some("ping") => {
                        let _ = send_json(conn, json!({"ok": true, "type": "pong"}));
                        continue;
                    }
                    _ => {}
                }
                match serde_json::from_value::<InputAction>(val)
                    .map_err(|_| "Unknown input action".to_string())
                    .and_then(|a| validate_action(&a).and_then(|_| ctx.controller.dispatch(&a)))
                {
                    Ok(()) => { let _ = send_json(conn, json!({"ok": true})); }
                    Err(e) => { let _ = send_json(conn, json!({"ok": false, "error": e})); }
                }
            }
        }
        if let Some(t) = token {
            ctx.controller.release_all();
            ctx.auth.revoke(Some(&t));
        }
        unsafe { closesocket(conn) };
    }
}
