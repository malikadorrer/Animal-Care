# API-контракт Animal Care

Источник истины для контракта — `backend/server.js` и каноническая схема `database/schema.sql`. Все перечисленные пути имеют префикс `/api`.

## Каталог и публичные маршруты

| Метод и путь | Параметры / доступ | Ответ |
|---|---|---|
| `GET /health` | публичный | `{ status: "ok" }`, если PostgreSQL доступен |
| `GET /categories` | публичный | `{ items: [{ id, name, slug, description, product_count }] }`; только активные категории, счётчик активных товаров |
| `GET /products` | `q`, `category` (slug), `pet` (`dog`/`cat`), `minPrice`, `maxPrice`, `sort`, `limit`, `offset` | `{ items, pagination }`; счётчик — общее число результатов после фильтров, только активные товары активных категорий |
| `GET /products/:id` | ID товара | `{ item }` или `404` |
| `POST /auth/register` | `full_name`, `email`, `password`, optional `phone` | `{ user, token }` |
| `POST /auth/login` | `email`, `password` | `{ user, token }` |

Поля каталога: `id`, `category_id`, `category_name`, `category_slug`, `sku`, `slug`, `name`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`. Все товары в seed имеют пути к локальным файлам внутри `frontend/assets/`.

## Маршруты с Bearer-токеном пользователя

- `GET/POST /pets`; создание принимает `name`, `species` (`dog`/`cat`), optional `breed`, `birth_date`, `sex`, `weight_kg`, `notes`.
- `GET /cart`, `POST /cart/items` (`product_id`, optional `quantity`), `PATCH /cart/items/:id` (`quantity`), `DELETE /cart/items/:id`.
- `POST /orders` (`recipient_name`, `recipient_phone`, `shipping_address`, optional `customer_note`); цена берётся с сервера, остаток списывается транзакционно.
- `GET /orders/my` — заказы и снимки строк заказа для текущего пользователя.

## Администраторские маршруты

Каждый требует Bearer-токен и актуальную роль `admin` из PostgreSQL.

- `GET/POST/PATCH /admin/products` — поля товара из канонической схемы: `category_id`, `sku`, `slug`, `name`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`, `is_active`.
- `GET/POST/PATCH /admin/categories` — `name`, `slug`, `description`, `is_active`.
- `GET /admin/orders`, `PATCH /admin/orders/:id/status`.
- `GET /admin/users`, `PATCH /admin/users/:id/role` (`admin`/`customer`); пароль никогда не возвращается.

Статусы заказа: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`. Переходы: `pending → confirmed|cancelled`, `confirmed → shipped|cancelled`, `shipped → delivered`; `delivered` и `cancelled` конечные.

Ошибки имеют форму `{ "error": { "code": "...", "message": "..." } }`. Ошибки валидации и отсутствующих записей не должны раскрывать внутренние детали PostgreSQL.

## База и запуск

На новой пустой БД выполняйте `database/schema.sql`, затем `database/seed.sql`. Не запускайте файлы из устаревшей папки `database/database/`; они оставлены как комментарии-указатели. Подробности запуска — в `README.md` и `backend/README.md`.
