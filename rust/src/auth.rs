use rand::RngCore;
use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const MAX_SESSIONS: usize = 16;
pub const MAX_FAILED_PER_WINDOW: usize = 5;
pub const FAIL_WINDOW: Duration = Duration::from_secs(60);
pub const MAX_TRACKED_IPS: usize = 256;
pub const MAX_DEVICE_NAME_LEN: usize = 48;

pub fn sanitize_device_name(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    cleaned
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(MAX_DEVICE_NAME_LEN)
        .collect()
}

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn generate_pin() -> String {
    let n = rand::rngs::OsRng.next_u32() % 1_000_000;
    format!("{n:06}")
}

fn generate_token() -> String {
    let mut bytes = [0u8; 24];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[derive(Clone, Debug)]
pub struct ConnectedDevice {
    pub name: String,
    pub ip: String,
}

struct Inner {
    pin: String,
    sessions: HashMap<String, Instant>,
    session_meta: HashMap<String, (String, String)>,
    failures: HashMap<String, VecDeque<Instant>>,
}

pub struct AuthState {
    inner: Mutex<Inner>,
}

impl AuthState {
    pub fn new(pin: String) -> Self {
        Self {
            inner: Mutex::new(Inner {
                pin,
                sessions: HashMap::new(),
                session_meta: HashMap::new(),
                failures: HashMap::new(),
            }),
        }
    }

    pub fn pin(&self) -> String {
        self.inner.lock().unwrap().pin.clone()
    }

    fn prune_failures<'a>(
        failures: &'a mut HashMap<String, VecDeque<Instant>>,
        ip: &str,
        now: Instant,
    ) -> &'a mut VecDeque<Instant> {
        if !failures.contains_key(ip) && failures.len() >= MAX_TRACKED_IPS {
            if let Some(first) = failures.keys().next().cloned() {
                failures.remove(&first);
            }
        }
        let dq = failures.entry(ip.to_string()).or_default();
        while let Some(&front) = dq.front() {
            if now.duration_since(front) > FAIL_WINDOW {
                dq.pop_front();
            } else {
                break;
            }
        }
        dq
    }

    pub fn is_rate_limited(&self, ip: &str) -> (bool, u64) {
        let now = Instant::now();
        let mut g = self.inner.lock().unwrap();
        let dq = Self::prune_failures(&mut g.failures, ip, now);
        if dq.len() >= MAX_FAILED_PER_WINDOW {
            let elapsed = now.duration_since(*dq.front().unwrap());
            let retry = FAIL_WINDOW.saturating_sub(elapsed).as_secs().max(1);
            (true, retry)
        } else {
            (false, 0)
        }
    }

    pub fn try_pair(&self, ip: &str, candidate: &str, device: &str) -> (Option<String>, u64) {
        let now = Instant::now();
        let mut g = self.inner.lock().unwrap();
        let pin_match = constant_time_eq(candidate.as_bytes(), g.pin.as_bytes());
        let dq = Self::prune_failures(&mut g.failures, ip, now);
        if dq.len() >= MAX_FAILED_PER_WINDOW {
            let elapsed = now.duration_since(*dq.front().unwrap());
            let retry = FAIL_WINDOW.saturating_sub(elapsed).as_secs().max(1);
            return (None, retry);
        }

        if !pin_match {
            dq.push_back(now);
            return (None, 0);
        }

        g.failures.remove(ip);
        if g.sessions.len() >= MAX_SESSIONS {
            if let Some(oldest) = g
                .sessions
                .iter()
                .min_by_key(|(_, &t)| t)
                .map(|(k, _)| k.clone())
            {
                g.sessions.remove(&oldest);
                g.session_meta.remove(&oldest);
            }
        }
        let tok = generate_token();
        let clean_name = {
            let s = sanitize_device_name(device);
            if s.is_empty() {
                "Tablet".to_string()
            } else {
                s
            }
        };
        g.sessions.insert(tok.clone(), now);
        g.session_meta.insert(tok.clone(), (clean_name, ip.to_string()));
        (Some(tok), 0)
    }

    pub fn is_valid_token(&self, token: Option<&str>, touch: bool) -> bool {
        let Some(tok) = token else {
            return false;
        };
        if tok.is_empty() {
            return false;
        }
        let mut g = self.inner.lock().unwrap();
        if let Some(last) = g.sessions.get_mut(tok) {
            if touch {
                *last = Instant::now();
            }
            true
        } else {
            false
        }
    }

    pub fn revoke(&self, token: Option<&str>) {
        if let Some(tok) = token {
            let mut g = self.inner.lock().unwrap();
            g.sessions.remove(tok);
            g.session_meta.remove(tok);
        }
    }

    pub fn rotate_pin(&self, new_pin: String) {
        let mut g = self.inner.lock().unwrap();
        g.pin = new_pin;
        g.sessions.clear();
        g.session_meta.clear();
        g.failures.clear();
    }

    pub fn active_devices(&self, window: Duration) -> Vec<ConnectedDevice> {
        let now = Instant::now();
        let g = self.inner.lock().unwrap();
        let mut out: Vec<(Instant, ConnectedDevice)> = g
            .sessions
            .iter()
            .filter(|(_, &last)| now.duration_since(last) <= window)
            .map(|(tok, &last)| {
                let (name, ip) = g
                    .session_meta
                    .get(tok)
                    .cloned()
                    .unwrap_or_else(|| ("Tablet".to_string(), String::new()));
                (last, ConnectedDevice { name, ip })
            })
            .collect();
        out.sort_by(|a, b| b.0.cmp(&a.0));
        out.into_iter().map(|(_, d)| d).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pair_rotate_and_rate_limit() {
        let auth = AuthState::new("233073".to_string());
        for _ in 0..MAX_FAILED_PER_WINDOW {
            let (t, r) = auth.try_pair("192.168.1.10", "000000", "Tab");
            assert!(t.is_none() && r == 0);
        }
        let (t, r) = auth.try_pair("192.168.1.10", "233073", "Tab");
        assert!(t.is_none() && r >= 1);

        let (tok, _) = auth.try_pair("192.168.1.20", "233073", "LAVA\nLT4901");
        let tok = tok.unwrap();
        assert!(auth.is_valid_token(Some(&tok), true));
        let devs = auth.active_devices(Duration::from_secs(10));
        assert_eq!(devs.len(), 1);
        assert_eq!(devs[0].name, "LAVA LT4901");

        auth.rotate_pin("654321".to_string());
        assert!(!auth.is_valid_token(Some(&tok), false));
        let (limited, _) = auth.is_rate_limited("192.168.1.10");
        assert!(!limited);
    }

    #[test]
    fn constant_time_compare() {
        assert!(constant_time_eq(b"123456", b"123456"));
        assert!(!constant_time_eq(b"123456", b"123457"));
        assert!(!constant_time_eq(b"12345", b"123456"));
    }
}
