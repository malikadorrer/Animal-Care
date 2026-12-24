# Заметки по админ API

Админ API реализован в `backend/server.js`; UI находится в `frontend/admin.html`. Каждый маршрут требует сессию и проверяет текущую роль по PostgreSQL. Сохранённая в браузере роль сама по себе не даёт доступа.

## Маршруты

- `GET /api/admin/products` — поиск, категория, активность и постраничная выдача.
- `POST /api/admin/products`, `PATCH /api/admin/products/:id` — создать или изменить товар по каноническим полям схемы.
- `GET/POST /api/admin/categories`, `PATCH /api/admin/categories/:id` — список, создание, описание и включение/отключение категории.
- `GET /api/admin/orders` и `PATCH /api/admin/orders/:id/status` — просмотр и допустимая смена статусов.
- `GET /api/admin/users` и `PATCH /api/admin/users/:id/role` — просмотр без паролей и смена роли.

Для товаров используются `category_id`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`; для категорий — `description` и `is_active`. Статусы заказов: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`.

Схема и тестовые данные находятся в `database/schema.sql` и `database/seed.sql`. В проекте нет отдельной миграции совместимости: новую базу создавайте из корневых файлов схемы и seed.

## Избранное

Список хранится в `favorites`. Покупателю доступны `GET /api/favorites` и `PUT/DELETE /api/favorites/:id` в рамках своего аккаунта.
