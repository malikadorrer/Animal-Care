# Админ API и избранное

Admin API реализовано в `backend/server.js`. Все адреса имеют префикс `/api`; ошибки имеют формат `{ "error": { "code", "message" } }`.

## Админские маршруты

Каждый запрос требует `Authorization: Bearer <token>`. Backend перечитывает роль из PostgreSQL, поэтому смена роли действует и для уже выданного токена.

- `GET /admin/products` — фильтры `q`, `category_id`, `is_active`, `limit`, `offset`; ответ `{ items, pagination }`.
- `POST /admin/products` — создание товара; ответ `{ item }` и HTTP 201.
- `PATCH /admin/products/:id` — частичное изменение товара, включая `is_active`.
- `GET /admin/categories` — категории со счётчиком товаров.
- `POST /admin/categories` и `PATCH /admin/categories/:id` — создание и изменение категории, включая включение/отключение.
- `GET /admin/orders` — поиск `q`, фильтр `status`, `limit`, `offset`; ответ включает контакты и позиции заказа.
- `PATCH /admin/orders/:id/status` — допустимые переходы `created → confirmed|cancelled`, `confirmed → processing|cancelled`, `processing → shipped|cancelled`, `shipped → delivered`.
- `GET /admin/users` — поиск и фильтры `q`, `role`, `limit`, `offset`; пароли не возвращаются.
- `PATCH /admin/users/:id/role` — роль `admin` или `customer`; нельзя снять роль с последнего администратора или с собственной записи.

Товар содержит `name`, `description`, `category_id`, `price`, `stock_quantity`, optional `sku`, `slug`, `target_species`, `min_age_months`, `max_age_months`, `image_url`, `is_active`. Поля `category`, `pet_type` и `stock` из исходной схемы обновляются вместе с `category_id`, `target_species` и `stock_quantity`.

Для категорий добавлен `is_active` через безопасное повторно запускаемое изменение в `database/api-compat.sql`. После обновления этой миграции её нужно применить к существующей базе, если она уже была развёрнута.

## Избранное (вне обязательного объёма)

Избранного нет в согласованном обязательном списке API магазина, поэтому эта функция не реализована и не считается незакрытой задачей. Если команда добавит её в объём проекта отдельно, потребуется согласовать контракт.
