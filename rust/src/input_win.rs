use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Mutex;
#[cfg(windows)]
use std::time::Duration;

pub const MAX_TEXT_LEN: usize = 200;
pub const MAX_BATCH_ACTIONS: usize = 32;
pub const MAX_MOUSE_DELTA: i32 = 500;
pub const MAX_SCROLL_DELTA: i32 = 1000;

pub fn key_lookup(code: &str) -> Option<(u16, bool)> {
    if code.len() == 1 {
        let b = code.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            return Some((b as u16, false));
        }
    }
    if let Some(rest) = code.strip_prefix('F') {
        if let Ok(n) = rest.parse::<u16>() {
            if (1..=12).contains(&n) {
                return Some((0x6F + n, false));
            }
        }
    }
    if let Some(rest) = code.strip_prefix("Numpad") {
        if rest.len() == 1 && rest.as_bytes()[0].is_ascii_digit() {
            return Some((0x60 + (rest.as_bytes()[0] - b'0') as u16, false));
        }
    }
    match code {
        "NumpadMultiply" => Some((0x6A, false)),
        "NumpadAdd" => Some((0x6B, false)),
        "NumpadSubtract" => Some((0x6D, false)),
        "NumpadDecimal" => Some((0x6E, false)),
        "NumpadDivide" => Some((0x6F, true)),
        "NumpadEnter" => Some((0x0D, true)),
        "NumLock" => Some((0x90, true)),
        "Backspace" => Some((0x08, false)),
        "Tab" => Some((0x09, false)),
        "Enter" | "Return" => Some((0x0D, false)),
        "Escape" | "Esc" => Some((0x1B, false)),
        "Space" => Some((0x20, false)),
        "CapsLock" => Some((0x14, false)),
        "PrintScreen" | "PrtSc" => Some((0x2C, true)),
        "ScrollLock" => Some((0x91, false)),
        "Pause" => Some((0x13, false)),
        "Insert" | "Ins" => Some((0x2D, true)),
        "Delete" | "Del" => Some((0x2E, true)),
        "Home" => Some((0x24, true)),
        "End" => Some((0x23, true)),
        "PageUp" | "PgUp" => Some((0x21, true)),
        "PageDown" | "PgDn" => Some((0x22, true)),
        "ArrowLeft" => Some((0x25, true)),
        "ArrowUp" => Some((0x26, true)),
        "ArrowRight" => Some((0x27, true)),
        "ArrowDown" => Some((0x28, true)),
        "Backquote" => Some((0xC0, false)),
        "Minus" => Some((0xBD, false)),
        "Equal" => Some((0xBB, false)),
        "BracketLeft" => Some((0xDB, false)),
        "BracketRight" => Some((0xDD, false)),
        "Backslash" => Some((0xDC, false)),
        "Semicolon" => Some((0xBA, false)),
        "Quote" => Some((0xDE, false)),
        "Comma" => Some((0xBC, false)),
        "Period" => Some((0xBE, false)),
        "Slash" => Some((0xBF, false)),
        "ShiftLeft" => Some((0xA0, false)),
        "ShiftRight" => Some((0xA1, false)),
        "ControlLeft" => Some((0xA2, false)),
        "ControlRight" => Some((0xA3, true)),
        "AltLeft" => Some((0xA4, false)),
        "AltRight" => Some((0xA5, true)),
        "MetaLeft" => Some((0x5B, true)),
        "MetaRight" => Some((0x5C, true)),
        "ContextMenu" => Some((0x5D, true)),
        "MediaPlayPause" => Some((0xB3, true)),
        "MediaNext" => Some((0xB0, true)),
        "MediaPrev" => Some((0xB1, true)),
        "MediaStop" => Some((0xB2, true)),
        "VolumeMute" => Some((0xAD, true)),
        "VolumeDown" => Some((0xAE, true)),
        "VolumeUp" => Some((0xAF, true)),
        _ => None,
    }
}

