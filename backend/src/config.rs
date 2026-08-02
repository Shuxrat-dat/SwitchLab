use std::{env, net::SocketAddr};

use anyhow::{Context, Result, bail};

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub bind_addr: SocketAddr,
    pub frontend_origin: String,
    pub session_cookie_secure: bool,
    pub session_ttl_hours: i64,
    pub database_max_connections: u32,
    pub seed_demo_users: bool,
}

impl Config {
    pub fn from_env() -> Result<Self> {
        let database_url = env::var("DATABASE_URL")
            .unwrap_or_else(|_| "postgres://postgres:postgres@localhost:5432/switchyard".into());
        let bind_addr = env::var("BIND_ADDR")
            .unwrap_or_else(|_| "127.0.0.1:8080".into())
            .parse()
            .context("BIND_ADDR must be a valid socket address")?;
        let frontend_origin =
            env::var("FRONTEND_ORIGIN").unwrap_or_else(|_| "http://localhost:5173".into());
        let session_cookie_secure =
            parse_bool("SESSION_COOKIE_SECURE", false).context("invalid cookie configuration")?;
        let session_ttl_hours = parse_number("SESSION_TTL_HOURS", 168_i64)?;
        let database_max_connections = parse_number("DATABASE_MAX_CONNECTIONS", 10_u32)?;
        let seed_demo_users =
            parse_bool("SEED_DEMO_USERS", true).context("invalid demo seed configuration")?;

        if session_ttl_hours <= 0 {
            bail!("SESSION_TTL_HOURS must be greater than zero");
        }
        if database_max_connections == 0 {
            bail!("DATABASE_MAX_CONNECTIONS must be greater than zero");
        }
        validate_origin(&frontend_origin)?;

        Ok(Self {
            database_url,
            bind_addr,
            frontend_origin,
            session_cookie_secure,
            session_ttl_hours,
            database_max_connections,
            seed_demo_users,
        })
    }

    pub fn for_tests(database_url: String) -> Self {
        Self {
            database_url,
            bind_addr: "127.0.0.1:0".parse().expect("valid test bind address"),
            frontend_origin: "http://localhost:5173".into(),
            session_cookie_secure: false,
            session_ttl_hours: 24,
            database_max_connections: 5,
            seed_demo_users: false,
        }
    }
}

fn validate_origin(origin: &str) -> Result<()> {
    let authority = origin
        .strip_prefix("http://")
        .or_else(|| origin.strip_prefix("https://"))
        .ok_or_else(|| anyhow::anyhow!("FRONTEND_ORIGIN must use http or https"))?;
    if authority.is_empty()
        || authority.contains(['/', '?', '#', ',', ' '])
        || origin.parse::<axum::http::HeaderValue>().is_err()
    {
        bail!("FRONTEND_ORIGIN must be an origin without a path, query, or fragment");
    }
    Ok(())
}

fn parse_bool(name: &str, default: bool) -> Result<bool> {
    match env::var(name) {
        Ok(value) => match value.trim().to_ascii_lowercase().as_str() {
            "1" | "true" | "yes" | "on" => Ok(true),
            "0" | "false" | "no" | "off" => Ok(false),
            _ => bail!("{name} must be true or false"),
        },
        Err(env::VarError::NotPresent) => Ok(default),
        Err(error) => Err(error.into()),
    }
}

fn parse_number<T>(name: &str, default: T) -> Result<T>
where
    T: std::str::FromStr,
    T::Err: std::error::Error + Send + Sync + 'static,
{
    match env::var(name) {
        Ok(value) => value
            .parse()
            .with_context(|| format!("{name} must be a valid number")),
        Err(env::VarError::NotPresent) => Ok(default),
        Err(error) => Err(error.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::validate_origin;

    #[test]
    fn frontend_origin_rejects_paths_and_untrusted_schemes() {
        assert!(validate_origin("http://localhost:5173").is_ok());
        assert!(validate_origin("https://shop.switchyard.dev").is_ok());
        assert!(validate_origin("https://shop.switchyard.dev/path").is_err());
        assert!(validate_origin("javascript:alert(1)").is_err());
    }
}
