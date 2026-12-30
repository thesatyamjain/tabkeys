"""Zero-dependency GitHub Releases OTA update checker and downloader."""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

from version import APP_VERSION, RELEASES_API_URL, RELEASES_PAGE_URL

MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024
ALLOWED_HOSTS = ("github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
_TAG_RE = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)")


def parse_version(tag: str) -> tuple[int, int, int]:
    m = _TAG_RE.match(tag.strip())
    if not m:
        return (0, 0, 0)
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)))


def is_newer(candidate_tag: str, current_version: str = APP_VERSION) -> bool:
    return parse_version(candidate_tag) > parse_version(current_version)


def is_allowed_download_url(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme == "https" and (parsed.hostname or "").lower() in ALLOWED_HOSTS


def _headers(accept: str = "application/vnd.github+json") -> dict[str, str]:
    hdrs = {"Accept": accept, "User-Agent": f"TabKeys/{APP_VERSION}"}
    token = os.environ.get("TABKEYS_GH_TOKEN", "").strip()
    if token:
        hdrs["Authorization"] = f"Bearer {token}"
    return hdrs


def check_for_update(current_version: str = APP_VERSION, timeout: float = 8.0) -> dict:
    """Query GitHub latest release and return update info."""
    req = urllib.request.Request(RELEASES_API_URL, headers=_headers())
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read(256 * 1024).decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403, 404):
            return {
                "ok": False,
                "private_or_unavailable": True,
                "error": "Repo may be private — open Releases page in your browser.",
                "page_url": RELEASES_PAGE_URL,
            }
        return {"ok": False, "error": f"GitHub returned HTTP {exc.code}", "page_url": RELEASES_PAGE_URL}
    except Exception as exc:
        return {"ok": False, "error": f"Update check failed: {exc}", "page_url": RELEASES_PAGE_URL}

    tag = str(data.get("tag_name") or "")
    page_url = str(data.get("html_url") or RELEASES_PAGE_URL)
    assets = data.get("assets") or []
    exe_asset = None
    setup_asset = None
    apk_asset = None
    for a in assets:
        name = str(a.get("name") or "").lower()
        if name.endswith(".exe") and "setup" in name:
            setup_asset = {"name": a["name"], "url": a.get("browser_download_url", ""), "digest": a.get("digest", "")}
        elif name.endswith(".exe") and ("legacy" in name or "python" in name):
            exe_asset = {"name": a["name"], "url": a.get("browser_download_url", ""), "digest": a.get("digest", "")}
        elif name.endswith(".exe") and "setup" not in name and exe_asset is None:
            exe_asset = {"name": a["name"], "url": a.get("browser_download_url", ""), "digest": a.get("digest", "")}
        elif name.endswith(".apk"):
            apk_asset = {"name": a["name"], "url": a.get("browser_download_url", ""), "digest": a.get("digest", "")}

    return {
        "ok": True,
        "available": is_newer(tag, current_version),
        "current": current_version,
        "latest": tag.lstrip("v"),
        "tag": tag,
        "page_url": page_url,
        "exe": exe_asset,
        "setup": setup_asset,
        "apk": apk_asset,
    }


def download_verified_asset(
    url: str,
    dest: Path,
    expected_digest: str = "",
    timeout: float = 30.0,
    progress_cb=None,
) -> Path:
    """Download a GitHub release asset over HTTPS with size limit and optional SHA-256 check."""
    if not is_allowed_download_url(url):
        raise ValueError("Blocked non-GitHub or insecure download URL.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{secrets.token_hex(4)}.part")
    req = urllib.request.Request(url, headers=_headers(accept="application/octet-stream"))
    sha = hashlib.sha256()
    total = 0
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp, tmp.open("wb") as fh:
            final_url = resp.geturl()
            if not is_allowed_download_url(final_url):
                raise ValueError("Blocked redirect to untrusted host.")
            try:
                expected_len = int(resp.headers.get("Content-Length") or "0")
            except ValueError:
                expected_len = 0
            while True:
                chunk = resp.read(64 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_DOWNLOAD_BYTES:
                    raise OSError("Update file exceeded 100 MB safety limit.")
                sha.update(chunk)
                fh.write(chunk)
                if progress_cb:
                    progress_cb(total, expected_len)
        if expected_digest.startswith("sha256:"):
            want = expected_digest.split(":", 1)[1].strip().lower()
            got = sha.hexdigest().lower()
            if want and got != want:
                raise OSError("SHA-256 checksum mismatch; update aborted.")
        tmp.replace(dest)
        return dest
    except Exception:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def build_clean_relaunch_env(base_env: dict[str, str] | None = None) -> dict[str, str]:
    """Return a copy of the environment without PyInstaller parent bootstrap vars."""
    env = dict(os.environ if base_env is None else base_env)
    for key in list(env):
        if key == "_MEIPASS2" or key.startswith("_PYI_"):
            del env[key]
    env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    return env


def launch_windows_installer_update(setup_exe: Path) -> None:
    """Launch the verified Inno Setup installer silently to upgrade a --onedir install."""
    import subprocess

    subprocess.Popen(
        [str(setup_exe), "/VERYSILENT", "/CLOSEAPPLICATIONS", "/RESTARTAPPLICATIONS", "/NORESTART"],
        env=build_clean_relaunch_env(),
        creationflags=getattr(subprocess, "DETACHED_PROCESS", 0),
        close_fds=True,
    )


def apply_windows_exe_update(new_exe: Path) -> None:
    """Spawn a detached batch helper to replace running TabKeys.exe and relaunch cleanly."""
    import subprocess

    target = Path(sys.executable).resolve()
    bat = target.parent / f".tabkeys_update_{secrets.token_hex(3)}.bat"
    script = (
        "@echo off\r\n"
        "setlocal\r\n"
        "set \"_MEIPASS2=\"\r\n"
        "set \"PYINSTALLER_RESET_ENVIRONMENT=1\"\r\n"
        "set /a tries=0\r\n"
        ":retry\r\n"
        "set /a tries+=1\r\n"
        "ping -n 2 127.0.0.1 >nul\r\n"
        f'move /y "{new_exe}" "{target}" >nul 2>&1\r\n'
        "if errorlevel 1 (\r\n"
        "  if %tries% lss 10 goto retry\r\n"
        "  goto cleanup\r\n"
        ")\r\n"
        f'start "" "{target}"\r\n'
        ":cleanup\r\n"
        'del "%~f0"\r\n'
    )
    bat.write_text(script, encoding="utf-8")
    subprocess.Popen(
        ["cmd.exe", "/c", str(bat)],
        env=build_clean_relaunch_env(),
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(subprocess, "DETACHED_PROCESS", 0),
        close_fds=True,
    )