pub fn mod_key(name: &str) -> Option<&'static str> {
    match name {
        "ctrl" => Some("ControlLeft"),
        "shift" => Some("ShiftLeft"),
        "alt" => Some("AltLeft"),
        "win" => Some("MetaLeft"),
        _ => None,
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum InputAction {
    Key {
        code: String,
        #[serde(default)]
        mods: Vec<String>,
    },
    Mod {
        code: String,
        down: bool,
    },
    Text {
        text: String,
    },
    MouseMove {
        dx: i32,
        dy: i32,
    },
    MouseClick {
        button: String,
    },
    MouseDown {
        button: String,
    },
    MouseUp {
        button: String,
    },
    MouseScroll {
        dy: i32,
    },
    ReleaseAll,
    Batch {
        actions: Vec<InputAction>,
    },
}

pub fn validate_action(action: &InputAction) -> Result<(), String> {
    match action {
        InputAction::Key { code, mods } => {
            if key_lookup(code).is_none() {
                return Err("Invalid key code".into());
            }
            if mods.len() > 4 || mods.iter().any(|m| mod_key(m).is_none()) {
                return Err("Invalid modifier".into());
            }
            Ok(())
        }
        InputAction::Mod { code, .. } => {
            if mod_key(code).is_none() {
                Err("Invalid modifier".into())
            } else {
                Ok(())
            }
        }
        InputAction::Text { text } => {
            let n = text.chars().count();
            if n == 0 || n > MAX_TEXT_LEN {
                Err(format!("Text length must be 1..{MAX_TEXT_LEN}"))
            } else {
                Ok(())
            }
        }
        InputAction::MouseMove { dx, dy } => {
            if dx.abs() > MAX_MOUSE_DELTA || dy.abs() > MAX_MOUSE_DELTA {
                Err("Mouse delta out of range".into())
            } else {
                Ok(())
            }
        }
        InputAction::MouseClick { button }
        | InputAction::MouseDown { button }
        | InputAction::MouseUp { button } => match button.as_str() {
            "left" | "right" | "middle" => Ok(()),
            _ => Err("Invalid mouse button".into()),
        },
        InputAction::MouseScroll { dy } => {
            if dy.abs() > MAX_SCROLL_DELTA {
                Err("Scroll delta out of range".into())
            } else {
                Ok(())
            }
        }
        InputAction::ReleaseAll => Ok(()),
        InputAction::Batch { actions } => {
            if actions.is_empty() || actions.len() > MAX_BATCH_ACTIONS {
                return Err(format!("Batch must contain 1..{MAX_BATCH_ACTIONS} actions"));
            }
            for item in actions {
                if matches!(item, InputAction::Batch { .. }) {
                    return Err("Nested batch is not allowed".into());
                }
                validate_action(item)?;
            }
            Ok(())
        }
    }
}

pub fn build_hdrop_bytes(paths: &[String]) -> Vec<u8> {
    // DROPFILES header: 20 bytes (pFiles=20, pt=(0,0), fNC=0, fWide=1)
    let mut out = Vec::with_capacity(20 + paths.len() * 64);
    out.extend_from_slice(&20u32.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0i32.to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&1u32.to_le_bytes());
    for p in paths {
        for unit in p.encode_utf16() {
            out.extend_from_slice(&unit.to_le_bytes());
        }
        out.extend_from_slice(&0u16.to_le_bytes());
    }
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

pub struct InputController {
    held: Mutex<HashSet<String>>,
    #[cfg(test)]
    pub recorded: Mutex<Vec<String>>,
}

impl InputController {
    pub fn new() -> Self {
        Self {
            held: Mutex::new(HashSet::new()),
            #[cfg(test)]
            recorded: Mutex::new(Vec::new()),
        }
    }

    pub fn dispatch(&self, action: &InputAction) -> Result<(), String> {
        match action {
            InputAction::Batch { actions } => {
                for item in actions {
                    self.dispatch(item)?;
                }
                Ok(())
            }
            InputAction::Key { code, mods } => self.tap_key(code, mods),
            InputAction::Mod { code, down } => self.set_modifier(code, *down),
            InputAction::Text { text } => self.type_text(text),
            InputAction::MouseMove { dx, dy } => self.move_mouse(*dx, *dy),
            InputAction::MouseClick { button } => self.click_mouse(button),
            InputAction::MouseDown { button } => self.set_mouse_button(button, true),
            InputAction::MouseUp { button } => self.set_mouse_button(button, false),
            InputAction::MouseScroll { dy } => self.scroll_mouse(*dy),
            InputAction::ReleaseAll => {
                self.release_all();
                Ok(())
            }
        }
    }

    pub fn set_modifier(&self, name: &str, down: bool) -> Result<(), String> {
        let _code = mod_key(name).ok_or("Invalid modifier")?;
        #[cfg(test)]
        {
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            if down {
                held.insert(name.to_string());
            } else {
                held.remove(name);
            }
            self.recorded.lock().unwrap().push(format!("mod:{name}:{down}"));
            return Ok(());
        }
        #[cfg(all(windows, not(test)))]
        {
            let (vk, ext) = key_lookup(_code).unwrap();
            send_vk(vk, ext, !down)?;
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            if down {
                held.insert(name.to_string());
            } else {
                held.remove(name);
            }
        }
        #[cfg(not(any(windows, test)))]
        {
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            if down {
                held.insert(name.to_string());
            } else {
                held.remove(name);
            }
        }
        Ok(())
    }

    pub fn tap_key(&self, code: &str, mods: &[String]) -> Result<(), String> {
        let (_vk, _ext) = key_lookup(code).ok_or("Invalid key code")?;
        #[cfg(test)]
        {
            self.recorded
                .lock()
                .unwrap()
                .push(format!("key:{code}:{}", mods.join("+")));
            return Ok(());
        }
        #[cfg(all(windows, not(test)))]
        {
            let held = self.held.lock().unwrap_or_else(|e| e.into_inner()).clone();
            let mut to_press: Vec<&str> = Vec::new();
            for m in mods {
                let s = m.as_str();
                if !held.contains(s) && !to_press.contains(&s) {
                    to_press.push(s);
                }
            }
            let mut pressed: Vec<(u16, bool)> = Vec::with_capacity(to_press.len());
            let mut res: Result<(), String> = Ok(());
            for m in &to_press {
                if let Some((mvk, mext)) = mod_key(m).and_then(key_lookup) {
                    match send_vk(mvk, mext, false) {
                        Ok(()) => pressed.push((mvk, mext)),
                        Err(e) => {
                            res = Err(e);
                            break;
                        }
                    }
                }
            }
            if res.is_ok() {
                if !pressed.is_empty() {
                    std::thread::sleep(Duration::from_millis(18));
                }
                res = send_vk(_vk, _ext, false);
                if res.is_ok() {
                    std::thread::sleep(Duration::from_millis(18));
                    res = send_vk(_vk, _ext, true);
                }
                if !pressed.is_empty() {
                    std::thread::sleep(Duration::from_millis(18));
                }
            }
            for (mvk, mext) in pressed.iter().rev() {
                let _ = send_vk(*mvk, *mext, true);
            }
            return res;
        }
        #[cfg(not(any(windows, test)))]
        Ok(())
    }

    pub fn type_text(&self, text: &str) -> Result<(), String> {
        #[cfg(test)]
        {
            self.recorded.lock().unwrap().push(format!("text:{text}"));
            return Ok(());
        }
        #[cfg(all(windows, not(test)))]
        {
            send_unicode_text(text)?;
        }
        Ok(())
    }

    pub fn move_mouse(&self, dx: i32, dy: i32) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        send_mouse(dx, dy, 0, MOUSEEVENTF_MOVE)?;
        #[cfg(not(all(windows, not(test))))]
        let _ = (dx, dy);
        Ok(())
    }

    pub fn click_mouse(&self, button: &str) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        {
            let (down, up) = match button {
                "left" => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
                "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
                "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP),
                _ => return Err("Invalid mouse button".into()),
            };
            send_mouse(0, 0, 0, down)?;
            send_mouse(0, 0, 0, up)?;
        }
        #[cfg(not(all(windows, not(test))))]
        let _ = button;
        Ok(())
    }

    pub fn set_mouse_button(&self, button: &str, down: bool) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        {
            let flag = match (button, down) {
                ("left", true) => MOUSEEVENTF_LEFTDOWN,
                ("left", false) => MOUSEEVENTF_LEFTUP,
                ("right", true) => MOUSEEVENTF_RIGHTDOWN,
                ("right", false) => MOUSEEVENTF_RIGHTUP,
                ("middle", true) => MOUSEEVENTF_MIDDLEDOWN,
                ("middle", false) => MOUSEEVENTF_MIDDLEUP,
                _ => return Err("Invalid mouse button".into()),
            };
            send_mouse(0, 0, 0, flag)?;
            let key = format!("mouse:{button}");
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            if down {
                held.insert(key);
            } else {
                held.remove(&key);
            }
        }
        #[cfg(not(all(windows, not(test))))]
        {
            let key = format!("mouse:{button}");
            let mut held = self.held.lock().unwrap_or_else(|e| e.into_inner());
            if down {
                held.insert(key);
            } else {
                held.remove(&key);
            }
        }
        Ok(())
    }

    pub fn scroll_mouse(&self, dy: i32) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        send_mouse(0, 0, dy as u32, MOUSEEVENTF_WHEEL)?;
        #[cfg(not(all(windows, not(test))))]
        let _ = dy;
        Ok(())
    }

    pub fn release_all(&self) {
        let held: Vec<String> = self.held.lock().unwrap_or_else(|e| e.into_inner()).drain().collect();
        #[cfg(test)]
        {
            self.recorded.lock().unwrap().push("release_all".into());
            let _ = held;
            return;
        }
        #[cfg(all(windows, not(test)))]
        {
            for name in held {
                if let Some(btn) = name.strip_prefix("mouse:") {
                    let flag = match btn {
                        "left" => Some(MOUSEEVENTF_LEFTUP),
                        "right" => Some(MOUSEEVENTF_RIGHTUP),
                        "middle" => Some(MOUSEEVENTF_MIDDLEUP),
                        _ => None,
                    };
                    if let Some(f) = flag {
                        let _ = send_mouse(0, 0, 0, f);
                    }
                } else if let Some((vk, ext)) = mod_key(&name).and_then(key_lookup) {
                    let _ = send_vk(vk, ext, true);
                }
            }
        }
    }

    pub fn set_clipboard_text(&self, text: &str) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        {
            let mut wide: Vec<u16> = text.encode_utf16().collect();
            wide.push(0);
            let bytes: &[u8] =
                unsafe { std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2) };
            win_set_clipboard(CF_UNICODETEXT, bytes)?;
        }
        #[cfg(not(all(windows, not(test))))]
        let _ = text;
        Ok(())
    }

    pub fn set_clipboard_files(&self, paths: &[String]) -> Result<(), String> {
        let bytes = build_hdrop_bytes(paths);
        #[cfg(all(windows, not(test)))]
        win_set_clipboard(CF_HDROP, &bytes)?;
        #[cfg(not(all(windows, not(test))))]
        let _ = bytes;
        Ok(())
    }

    pub fn paste_after_clipboard(&self) -> Result<(), String> {
        #[cfg(all(windows, not(test)))]
        std::thread::sleep(Duration::from_millis(30));
        self.tap_key("V", &["ctrl".to_string()])
    }
}

