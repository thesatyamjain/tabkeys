use crate::version::{APP_VERSION, RELEASES_API_URL, RELEASES_PAGE_URL};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

const MAX_DOWNLOAD_BYTES: u64 = 100 * 1024 * 1024;
const ALLOWED_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
];

pub fn parse_version(tag: &str) -> (u32, u32, u32) {
    let s = tag.trim().trim_start_matches('v');
    let mut parts = s.split('.').map(|p| {
        let digits: String = p.chars().take_while(|c| c.is_ascii_digit()).collect();
        digits.parse::<u32>().unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer(candidate: &str, current: &str) -> bool {
    parse_version(candidate) > parse_version(current)
}

pub fn is_allowed_download_url(url: &str) -> bool {
    if !url.starts_with("https://") {
        return false;
    }
    let rest = &url["https://".len()..];
    let host = rest.split(['/', '?', '#', ':']).next().unwrap_or("").to_ascii_lowercase();
    ALLOWED_HOSTS.contains(&host.as_str())
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: Option<String>,
    html_url: Option<String>,
    assets: Option<Vec<GhAsset>>,
}

#[derive(Deserialize)]
struct GhAsset {
    name: Option<String>,
    browser_download_url: Option<String>,
    digest: Option<String>,
}

#[derive(Clone, Debug)]
pub struct UpdateInfo {
    pub ok: bool,
    pub available: bool,
    pub latest: String,
    pub page_url: String,
    pub exe_url: Option<String>,
    pub exe_digest: Option<String>,
    pub error: Option<String>,
}

fn friendly_net_error(e: &ureq::Error) -> String {
    match e {
        ureq::Error::Status(403, _) | ureq::Error::Status(429, _) => {
            "GitHub rate limit reached. Try again in a few minutes.".into()
        }
        ureq::Error::Status(404, _) => "No published release found yet.".into(),
        ureq::Error::Status(500..=599, _) => {
            "GitHub is temporarily unavailable. Try again shortly.".into()
        }
        ureq::Error::Status(code, _) => {
            format!("GitHub returned an error (HTTP {code}). Try again shortly.")
        }
        ureq::Error::Transport(t) => {
            let s = t.to_string().to_ascii_lowercase();
            if s.contains("dns") || s.contains("no such host") || s.contains("11001") {
                "No internet connection. Check your Wi-Fi or DNS and try again.".into()
            } else if s.contains("timed out") || s.contains("timeout") {
                "Connection timed out. Check your internet and try again.".into()
            } else if s.contains("tls") || s.contains("ssl") || s.contains("cert") {
                "Secure connection to GitHub failed. Check your PC date & time.".into()
            } else if s.contains("refused") || s.contains("unreachable") || s.contains("reset") {
                "Couldn't reach GitHub. Check your connection or firewall.".into()
            } else {
                "Could not reach GitHub Releases. Try again shortly.".into()
            }
        }
    }
}

pub fn check_for_update() -> UpdateInfo {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(8))
        .build();
    let resp = agent
        .get(RELEASES_API_URL)
        .set("Accept", "application/vnd.github+json")
        .set("User-Agent", &format!("TabKeys-Rust/{APP_VERSION}"))
        .call();

    let body: GhRelease = match resp {
        Ok(r) => match r.into_json() {
            Ok(j) => j,
            Err(_) => {
                return UpdateInfo {
                    ok: false,
                    available: false,
                    latest: String::new(),
                    page_url: RELEASES_PAGE_URL.into(),
                    exe_url: None,
                    exe_digest: None,
                    error: Some("Received an unexpected response from GitHub. Try again shortly.".into()),
                }
            }
        },
        Err(e) => {
            return UpdateInfo {
                ok: false,
                available: false,
                latest: String::new(),
                page_url: RELEASES_PAGE_URL.into(),
                exe_url: None,
                exe_digest: None,
                error: Some(friendly_net_error(&e)),
            }
        }
    };

    let tag = body.tag_name.unwrap_or_default();
    let latest = tag.trim_start_matches('v').to_string();
    let page_url = body.html_url.unwrap_or_else(|| RELEASES_PAGE_URL.into());
    let is_installed = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("unins000.exe").exists()))
        .unwrap_or(false);
    let mut exe_url = None;
    let mut exe_digest = None;
    for a in body.assets.unwrap_or_default() {
        let name = a.name.unwrap_or_default().to_ascii_lowercase();
        if is_installed && name.contains("setup") && name.ends_with(".exe") {
            exe_url = a.browser_download_url;
            exe_digest = a.digest;
            break;
        }
        if !is_installed
            && name.ends_with(".exe")
            && !name.contains("setup")
            && !name.contains("legacy")
            && !name.contains("python")
        {
            exe_url = a.browser_download_url;
            exe_digest = a.digest;
            break;
        }
    }

    UpdateInfo {
        ok: true,
        available: is_newer(&tag, APP_VERSION),
        latest,
        page_url,
        exe_url,
        exe_digest,
        error: None,
    }
}

