# Animal Care API

REST API магазина на Node.js, Express и PostgreSQL. Каталог читает товары и категории из общей схемы базы данных.

## Запуск локально

Сначала объедините PR базы данных (#1), чтобы в общей ветке были актуальные `database/schema.sql` и `database/seed.sql`. Старый `backend/database/schema.sql` и `database/api-compat.sql` не запускайте: они несовместимы с новой схемой.

Из корня репозитория создайте/заполните базу:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/seed.sql
```

Затем в каталоге `backend` скопируйте `.env.example` в `.env`, задайте параметры PostgreSQL и случайный `JWT_SECRET` длиной не менее 32 байт. Секрет не добавляйте в Git. Запустите:

```sh
npm install
npm run dev
```

Проверка соединения: `GET http://localhost:3000/api/health`.

## API каталога

Все категории и товары возвращаются из PostgreSQL. Поля товара: `id`, `category_id`, `category_name`, `category_slug`, `sku`, `slug`, `name`, `description`, `price`, `stock_quantity`, `target_species`, `min_age_months`, `max_age_months`, `image_url`.

- `GET /api/categories` — активные категории с `id`, `name`, `slug`, `description`, `product_count`.
- `GET /api/products?q=&category=&pet=&minPrice=&maxPrice=&sort=&limit=&offset=` — поиск и фильтры; категория задаётся slug, питомец — `dog` или `cat`; сортировка: `price_asc`, `price_desc`, `name`.
- `GET /api/products/:id` — подробности активного товара.

## Остальные маршруты

Публичные:

- `POST /api/auth/register` — `full_name`, `email`, `password`, необязательное `phone`.
- `POST /api/auth/login` — `email`, `password`.

Личные маршруты требуют `Authorization: Bearer <token>`:

- `GET/POST /api/pets` — профиль питомца (species: dog/cat; поля birth_date, sex, weight_kg и др.).
- `GET /api/cart`, `POST /api/cart/items` — просмотр/добавление позиции (`product_id`, необязательное `quantity`).
- `PATCH /api/cart/items/:id` — задать новое количество; `DELETE /api/cart/items/:id` — удалить позицию.
- `POST /api/orders` — `recipient_name`, `recipient_phone`, `shipping_address`, необязательное `customer_note`.
- `GET /api/orders/my` — заказы текущего покупателя.

При добавлении в корзину, изменении количества и оформлении сервер проверяет остаток и владельца. Оформление создаёт заказ и snapshot-строки, списывает остаток и переводит корзину в `converted` в одной транзакции PostgreSQL. Ошибки возвращаются как `{ "error": { "code": "...", "message": "..." } }`; пароль хранится только как bcrypt-хеш.

## Статус проверки

Синтаксис backend проверяется командой `node --check server.js`. Полный сценарий с PostgreSQL нужно выполнить после объединения PR базы данных и настройки локального `.env`: вход, добавление товара, изменение количества, оформление заказа, пустая корзина, неверный товар и недостаточный остаток.
