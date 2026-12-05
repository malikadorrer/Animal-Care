# Animal Care Backend

REST API на Node.js 20+, Express и PostgreSQL. Каноническая схема — `database/schema.sql`; тестовый каталог — `database/seed.sql`. Запускайте эти два файла из корня репозитория именно в таком порядке на пустой базе.

## Установка и запуск

1. Установите Node.js 20+ и PostgreSQL, создайте базу `animal_care`.
2. Из корня примените `database/schema.sql`, затем `database/seed.sql`.
3. В папке `backend/` скопируйте `.env.example` в `.env`, задайте рабочий `DATABASE_URL` и новый `JWT_SECRET` минимум 32 байта.
4. Выполните `npm ci` и `npm run dev`.
5. Проверьте `GET http://localhost:3000/api/health`.

`FRONTEND_ORIGIN` должен перечислять origin фронтенда через запятую. В примере указаны локальные адреса для разработки; в окружении развёртывания укажите только домен сайта. Не добавляйте `.env` или секреты в Git.

## Маршруты

Публичные: `GET /api/health`, `GET /api/categories`, `GET /api/products`, `GET /api/products/:id`, `POST /api/auth/register`, `POST /api/auth/login`.

Для вошедшего пользователя с Bearer-токеном: `GET/POST /api/pets`, `GET /api/cart`, `POST /api/cart/items`, `PATCH/DELETE /api/cart/items/:id`, `POST /api/orders`, `GET /api/orders/my`.

Для администратора: `GET/POST/PATCH /api/admin/products`, `GET/POST/PATCH /api/admin/categories`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`. Каждая админ-операция сверяет роль с PostgreSQL. Панель в браузере сама по себе не является границей безопасности.

## Контракт каталога

- `GET /api/categories` отдаёт только активные категории с `id`, `name`, `slug`, `description`, `product_count` (число активных товаров).
- `GET /api/products` принимает `q`, `category` (slug), `pet` (`dog`/`cat`), `minPrice`, `maxPrice`, `sort`, `limit`, `offset`.
- Поля товара: `id`, `category_id`, `category_name`, `category_slug`, `sku`, `slug`, `name`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`.
- Цена должна быть больше нуля; остаток — целым числом от нуля; вид товара — `dog`, `cat` или `all`; возраст хранится в месяцах.
- Админские формы категорий используют `name`, `slug`, `description`, `is_active`; товары скрываются через `is_active`, записи физически не удаляются.

## Заказы и ошибки

Статусы из схемы: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`. Разрешены переходы `pending → confirmed|cancelled`, `confirmed → shipped|cancelled`, `shipped → delivered`. `delivered` и `cancelled` — конечные статусы. Отмена до отправки должна вернуть резерв товара на склад в той же транзакции.

Оформление заказа проверяет владельца корзины, активность товаров и категорий, остатки и сохраняет цены в строках заказа. Ошибки API возвращаются в формате `{ "error": { "code": "...", "message": "..." } }`; неожиданные ошибки не раскрывают SQL или секреты.

Пароли хранятся как bcrypt-хеши. JWT действует ограниченное время, но роль администратора каждый раз проверяется по базе. Не устанавливайте `FRONTEND_ORIGIN` в `*` для рабочего окружения.
