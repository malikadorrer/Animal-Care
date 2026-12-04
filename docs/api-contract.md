# API-контракт — фактический backend

Ниже зафиксировано поведение `backend/server.js` из ветки `backend`. Все пути ниже имеют префикс `/api`.

## Маршруты

| Метод | Путь | Вход | Ответ |
|---|---|---|---|
| GET | `/health` | — | `{ status }` |
| GET | `/products` | query: `q`, `category` (slug), `pet` (`dog/cat`), `minPrice`, `maxPrice`, `sort`, `limit`, `offset` | `{ items, pagination }` |
| GET | `/products/:id` | ID товара | `{ item }` |
| POST | `/auth/register` | `full_name`, `email`, `password`, optional `phone` | `{ user, token }` |
| POST | `/auth/login` | `email`, `password` | `{ user, token }` |
| GET | `/pets` | Bearer token | `{ items }` |
| POST | `/pets` | `name`, `species`, optional `breed`, `birth_date`, `sex`, `weight_kg`, `notes` | `{ item }` |
| GET | `/cart` | Bearer token | `{ cart: { id, items, total_amount } }` |
| POST | `/cart/items` | `product_id`, optional `quantity` | `{ cart }` |
| PATCH | `/cart/items/:id` | `quantity` | `{ cart }` |
| DELETE | `/cart/items/:id` | ID позиции | `{ cart }` |
| POST | `/orders` | `recipient_name`, `recipient_phone`, `shipping_address`, optional `customer_note` | `{ order }` (включает `items`) |
| GET | `/orders/my` | Bearer token | `{ items }` — заказы с позициями |
| GET | `/admin/products` | admin Bearer token; `q`, `category_id`, `is_active`, `limit`, `offset` | `{ items, pagination }` |
| POST | `/admin/products` | admin Bearer token; product fields below | `{ item }`, HTTP 201 |
| PATCH | `/admin/products/:id` | admin Bearer token; partial product fields | `{ item }` |
| GET | `/admin/categories` | admin Bearer token | `{ items }` |
| POST | `/admin/categories` | admin Bearer token; `name`, optional `slug`, `is_active` | `{ item }`, HTTP 201 |
| PATCH | `/admin/categories/:id` | admin Bearer token; partial `name`, `slug`, `is_active` | `{ item }` |
| GET | `/admin/orders` | admin Bearer token; `q`, `status`, `limit`, `offset` | `{ items, pagination }`; orders include customer fields and `items` |
| PATCH | `/admin/orders/:id/status` | admin Bearer token; `status` | `{ item }` |
| GET | `/admin/users` | admin Bearer token; `q`, `role`, `limit`, `offset` | `{ items, pagination }`, without password fields |
| PATCH | `/admin/users/:id/role` | admin Bearer token; `role` (`admin` or `customer`) | `{ item }`, without password fields |

## Правила реализации

- Закрытые маршруты используют `Authorization: Bearer <token>`. Сервер берёт владельца корзины, питомцев и заказов из токена.
- Ошибки имеют вид `{ error: { code, message } }`. Важные коды: `VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `PRODUCT_NOT_FOUND`, `CART_EMPTY`, `INSUFFICIENT_STOCK`, `CART_ITEM_NOT_FOUND`.
- При добавлении товара `quantity` прибавляется к уже находящемуся в корзине количеству; PATCH задаёт новое итоговое количество.
- Оформление заказа проходит транзакцией: создаёт заказ и позиции, проверяет/уменьшает остатки и переводит корзину в `converted`.
- Поля и статусы должны совпадать со схемой PostgreSQL: у пользователей сервер возвращает `full_name`, `email`, `phone`, `role`; у корзины есть статус; товар содержит `stock_quantity`, `target_species`, `is_active`; ошибки стандартизированы вложенным `error`.
- Каждый admin-маршрут перечитывает `role` из PostgreSQL: старый JWT не сохраняет административный доступ после смены роли. Допустимые роли — `admin` и `customer`; нельзя снять роль с последнего администратора или с собственной учётной записи.
- Админские операции синхронизируют исходные поля товаров (`category`, `pet_type`, `stock`) с полями backend (`category_id`, `target_species`, `stock_quantity`).
- Товар принимает `name`, `description`, `category_id`, `price`, `stock_quantity`, optional `sku`, `slug`, `target_species` (`dog/cat/bird/all`), `min_age_months`, `max_age_months`, `image_url`, `is_active`. SKU и slug автоматически генерируются, если не переданы.
- Неактивная категория скрывает её товары из публичного каталога, не удаляя записи и связи.
- Переходы статусов: `created → confirmed|cancelled`, `confirmed → processing|cancelled`, `processing → shipped|cancelled`, `shipped → delivered`; `delivered` и `cancelled` — конечные статусы.

## Отличия от прежнего черновика

Используйте `q/category/pet/minPrice/maxPrice`, а не `search/category_id/species/min_price/max_price`; корзина отдаёт `total_amount`, а не `total`; ошибка вложена в `error`; фильтры и поля пользователя соответствуют текущему backend.

## Админка и избранное

Admin-маршруты реализованы в `backend/server.js`. Избранное пока не реализовано; обсуждение его отдельного контракта остаётся в [`admin-api-questions.md`](admin-api-questions.md).
