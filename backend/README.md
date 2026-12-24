# Animal Care Backend

REST API на Node.js 20+, Express и PostgreSQL. Каноническая схема — `database/schema.sql`; начальный каталог — `database/seed.sql`.

## Установка и запуск

1. Установите Node.js 20+ и PostgreSQL, создайте пустую базу `animal_care`.
2. Скопируйте `backend/.env.example` в `backend/.env`, задайте `DATABASE_URL` и случайный `JWT_SECRET` минимум 32 байта. Для пустой локальной базы оставьте `DB_AUTO_SETUP=true`.
3. Из корня проекта выполните `npm --prefix backend ci && npm run build && npm --prefix backend start`.
4. При первом старте backend применит схему и добавит недостающие товары. Последующие запуски сохраняют остатки и цены.
5. Проверьте `GET http://localhost:3000/api/health`; если `SERVE_FRONTEND=true`, сайт доступен на `http://localhost:3000/`.

`FRONTEND_ORIGIN` нужен для отдельного локального фронтенда и должен содержать точные origin через запятую. При совместной раздаче фронтенда и API он не требуется. Не добавляйте `.env` или секреты в Git.

## Маршруты

Публичные: `GET /api/health`, `GET /api/categories`, `GET /api/products`, `GET /api/products/:id`, `POST /api/auth/register`, `POST /api/auth/login`.

Сессия хранится в HttpOnly cookie `ac_session`. Проверка доступна через `GET /api/auth/session`, выход через `POST /api/auth/logout`.

Для вошедшего пользователя доступны `GET/PUT /api/profile`, `GET /api/favorites`, `PUT/DELETE /api/favorites/:id`, `GET/POST /api/pets`, `GET /api/cart`, `POST /api/cart/items`, `PATCH/DELETE /api/cart/items/:id`, `POST /api/orders`, `GET /api/orders/my`.

Для администратора: `GET/POST /api/admin/products`, `PATCH /api/admin/products/:id`, `GET/POST /api/admin/categories`, `PATCH /api/admin/categories/:id`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`. Каждая админ-операция сверяет роль с PostgreSQL. Панель в браузере сама по себе не является границей безопасности.

## Контракт каталога

- `GET /api/categories` отдаёт только активные категории с `id`, `name`, `slug`, `description`, `product_count` (число активных товаров).
- `GET /api/products` принимает `q`, `category` (slug), `pet` (`dog`/`cat`), `minPrice`, `maxPrice`, `sort`, `limit`, `offset`.
- Поля товара: `id`, `category_id`, `category_name`, `category_slug`, `sku`, `slug`, `name`, `short_description`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`.
- Цена должна быть больше нуля; остаток — целым числом от нуля; вид товара — `dog`, `cat` или `all`; возраст хранится в месяцах.
- Админские формы категорий используют `name`, `slug`, `description`, `is_active`; товары скрываются через `is_active`, записи физически не удаляются.

## Заказы и ошибки

Статусы из схемы: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`. Разрешены переходы `pending → confirmed|cancelled`, `confirmed → shipped|cancelled`, `shipped → delivered`. `delivered` и `cancelled` — конечные статусы. Отмена до отправки должна вернуть резерв товара на склад в той же транзакции.

Оформление заказа проверяет владельца корзины, активность товаров и категорий, остатки и сохраняет цены в строках заказа. Ошибки API возвращаются в формате `{ "error": { "code": "...", "message": "..." } }`; неожиданные ошибки не раскрывают SQL или секреты.

Пароли хранятся как bcrypt-хеши. JWT действует ограниченное время, но роль администратора каждый раз проверяется по базе. Не устанавливайте `FRONTEND_ORIGIN` в `*` для рабочего окружения.
