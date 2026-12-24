# API-контракт Animal Care

Источник истины для контракта — `backend/server.js`, `backend/cart.js`, `backend/profile.js` и каноническая схема `database/schema.sql`. Все перечисленные пути имеют префикс `/api`.

## Каталог и публичные маршруты

| Метод и путь | Параметры / доступ | Ответ |
|---|---|---|
| `GET /health` | публичный | `{ status: "ok" }`, если PostgreSQL доступен |
| `GET /categories` | публичный | `{ items: [{ id, name, slug, description, product_count }] }`; только активные категории, счётчик активных товаров |
| `GET /products` | `q`, `category` (slug), `pet` (`dog`/`cat`), `minPrice`, `maxPrice`, `sort`, `limit`, `offset` | `{ items, pagination }`; счётчик — общее число результатов после фильтров, только активные товары активных категорий |
| `GET /products/:id` | ID товара | `{ item }` или `404` |
| `POST /auth/register` | `full_name`, `email`, `password`, optional `phone` | `{ user }` и HttpOnly cookie `ac_session` |
| `POST /auth/login` | `email`, `password` | `{ user }` и HttpOnly cookie `ac_session` |

Поля каталога: `id`, `category_id`, `category_name`, `category_slug`, `sku`, `slug`, `name`, `short_description`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`. Все товары в seed имеют пути к локальным файлам внутри `frontend/assets/`.

При запросе `GET /auth/session` гость получает `{ user: null }`. Выход через `POST /auth/logout` очищает cookie и возвращает 204.

## Маршруты авторизованного пользователя

- `GET /profile` и `PUT /profile` для имени `full_name`, почты `email`, телефона `phone`, города `city` и фото `avatar_url`.
- `GET /favorites` возвращает `{ ids }`, добавление и удаление через `PUT /favorites/:id` и `DELETE /favorites/:id`.

- `GET/POST /pets`; создание принимает `name`, `species` (`dog`/`cat`), optional `breed`, `birth_date`, `sex`, `weight_kg`, `notes`.
- `GET /cart`, `POST /cart/items` (`product_id`, optional `quantity`), `PATCH /cart/items/:id` (`quantity`), `DELETE /cart/items/:id`.
- `POST /orders` (`recipient_name`, `recipient_phone`, `shipping_address`, optional `customer_note`); цена берётся с сервера, остаток списывается транзакционно.
- `GET /orders/my` — заказы и снимки строк заказа для текущего пользователя.

## Администраторские маршруты

Каждый требует сессию и актуальную роль `admin` из PostgreSQL.

- `GET/POST /admin/products`, `PATCH /admin/products/:id` — поля товара из канонической схемы: `category_id`, `sku`, `slug`, `name`, `short_description`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`, `is_active`.
- `GET/POST /admin/categories`, `PATCH /admin/categories/:id` — `name`, `slug`, `description`, `is_active`.
- `GET /admin/orders`, `PATCH /admin/orders/:id/status`.
- `GET /admin/users`, `PATCH /admin/users/:id/role` (`admin`/`customer`); пароль никогда не возвращается.

Корзина содержит `items`, `total_amount`, `revision`. У каждой позиции есть `available` и `stock_quantity`. Клиент возвращает `revision` при оформлении заказа и при редактировании товара из админки. Если версия изменилась, сервер отвечает 409. Перед повторной отправкой перечитайте данные. Суммы в тенге, без конвертации.

Статусы заказа: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`. Переходы: `pending → confirmed|cancelled`, `confirmed → shipped|cancelled`, `shipped → delivered`; `delivered` и `cancelled` конечные.

Ошибки имеют форму `{ "error": { "code": "...", "message": "..." } }`. Ошибки валидации и отсутствующих записей не должны раскрывать внутренние детали PostgreSQL.

## База и запуск

При `DB_AUTO_SETUP=true` backend автоматически применяет `database/schema.sql` и при `DB_SEED_CATALOG=true` добавляет недостающие позиции без сброса цен и остатков. В остальных окружениях применяйте эти два файла вручную из корня проекта. Инструкция — в `README.md`.
