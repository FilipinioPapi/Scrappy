//! Watch parties: Scrappy joins the same parties as the Watch Party website (watch.jjsnas.xyz).
//!
//! - Logging in: the browser does the normal "Log in with Discord". The site then sends a
//!   one-time code back to this computer (127.0.0.1, a port we pick), and we swap it for our own
//!   login. No Discord password or Discord token ever reaches Scrappy.
//! - The page talks to the site's live room itself; this file only does the login, the site's
//!   app API, and "Open in Scrappy" links (scrappy://watchparty/j/<token>) from Discord.

use crate::AppState;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};

pub const DEFAULT_SITE: &str = "https://watch.jjsnas.xyz";
const SCHEME: &str = "scrappy://watchparty/";

/// An "Open in Scrappy" link that arrived before the page was ready to take it.
static PENDING_LINK: Mutex<Option<String>> = Mutex::new(None);
/// Each login attempt gets a number; starting another (or Cancel) stops the older one waiting.
static LOGIN_TRY: AtomicU64 = AtomicU64::new(0);

fn site(state: &AppState) -> String {
    let c = state.cfg();
    let s = c.wp_site.trim().trim_end_matches('/').to_string();
    if s.is_empty() { DEFAULT_SITE.to_string() } else { s }
}

/// What the page needs: are we logged in, as whom, and the login for the live room connection.
#[tauri::command]
pub fn wp_session(state: State<'_, AppState>) -> Value {
    let c = state.cfg();
    json!({
        "site": site(&state),
        "signedIn": !c.wp_sid.is_empty(),
        "sid": c.wp_sid,
        "user": { "id": c.wp_user_id, "name": c.wp_user_name, "avatar": c.wp_avatar },
    })
}

fn random_state() -> String {
    uuid::Uuid::new_v4().simple().to_string()
}

fn open_in_browser(url: &str) {
    #[cfg(windows)]
    {
        // rundll32 opens the default browser without a console window and without cmd's & parsing.
        let _ = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn();
    }
    #[cfg(not(windows))]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

/// The small page the browser shows once the login is handed back to Scrappy.
fn done_page(ok: bool) -> String {
    let (title, text) = if ok {
        ("You're logged in", "Go back to Scrappy. You can close this tab.")
    } else {
        ("That didn't work", "Go back to Scrappy and try again.")
    };
    let body = format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Scrappy</title></head>\
         <body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#120C0C;color:#F6E9E9;\
         font-family:Segoe UI,Inter,sans-serif\"><div style=\"text-align:center\"><h1 style=\"color:#EC282E\">{title}</h1>\
         <p>{text}</p></div></body></html>"
    );
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    )
}

/// Wait (up to 5 minutes) for the browser to come back to 127.0.0.1 with the one-time code.
fn wait_for_code(listener: std::net::TcpListener, want_state: &str, attempt: u64) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let started = Instant::now();
    while started.elapsed() < Duration::from_secs(300) {
        if LOGIN_TRY.load(Ordering::SeqCst) != attempt {
            return Err("cancelled".into());
        }
        match listener.accept() {
            Ok((mut stream, _)) => {
                let _ = stream.set_nonblocking(false);
                let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                let mut buf = [0u8; 4096];
                let n = stream.read(&mut buf).unwrap_or(0);
                let head = String::from_utf8_lossy(&buf[..n]).to_string();
                let path = head.split_whitespace().nth(1).unwrap_or("").to_string();
                if !path.starts_with("/watchparty?") {
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    continue;
                }
                let query = path.splitn(2, '?').nth(1).unwrap_or("");
                let mut code = String::new();
                let mut got_state = String::new();
                for pair in query.split('&') {
                    let mut kv = pair.splitn(2, '=');
                    match (kv.next(), kv.next()) {
                        (Some("code"), Some(v)) => code = v.to_string(),
                        (Some("s"), Some(v)) => got_state = v.to_string(),
                        _ => {}
                    }
                }
                let ok = got_state == want_state && !code.is_empty()
                    && code.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
                let _ = stream.write_all(done_page(ok).as_bytes());
                if ok {
                    return Ok(code);
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(200)),
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("The Discord login took too long. Try again.".into())
}

/// "Log in with Discord": opens the browser and waits for the site to hand the login back.
#[tauri::command]
pub async fn wp_login(app: AppHandle) -> Result<Value, String> {
    let state = app.state::<AppState>();
    let base = site(&state);
    let listener = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| format!("Couldn't start the login: {e}"))?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let want = random_state();
    let attempt = LOGIN_TRY.fetch_add(1, Ordering::SeqCst) + 1;
    open_in_browser(&format!("{base}/login?app={port}&s={want}"));
    let want2 = want.clone();
    let code = tauri::async_runtime::spawn_blocking(move || wait_for_code(listener, &want2, attempt))
        .await
        .map_err(|e| e.to_string())??;
    let res = state
        .http
        .post(format!("{base}/api/app/token"))
        .json(&json!({ "code": code }))
        .send()
        .await
        .map_err(|e| format!("Couldn't reach the watch party site: {e}"))?;
    let ok = res.status().is_success();
    let body: Value = res.json().await.unwrap_or(Value::Null);
    if !ok {
        return Err(body["error"].as_str().unwrap_or("The login didn't finish. Try again.").to_string());
    }
    let sid = body["sid"].as_str().unwrap_or("").to_string();
    if sid.is_empty() {
        return Err("The login didn't finish. Try again.".into());
    }
    {
        let mut c = state.cfg.lock().unwrap();
        c.wp_sid = sid;
        c.wp_user_id = body["user"]["id"].as_str().unwrap_or("").to_string();
        c.wp_user_name = body["user"]["name"].as_str().unwrap_or("").to_string();
        c.wp_avatar = body["user"]["avatar"].as_str().unwrap_or("").to_string();
        c.save(&state.cfg_path)?;
    }
    Ok(wp_session(app.state::<AppState>()))
}

#[tauri::command]
pub fn wp_login_cancel() {
    LOGIN_TRY.fetch_add(1, Ordering::SeqCst);
}

fn forget_login(state: &AppState) {
    let mut c = state.cfg.lock().unwrap();
    c.wp_sid.clear();
    c.wp_user_id.clear();
    c.wp_user_name.clear();
    c.wp_avatar.clear();
    let _ = c.save(&state.cfg_path);
}

#[tauri::command]
pub async fn wp_logout(state: State<'_, AppState>) -> Result<(), String> {
    let sid = state.cfg().wp_sid;
    if !sid.is_empty() {
        let _ = state
            .http
            .post(format!("{}/api/app/logout", site(&state)))
            .bearer_auth(&sid)
            .send()
            .await;
    }
    forget_login(&state);
    Ok(())
}

/// The site's app API (paths under /api/app/ and the party search): JSON in, JSON out.
#[tauri::command]
pub async fn wp_api(state: State<'_, AppState>, method: String, path: String, body: Option<Value>) -> Result<Value, String> {
    let allowed = path.starts_with("/api/app/") || path.starts_with("/api/code") || path.starts_with("/party/")
        || path == "/static/emoji.json";
    if !allowed || path.contains("..") {
        return Err("Not a watch party address.".into());
    }
    let sid = state.cfg().wp_sid;
    if sid.is_empty() {
        return Err("signin".into());
    }
    let url = format!("{}{}", site(&state), path);
    let req = if method.eq_ignore_ascii_case("POST") {
        state.http.post(url).json(&body.unwrap_or(json!({})))
    } else {
        state.http.get(url)
    };
    let res = req
        .bearer_auth(&sid)
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|_| "Can't reach the watch party site right now.".to_string())?;
    let status = res.status();
    let text = res.text().await.unwrap_or_default();
    let data: Value = serde_json::from_str(&text).unwrap_or(Value::Null);
    if status.as_u16() == 401 {
        forget_login(&state);
        return Err("signin".into());
    }
    if !status.is_success() {
        let msg = data["error"].as_str().map(str::to_string).unwrap_or_else(|| {
            if text.trim().is_empty() || text.len() > 200 { format!("The watch party site said no ({status}).") } else { text.trim().to_string() }
        });
        return Err(msg);
    }
    Ok(data)
}

