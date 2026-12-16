//! Experimental client for the locally configured Nova Server host-mode API.
//! The renderer cannot supply destinations, credentials, or arbitrary routes.
use reqwest::blocking::Client;
use reqwest::redirect::Policy;
use serde_json::Value;
use std::io::Read;
use std::time::Duration;

type Result<T> = std::result::Result<T, &'static str>;
const MAX_BODY: u64 = 1024 * 1024;
const MAX_LOG: usize = 384 * 1024;

#[derive(Clone, Copy)]
pub enum Action { Start, Stop, Restart }
impl Action {
    pub fn parse(value: &str) -> Result<Self> {
        match value {
            "start" => Ok(Self::Start), "stop" => Ok(Self::Stop),
            "restart" => Ok(Self::Restart), _ => Err("Acción no admitida"),
        }
    }
    fn route(self) -> &'static str {
        match self { Self::Start => "/start", Self::Stop => "/stop", Self::Restart => "/restart" }
    }
}
struct Status {
    name: String, running: bool, pid: Option<u64>, exit: Option<i64>, locked: bool,
}
fn name_ok(name: &str) -> bool {
    !name.is_empty() && name.len() <= 48 && name.as_bytes()[0].is_ascii_alphanumeric()
        && name.bytes().all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}
fn parse_status(value: &Value) -> Result<Status> {
    let name = value["instance"].as_str().filter(|s| name_ok(s)).ok_or("Instancia inválida")?;
    let running = value["running"].as_bool().ok_or("Estado inválido")?;
    let pid = value["pid"].as_u64().filter(|n| *n > 0 && *n <= u32::MAX as u64);
    if running != pid.is_some() || (!running && !value["pid"].is_null()) {
        return Err("Estado de proceso inválido");
    }
    let locked = value["external_lock"].as_bool().ok_or("Estado de bloqueo inválido")?;
    let exit = value["exit_code"].as_i64();
    if !value["exit_code"].is_null() && exit.is_none() { return Err("Código de salida inválido"); }
    Ok(Status { name: name.into(), running, pid, exit, locked })
}
fn validate_caps(value: &Value) -> Result<()> {
    let actions = value["actions"].as_array().ok_or("Capacidades inválidas")?;
    if value["mode"] != "host" || value["logs"] != true || value["players"] != false
        || actions.len() != 3 || !["start","stop","restart"].iter().all(|a| actions.iter().any(|v| v.as_str() == Some(*a))) {
        return Err("El servicio no es Nova Host compatible");
    }
    Ok(())
}