pub fn download_verified_asset<F: FnMut(u64, u64)>(
    url: &str,
    dest: &Path,
    expected_digest: Option<&str>,
    mut on_progress: F,
) -> Result<PathBuf, String> {
    if !is_allowed_download_url(url) {
        return Err("Blocked non-GitHub or insecure download URL.".into());
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = dest.with_extension("part");
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(30))
        .build();
    let resp = agent
        .get(url)
        .set("Accept", "application/octet-stream")
        .set("User-Agent", &format!("TabKeys-Rust/{APP_VERSION}"))
        .call()
        .map_err(|e| friendly_net_error(&e))?;

    if !is_allowed_download_url(resp.get_url()) {
        return Err("Blocked redirect to untrusted host.".into());
    }
    let total_expected = resp
        .header("Content-Length")
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);

    let mut reader = resp.into_reader();
    let mut file = File::create(&tmp).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut done = 0u64;
    let res = (|| {
        loop {
            let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
            if n == 0 {
                break;
            }
            done += n as u64;
            if done > MAX_DOWNLOAD_BYTES {
                return Err("Update exceeded 100 MB limit.".to_string());
            }
            hasher.update(&buf[..n]);
            file.write_all(&buf[..n]).map_err(|e| e.to_string())?;
            on_progress(done, total_expected);
        }
        drop(file);
        if let Some(exp) = expected_digest {
            if let Some(want) = exp.strip_prefix("sha256:") {
                let got: String = hasher.finalize().iter().map(|b| format!("{b:02x}")).collect();
                if !want.is_empty() && !got.eq_ignore_ascii_case(want.trim()) {
                    return Err("SHA-256 checksum mismatch; update aborted.".to_string());
                }
            }
        }
        fs::rename(&tmp, dest).map_err(|e| e.to_string())?;
        Ok(dest.to_path_buf())
    })();
    if res.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    res
}

#[cfg(windows)]
pub fn launch_installer_update(setup_exe: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new(setup_exe)
        .args(["/VERYSILENT", "/CLOSEAPPLICATIONS", "/RESTARTAPPLICATIONS", "/NORESTART"])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(windows)]
pub fn apply_exe_update(new_exe: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let target = std::env::current_exe().map_err(|e| e.to_string())?;
    let bat = target.with_extension("update.bat");
    let script = format!(
        "@echo off\r\n\
        set /a tries=0\r\n\
        :retry\r\n\
        set /a tries+=1\r\n\
        ping -n 2 127.0.0.1 >nul\r\n\
        move /y \"{}\" \"{}\" >nul 2>&1\r\n\
        if errorlevel 1 (\r\n\
            if %tries% lss 10 goto retry\r\n\
            goto cleanup\r\n\
        )\r\n\
        start \"\" \"{}\"\r\n\
        :cleanup\r\n\
        del \"%~f0\"\r\n",
        new_exe.display(),
        target.display(),
        target.display()
    );
    fs::write(&bat, script).map_err(|e| e.to_string())?;
    std::process::Command::new("cmd")
        .args(["/C", &bat.to_string_lossy()])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_and_url_guard() {
        assert!(is_newer("v0.5.1", "0.5.0"));
        assert!(!is_newer("v0.5.0", "0.5.0"));
        assert!(is_allowed_download_url("https://github.com/thesatyamjain/tabkeys/releases/download/v0.5.0/a.exe"));
        assert!(!is_allowed_download_url("http://github.com/a.exe"));
        assert!(!is_allowed_download_url("https://evil.example/a.exe"));
    }
}