// ---------- "Open in Scrappy" links ----------

/// The private Join token in a scrappy://watchparty/j/<token> link.
pub fn token_in(args: &[String]) -> Option<String> {
    args.iter().find_map(|a| {
        let rest = a.trim().trim_end_matches('/').strip_prefix(SCHEME)?;
        let token = rest.strip_prefix("j/")?;
        let ok = (6..=64).contains(&token.len()) && token.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        ok.then(|| token.to_string())
    })
}

/// A link arrived (Scrappy just started with it, or another start was handed to this one).
pub fn got_link(app: &AppHandle, token: String) {
    *PENDING_LINK.lock().unwrap() = Some(token.clone());
    let _ = app.emit_to("main", "wp-link", token);
}

/// The page asks once it's ready: was Scrappy opened from a Discord link?
#[tauri::command]
pub fn wp_take_link() -> Option<String> {
    PENDING_LINK.lock().unwrap().take()
}

/// Tell Windows that scrappy:// links open this Scrappy (for this Windows user only).
#[cfg(windows)]
pub fn register_scheme() {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};
    let Ok(exe) = std::env::current_exe() else { return };
    let set = |key: &str, name: Option<&str>, value: &str| {
        let key = HSTRING::from(key);
        let name_h = name.map(HSTRING::from);
        let name_p = name_h.as_ref().map(|h| PCWSTR(h.as_ptr())).unwrap_or(PCWSTR::null());
        let wide: Vec<u16> = value.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let _ = RegSetKeyValueW(
                HKEY_CURRENT_USER,
                &key,
                name_p,
                REG_SZ.0,
                Some(wide.as_ptr() as *const _),
                (wide.len() * 2) as u32,
            );
        }
    };
    set(r"Software\Classes\scrappy", None, "URL:Scrappy");
    set(r"Software\Classes\scrappy", Some("URL Protocol"), "");
    set(
        r"Software\Classes\scrappy\shell\open\command",
        None,
        &format!("\"{}\" \"%1\"", exe.display()),
    );
}

#[cfg(not(windows))]
pub fn register_scheme() {}

#[cfg(test)]
mod tests {
    use super::token_in;

    #[test]
    fn finds_the_token() {
        let args = vec!["scrappy.exe".to_string(), "scrappy://watchparty/j/abcDEF_123-x/".to_string()];
        assert_eq!(token_in(&args).as_deref(), Some("abcDEF_123-x"));
    }

    #[test]
    fn ignores_anything_else() {
        assert_eq!(token_in(&["scrappy://watchparty/j/a b".into()]), None);
        assert_eq!(token_in(&["scrappy://other/j/abcdefgh".into()]), None);
        assert_eq!(token_in(&["https://watch.jjsnas.xyz/j/abcdefgh".into()]), None);
        assert_eq!(token_in(&["scrappy://watchparty/j/abc".into()]), None);
    }
}
