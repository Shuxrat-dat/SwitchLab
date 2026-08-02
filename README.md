# Switchyard

Интернет-магазин механических клавиатур. Backend на Rust (Axum + PostgreSQL), витрина на React. Сделал как портфолио-проект: не просто CRUD, а нормальный поток покупки, сессии, админка и тесты.

![Витрина Switchyard](docs/screenshots/storefront.png)

## Что внутри

- каталог с поиском, фильтрами, сортировкой и пагинацией
- карточка товара с вариантами и остатками
- корзина, регистрация, личный кабинет и история заказов
- checkout с атомарным списанием склада в PostgreSQL
- админка: товары, категории, остатки, статусы заказов
- сессии в HttpOnly cookie, Argon2, CSRF, проверка Origin
- OpenAPI + Swagger UI
- Docker Compose и CI в GitHub Actions

Оплата демо-режимная: заказ сразу помечается как `paid`, внешние платёжные ключи не нужны.

## Стек

| Часть | Технологии |
| --- | --- |
| API | Rust, Axum, Tokio, SQLx |
| БД | PostgreSQL |
| Frontend | React, TypeScript, Vite, TanStack Query |
| Инфра | Docker, Nginx, GitHub Actions |

## Быстрый запуск

Нужен Docker Desktop.

```powershell
git clone https://github.com/YOUR_GITHUB/switchyard.git
cd switchyard
docker compose up --build --wait
```

После старта:

- сайт: http://localhost:3000
- health: http://localhost:3000/api/health
- swagger: http://localhost:3000/api/docs/
- postgres с хоста: `localhost:55432`

Демо-аккаунты:

| Роль | Email | Пароль |
| --- | --- | --- |
| Покупатель | `demo@switchyard.dev` | `demo12345` |
| Админ | `admin@switchyard.dev` | `admin12345` |

Остановить:

```powershell
docker compose down
```

Если нужно сбросить базу вместе с остатками:

```powershell
docker compose down --volumes
```

## Структура

```text
backend/     API, миграции, seed, тесты
frontend/    React-витрина и e2e
docs/        скриншоты
.github/     CI
```

## Локальная разработка

Понадобятся Rust 1.88, Node.js 22+ и Docker.

База:

```powershell
docker compose up --detach --wait db
Copy-Item backend\.env.example backend\.env
```

API:

```powershell
cd backend
cargo run
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

Vite поднимается на http://localhost:5173 и проксирует `/api` на `localhost:8080`.

## Тесты

Backend:

```powershell
cd backend
cargo fmt --all -- --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features

$env:DATABASE_URL = "postgres://switchyard:switchyard@localhost:55432/switchyard"
cargo test --test api -- --ignored
```

Frontend:

```powershell
cd frontend
npm run typecheck
npm run lint
npm run test
npm run build

$env:E2E_BASE_URL = "http://localhost:3000"
npm run test:e2e
```

## API

Основные группы маршрутов:

- `/api/categories`, `/api/products` — каталог
- `/api/auth/*` — регистрация, логин, сессия
- `/api/me/*` — профиль и заказы
- `/api/checkout` — оформление заказа
- `/api/admin/*` — админские операции

Полная схема: `/api/openapi.json`.

Ошибки приходят в одном формате:

```json
{
  "code": "validation_error",
  "message": "One or more fields are invalid",
  "details": {
    "field": "Что именно не так"
  }
}
```

## На будущее / перед продом

- поставить `SESSION_COOKIE_SECURE=true` за HTTPS
- выключить `SEED_DEMO_USERS` вне демо
- сменить пароль базы и ограничить `FRONTEND_ORIGIN`
- заменить demo-checkout на нормальный платёжный провайдер

Переменные окружения лежат в [`.env.example`](.env.example).

## Лицензия

[MIT](LICENSE)
