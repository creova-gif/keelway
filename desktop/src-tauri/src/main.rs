// Keelway Desktop — Tauri shell.
//
// Feasibility build (KEEL-PROD-044 Sprint 02). The desktop app is a managed
// window over the SAME local runtime + dev_app_dist the CLI serves — no
// parallel UI, no parallel engine (ADR-0045/0047).
//
// Lifecycle: spawn the Python runtime as a sidecar on an ephemeral loopback
// port with a per-launch KEELWAY_API_TOKEN, wait for /health, then navigate
// the webview to /app?token=<token>. On exit the sidecar is terminated.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use rand::RngCore;
use serde::Serialize;
use std::io::Read;
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Manager;

const HEALTH_TIMEOUT_SECS: u64 = 45;
const HEALTH_POLL_MS: u64 = 250;

struct SidecarState {
    child: Mutex<Option<Child>>,
    port: Mutex<u16>,
    token: Mutex<String>,
}

#[derive(Serialize, Clone)]
struct RuntimeInfo {
    port: u16,
    url: String,
    pid: u32,
}

fn keelway_root() -> PathBuf {
    // Feasibility: repo root is two levels up from desktop/src-tauri.
    // A packaged build resolves the runtime from the bundled resources dir.
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize()
        .expect("keelway repo root must exist next to desktop/")
}

fn find_python() -> String {
    if let Ok(p) = std::env::var("KEELWAY_PYTHON") {
        return p;
    }
    // Prefer the repo venv if present, else system python3.
    for cand in [
        keelway_root().join(".venv/bin/python"),
        keelway_root().join("venv/bin/python"),
    ] {
        if cand.exists() {
            return cand.to_string_lossy().into_owned();
        }
    }
    "python3".to_string()
}

fn pick_port() -> u16 {
    // Bind :0 to get an ephemeral port, then release it for the sidecar.
    let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).expect("bind ephemeral port");
    listener.local_addr().expect("local addr").port()
}

fn random_token() -> String {
    let mut bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut bytes);
    let mut s = String::with_capacity(64);
    for b in bytes {
        s.push_str(&format!("{:02x}", b));
    }
    format!("keelway_{}", s)
}

fn spawn_sidecar(port: u16, token: &str) -> std::io::Result<Child> {
    Command::new(find_python())
        .args([
            "-m",
            "uvicorn",
            "core.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--log-level",
            "warning",
        ])
        .current_dir(keelway_root())
        .env("KEELWAY_API_TOKEN", token)
        .env("KEELWAY_DESKTOP_SIDECAR", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
}

fn wait_healthy(port: u16, token: &str, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    let path = "/health";
    while Instant::now() < deadline {
        if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) {
            let req = format!(
                "GET {} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nAuthorization: Bearer {}\r\nConnection: close\r\n\r\n",
                path, port, token
            );
            use std::io::Write;
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut buf = String::new();
                if stream.read_to_string(&mut buf).is_ok() && buf.contains("200") {
                    return true;
                }
            }
        }
        std::thread::sleep(Duration::from_millis(HEALTH_POLL_MS));
    }
    false
}

fn kill_sidecar(state: &SidecarState) {
    if let Some(mut child) = state.child.lock().unwrap().take() {
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[tauri::command]
fn runtime_info(state: tauri::State<'_, SidecarState>) -> RuntimeInfo {
    let port = *state.port.lock().unwrap();
    let token = state.token.lock().unwrap().clone();
    let pid = state
        .child
        .lock()
        .unwrap()
        .as_ref()
        .map(|c| c.id())
        .unwrap_or(0);
    RuntimeInfo {
        port,
        url: format!("http://127.0.0.1:{}/app?token={}", port, token),
        pid,
    }
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(SidecarState {
            child: Mutex::new(None),
            port: Mutex::new(0),
            token: Mutex::new(String::new()),
        })
        .setup(|app| {
            let state = app.state::<SidecarState>();
            let port = pick_port();
            let token = random_token();
            *state.port.lock().unwrap() = port;
            *state.token.lock().unwrap() = token.clone();

            match spawn_sidecar(port, &token) {
                Ok(child) => {
                    let pid = child.id();
                    *state.child.lock().unwrap() = Some(child);
                    let app_url = format!("http://127.0.0.1:{}/app?token={}", port, token);
                    let healthy = wait_healthy(
                        port,
                        &token,
                        Duration::from_secs(HEALTH_TIMEOUT_SECS),
                    );
                    if !healthy {
                        eprintln!("keelway-desktop: sidecar did not become healthy on :{port}");
                    }
                    if let Some(window) = app.get_webview_window("main") {
                        let url: tauri::Url = app_url.parse().expect("loopback url");
                        let _ = window.navigate(url);
                        let _ = window.set_title(&format!("Keelway — runtime :{port} (pid {pid})"));
                    }
                }
                Err(e) => {
                    eprintln!("keelway-desktop: failed to spawn runtime sidecar: {e}");
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.set_title("Keelway — runtime failed to start");
                    }
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![runtime_info])
        .build(tauri::generate_context!())
        .expect("tauri build");

    // Signal safety net: RunEvent::Exit only fires on graceful shutdown.
    // SIGTERM/SIGINT must also reap the sidecar or it orphans a listening
    // runtime + its token-bearing process env.
    {
        use signal_hook::consts::{SIGINT, SIGTERM};
        use signal_hook::iterator::Signals;
        let handle = app.handle().clone();
        std::thread::spawn(move || {
            if let Ok(mut signals) = Signals::new([SIGTERM, SIGINT]) {
                for _ in signals.forever() {
                    if let Some(state) = handle.try_state::<SidecarState>() {
                        kill_sidecar(&state);
                    }
                    std::process::exit(0);
                }
            }
        });
    }

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<SidecarState>() {
                kill_sidecar(&state);
            }
        }
    });
}