#[cfg(all(windows, not(test)))]
const CF_UNICODETEXT: u32 = 13;
#[cfg(all(windows, not(test)))]
const CF_HDROP: u32 = 15;

#[cfg(all(windows, not(test)))]
use windows_sys::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
#[cfg(all(windows, not(test)))]
use windows_sys::Win32::Foundation::GlobalFree;
#[cfg(all(windows, not(test)))]
use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
#[cfg(all(windows, not(test)))]
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT,
    KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, MAPVK_VK_TO_VSC, MOUSEEVENTF_LEFTDOWN,
    MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE,
    MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_WHEEL, MOUSEINPUT,
};

#[cfg(all(windows, not(test)))]
fn send_vk(vk: u16, extended: bool, key_up: bool) -> Result<(), String> {
    let scan = unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) as u16 };
    let mut flags = 0u32;
    if extended {
        flags |= KEYEVENTF_EXTENDEDKEY;
    }
    if key_up {
        flags |= KEYEVENTF_KEYUP;
    }
    let inp = INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: scan,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let sent = unsafe { SendInput(1, &inp, std::mem::size_of::<INPUT>() as i32) };
    if sent != 1 {
        return Err("SendInput failed".into());
    }
    Ok(())
}

#[cfg(all(windows, not(test)))]
fn send_unicode_text(text: &str) -> Result<(), String> {
    let units: Vec<u16> = text.encode_utf16().collect();
    let mut batch = Vec::with_capacity(units.len() * 2);
    for u in units {
        batch.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: 0,
                    wScan: u,
                    dwFlags: KEYEVENTF_UNICODE,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        batch.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: 0,
                    wScan: u,
                    dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
    }
    if !batch.is_empty() {
        let sent = unsafe {
            SendInput(
                batch.len() as u32,
                batch.as_ptr(),
                std::mem::size_of::<INPUT>() as i32,
            )
        };
        if sent as usize != batch.len() {
            return Err("SendInput Unicode failed".into());
        }
    }
    Ok(())
}

