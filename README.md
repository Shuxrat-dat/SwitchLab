# Switchyard

Магазин механических клавиатур. Backend на Rust (Axum + PostgreSQL), фронт на React + TypeScript.

Можно быстро поднять весь стек через Docker, зайти под демо-аккаунтом, собрать заказ и посмотреть админку.

![Витрина](docs/screenshots/storefront.png)

## Возможности

- каталог: поиск, фильтры, сортировка, пагинация
- карточка товара с вариантами и остатками на складе
- корзина, регистрация, личный кабинет, история заказов
- оформление заказа с проверкой и списанием остатков в одной транзакции
- админка: товары, категории, склад, статусы заказов
- сессии в HttpOnly cookie, пароли через Argon2, CSRF и проверка Origin
- Swagger UI и OpenAPI-схема
- Docker Compose и CI на GitHub Actions

Оплата здесь демо: заказ сразу получает статус `paid`. Реальный платёжный провайдер не подключён.

## Стек

- **API:** Rust, Axum, Tokio, SQLx
- **БД:** PostgreSQL
- **Фронт:** React, TypeScript, Vite, TanStack Query
- **Инфра:** Docker, Nginx, GitHub Actions

## Запуск через Docker

Нужен Docker Desktop.

```powershell
docker compose up --build --wait
```

Откроется:

| Что | Адрес |
| --- | --- |
| Сайт | http://localhost:3000 |
| Health | http://localhost:3000/api/health |
| Swagger | http://localhost:3000/api/docs/ |
| Postgres (с хоста) | `localhost:55432` |

### Демо-аккаунты

| Роль | Email | Пароль |
| --- | --- | --- |
| Покупатель | `demo@switchyard.dev` | `demo12345` |
| Админ | `admin@switchyard.dev` | `admin12345` |

Остановить контейнеры:

```powershell
docker compose down
```

Сбросить базу полностью:

```powershell
docker compose down --volumes
```

## Структура репозитория

```text
backend/     API, миграции, сиды, тесты
frontend/    витрина, админка, e2e
docs/        скриншоты
.github/     CI
```

## Разработка без полной Docker-сборки фронта

Нужны Rust 1.88, Node.js 22+ и Docker (только для Postgres).

1. Поднять базу и скопировать env:

```powershell
docker compose up --detach --wait db
Copy-Item backend\.env.example backend\.env
```

2. Запустить API:

```powershell
cd backend
cargo run
```

3. В другом терминале — фронт:

```powershell
cd frontend
npm install
npm run dev
```

Фронт будет на http://localhost:5173, запросы `/api` уходят на `localhost:8080`.

## Проверки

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

## API коротко

- `/api/categories`, `/api/products` — каталог
- `/api/auth/*` — регистрация и логин
- `/api/me/*` — профиль и заказы
- `/api/checkout` — оформление заказа
- `/api/admin/*` — админка

Полная схема: `/api/openapi.json` или Swagger на `/api/docs/`.

Ошибки приходят так:

```json
{
  "code": "validation_error",
  "message": "One or more fields are invalid",
  "details": {
    "field": "Что не так"
  }
}
```

## Перед деплоем

- `SESSION_COOKIE_SECURE=true`, если сайт на HTTPS
- `SEED_DEMO_USERS=false` вне демо
- свой пароль для Postgres и жёсткий `FRONTEND_ORIGIN`
- вместо demo-checkout — нормальный платёжный провайдер

Список переменных — в [`.env.example`](.env.example).

## Лицензия

[MIT](LICENSE)