pub struct HostClient { client: Client, port: u16, token: String }
impl HostClient {
    pub fn from_env() -> Result<Self> {
        let path = std::env::var_os("NOVA_HOST_ADMIN_TOKEN_FILE").ok_or("Configura Nova Server local y NOVA_HOST_ADMIN_TOKEN_FILE")?;
        let path = std::path::PathBuf::from(path);
        if !path.is_absolute() { return Err("Ruta de credencial local inválida"); }
        let metadata = std::fs::symlink_metadata(&path).map_err(|_|"Credencial local no disponible")?;
        if !metadata.is_file() || metadata.len() > 258 { return Err("Archivo de credencial local inválido"); }
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if metadata.permissions().mode() & 0o077 != 0 { return Err("La credencial local debe ser privada (0600)"); }
        }
        let mut bytes = Vec::new();
        std::fs::File::open(path).map_err(|_|"Credencial local no disponible")?
            .take(259).read_to_end(&mut bytes).map_err(|_|"Credencial local no disponible")?;
        if bytes.len() > 258 { return Err("Archivo de credencial local inválido"); }
        let token = String::from_utf8(bytes).map_err(|_|"Credencial local inválida")?;
        let token = token.trim_end_matches(['\r','\n']).to_owned();
        let port = match std::env::var("NOVA_HOST_ADMIN_PORT") {
            Ok(s) => s.parse::<u16>().map_err(|_|"Puerto de administración inválido")?,
            Err(std::env::VarError::NotPresent) => 8080,
            Err(_) => return Err("Puerto de administración inválido"),
        };
        Self::new(port, token)
    }
    fn new(port: u16, token: String) -> Result<Self> {
        if port < 1024 || !(32..=256).contains(&token.len()) || !token.bytes().all(|b| (33..=126).contains(&b)) {
            return Err("Configuración local inválida");
        }
        let client = Client::builder().no_proxy().redirect(Policy::none())
            .connect_timeout(Duration::from_secs(2)).timeout(Duration::from_secs(40))
            .build().map_err(|_|"No se pudo preparar la conexión")?;
        Ok(Self { client, port, token })
    }
    fn request(&self, route: &'static str, post: bool) -> Result<Value> {
        let url = format!("http://127.0.0.1:{}{}", self.port, route);
        let req = if post { self.client.post(url).body("") } else { self.client.get(url) };
        let req = if post { req } else { req.timeout(Duration::from_secs(4)) };
        let response = req.bearer_auth(&self.token).send().map_err(|_|"Nova Host local no responde")?;
        if response.status().as_u16() == 401 { return Err("Token de administración rechazado"); }
        if !response.status().is_success() { return Err("Operación local rechazada; comprueba el panel"); }
        if response.content_length().is_some_and(|n| n > MAX_BODY) { return Err("Respuesta local demasiado grande"); }
        let mut bytes = Vec::new();
        response.take(MAX_BODY + 1).read_to_end(&mut bytes).map_err(|_|"Respuesta local incompleta")?;
        if bytes.len() as u64 > MAX_BODY { return Err("Respuesta local demasiado grande"); }
        serde_json::from_slice(&bytes).map_err(|_|"Respuesta local inválida")
    }
    fn status(&self) -> Result<Status> { parse_status(&self.request("/status", false)?) }
    fn caps(&self) -> Result<()> { validate_caps(&self.request("/capabilities", false)?) }
    pub fn snapshot(&self) -> Result<Vec<String>> {
        self.caps()?;
        let s = self.status()?;
        let metrics = self.request("/metrics", false).unwrap_or(Value::Null);
        let logs = self.request("/logs", false).unwrap_or(Value::Null);
        let log = logs["text"].as_str().filter(|s| s.len() <= MAX_LOG).unwrap_or("Consola no disponible");
        Ok(vec![s.name, s.running.to_string(), s.pid.map(|n|n.to_string()).unwrap_or_default(),
            s.exit.map(|n|n.to_string()).unwrap_or_default(), s.locked.to_string(),
            metrics["rss_bytes"].as_u64().map(|n|format!("{:.1} MiB",n as f64 / 1048576.0)).unwrap_or_else(||"No disponible".into()),
            metrics["cpu_seconds"].as_f64().filter(|n|n.is_finite() && *n >= 0.0).map(|n|format!("{n:.2} s")).unwrap_or_else(||"No disponible".into()),
            log.into()])
    }
    pub fn operate(&self, action: Action, expected: &str) -> Result<Vec<String>> {
        if !name_ok(expected) { return Err("Instancia inválida"); }
        self.caps()?;
        let s = self.status()?;
        if s.name != expected || s.locked { return Err("La instancia cambió o tiene un bloqueo externo"); }
        if matches!(action, Action::Start) && s.running || matches!(action, Action::Stop | Action::Restart) && !s.running {
            return Err("El estado cambió; actualiza antes de continuar");
        }
        let updated = parse_status(&self.request(action.route(), true)?)?;
        if updated.name != expected { return Err("La instancia cambió; comprueba el panel"); }
        self.snapshot()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn rejects_invalid_response_and_action() {
        assert!(Action::parse("../start").is_err());
        assert!(HostClient::new(80,"a".repeat(32)).is_err());
        assert!(HostClient::new(8080,"a\n".repeat(32)).is_err());
        assert!(validate_caps(&json!({"mode":"generic","actions":["start","stop","restart"],"logs":true,"players":false})).is_err());
        assert!(validate_caps(&json!({"mode":"host","actions":["start","stop","restart"],"logs":true,"players":false})).is_ok());
        assert!(parse_status(&json!({"instance":"../escape","running":false,"pid":null,"external_lock":false,"exit_code":null})).is_err());
        assert!(parse_status(&json!({"instance":"test","running":true,"pid":null,"external_lock":false,"exit_code":null})).is_err());
        let s = parse_status(&json!({"instance":"test","running":true,"pid":12,"external_lock":false,"exit_code":null})).unwrap();
        assert_eq!(s.pid, Some(12));
    }
    #[test]
    fn loopback_does_not_follow_redirect() {
        use std::io::{BufRead, BufReader, Write};
        use std::net::TcpListener;
        let listener = TcpListener::bind(("127.0.0.1",0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
            let mut reader = BufReader::new(&mut stream);
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            assert!(line.starts_with("GET /capabilities HTTP/1.1"));
            let mut authorized = false;
            loop {
                line.clear();
                if reader.read_line(&mut line).unwrap() == 0 || line == "\r\n" {break;}
                if line.trim_end().eq_ignore_ascii_case(&format!("authorization: Bearer {}", "a".repeat(32))) {authorized = true;}
            }
            assert!(authorized);
            stream.write_all(b"HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:1/elsewhere\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
        });
        let client = HostClient::new(port,"a".repeat(32)).unwrap();
        assert_eq!(client.caps(), Err("Operación local rechazada; comprueba el panel"));
        server.join().unwrap();
    }
}