#[cfg(all(windows, not(test)))]
fn send_mouse(dx: i32, dy: i32, mouse_data: u32, flags: u32) -> Result<(), String> {
    let inp = INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dx,
                dy,
                mouseData: mouse_data,
                dwFlags: flags,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    let sent = unsafe { SendInput(1, &inp, std::mem::size_of::<INPUT>() as i32) };
    if sent != 1 {
        return Err("SendInput mouse failed".into());
    }
    Ok(())
}

#[cfg(all(windows, not(test)))]
fn win_set_clipboard(format: u32, bytes: &[u8]) -> Result<(), String> {
    unsafe {
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return Err("Clipboard busy".into());
        }
        let res = (|| {
            EmptyClipboard();
            let hmem = GlobalAlloc(GMEM_MOVEABLE, bytes.len());
            if hmem.is_null() {
                return Err("GlobalAlloc failed".to_string());
            }
            let ptr = GlobalLock(hmem) as *mut u8;
            if ptr.is_null() {
                GlobalFree(hmem);
                return Err("GlobalLock failed".to_string());
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, bytes.len());
            GlobalUnlock(hmem);
            if SetClipboardData(format, hmem).is_null() {
                GlobalFree(hmem);
                return Err("SetClipboardData failed".to_string());
            }
            Ok(())
        })();
        CloseClipboard();
        res
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_and_dispatches_actions() {
        let ctrl = InputController::new();
        let ok: InputAction = serde_json::from_str(
            r#"{"type":"batch","actions":[{"type":"key","code":"C","mods":["ctrl"]},{"type":"text","text":"Hi"}]}"#,
        )
        .unwrap();
        assert!(validate_action(&ok).is_ok());
        ctrl.dispatch(&ok).unwrap();
        assert_eq!(ctrl.recorded.lock().unwrap().len(), 2);

        let nested: InputAction =
            serde_json::from_str(r#"{"type":"batch","actions":[{"type":"batch","actions":[]}]}"#)
                .unwrap();
        assert!(validate_action(&nested).is_err());

        let bad_key: InputAction =
            serde_json::from_str(r#"{"type":"key","code":"NotAKey"}"#).unwrap();
        assert!(validate_action(&bad_key).is_err());
    }

    #[test]
    fn hdrop_header_layout() {
        let b = build_hdrop_bytes(&["C:\\a.png".to_string()]);
        assert_eq!(u32::from_le_bytes(b[0..4].try_into().unwrap()), 20);
        assert_eq!(u32::from_le_bytes(b[16..20].try_into().unwrap()), 1);
        assert!(b.ends_with(&[0, 0, 0, 0]));
    }
}
