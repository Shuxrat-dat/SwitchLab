use anyhow::{Context, Result, anyhow};
use sqlx::{PgPool, postgres::PgPoolOptions};
use uuid::Uuid;

use crate::{config::Config, security::hash_password};

pub async fn connect_and_prepare(config: &Config) -> Result<PgPool> {
    let pool = PgPoolOptions::new()
        .max_connections(config.database_max_connections)
        .connect(&config.database_url)
        .await
        .context("failed to connect to PostgreSQL")?;

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .context("failed to run database migrations")?;

    if config.seed_demo_users {
        seed_demo_users(&pool).await?;
    }
    sqlx::query("DELETE FROM sessions WHERE expires_at <= now()")
        .execute(&pool)
        .await
        .context("failed to remove expired sessions")?;

    Ok(pool)
}

pub async fn seed_demo_users(pool: &PgPool) -> Result<()> {
    let customer_hash = tokio::task::spawn_blocking(|| hash_password("demo12345"))
        .await
        .context("demo customer password hashing task failed")?
        .map_err(|error| anyhow!(error.to_string()))?;
    let admin_hash = tokio::task::spawn_blocking(|| hash_password("admin12345"))
        .await
        .context("demo administrator password hashing task failed")?
        .map_err(|error| anyhow!(error.to_string()))?;

    let mut transaction = pool
        .begin()
        .await
        .context("failed to begin demo user seed transaction")?;

    upsert_demo_user(
        &mut transaction,
        Uuid::parse_str("40000000-0000-4000-8000-000000000001")
            .expect("valid static customer UUID"),
        "Switchyard Demo",
        "demo@switchyard.dev",
        &customer_hash,
        "customer",
    )
    .await?;
    upsert_demo_user(
        &mut transaction,
        Uuid::parse_str("40000000-0000-4000-8000-000000000002").expect("valid static admin UUID"),
        "Switchyard Admin",
        "admin@switchyard.dev",
        &admin_hash,
        "admin",
    )
    .await?;

    transaction
        .commit()
        .await
        .context("failed to commit demo user seed transaction")?;
    Ok(())
}

async fn upsert_demo_user(
    transaction: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: Uuid,
    name: &str,
    email: &str,
    password_hash: &str,
    role: &str,
) -> Result<()> {
    sqlx::query(
        r#"
        INSERT INTO users (id, name, email, password_hash, role)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (email) DO UPDATE
        SET
            name = EXCLUDED.name,
            password_hash = EXCLUDED.password_hash,
            role = EXCLUDED.role
        "#,
    )
    .bind(id)
    .bind(name)
    .bind(email)
    .bind(password_hash)
    .bind(role)
    .execute(&mut **transaction)
    .await
    .context("failed to seed demo user")?;
    Ok(())
}
