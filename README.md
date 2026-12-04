# Animal Care — интернет-магазин для питомцев

Единый магазин товаров для питомцев. Покупатель может просматривать и фильтровать каталог, зарегистрироваться, добавить питомца, управлять корзиной и оформить заказ.

## Что уже есть в проекте

- **Backend:** Node.js + Express + PostgreSQL в `backend/`; маршруты каталога, авторизации, питомцев, корзины и заказов. Инструкция: [`backend/README.md`](backend/README.md).
- **База данных:** основная схема `database/schema.sql`, тестовые данные `database/database/seed.sql`, совместимость с API `database/api-compat.sql`.
- **Frontend:** адаптивная страница `frontend/index.html`, подключённая к `http://localhost:3000/api`; поиск и фильтры, вход/регистрация, профиль питомца, корзина и оформление заказа.
- **Админка:** отдельная страница `frontend/admin.html`, подключённая к API для управления товарами, категориями, заказами и пользователями. Backend проверяет роль администратора для каждого запроса.
- **Контракт и список проверок:** [`docs/api-contract.md`](docs/api-contract.md) и [`docs/testing-checklist.md`](docs/testing-checklist.md).
- **Примечания по админке и избранному:** [`docs/admin-api-questions.md`](docs/admin-api-questions.md). Избранное не входит в обязательный контракт магазина.

Backend и frontend PR #3 и #4 объединены в ветку `integration`.

Панель администратора отделена от магазина и доступна по адресу `frontend/admin.html`. Она загружает записи через API; сервер проверяет Bearer-токен и актуальную роль в PostgreSQL на каждом admin-маршруте. Админское API и основной сценарий магазина проверены на отдельной чистой тестовой PostgreSQL базе; подробные результаты — в чек-листе.

## Локальный запуск

Нужны Node.js 20+ и PostgreSQL. В корне репозитория создайте базу `animal_care`, затем примените схему и данные:

```sh
createdb animal_care
export DATABASE_URL=postgresql://postgres:your_password@localhost:5432/animal_care
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/database/seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/api-compat.sql
```

Создайте `backend/.env` на основе `backend/.env.example`, задайте `DATABASE_URL` и случайный `JWT_SECRET` длиной не менее 32 байт. Не добавляйте `.env` в Git. Запустите API:

```sh
cd backend
npm install
npm run dev
```

API доступен на `http://localhost:3000/api`. Во втором окне терминала из корня репозитория запустите статический frontend:

```sh
python3 -m http.server 5500
```

Откройте `http://localhost:5500/frontend/`. Создайте покупателя через форму регистрации. По умолчанию страница использует API на localhost; при необходимости адрес можно задать в браузере до загрузки страницы: `localStorage.setItem("animalCareApi", "http://localhost:3000/api")`.

## Проверка сценария

1. Зарегистрируйте покупателя и добавьте питомца.
2. Найдите подходящий товар через поиск и фильтры.
3. Добавьте товар в корзину, поменяйте количество и проверьте итог.
4. Заполните адрес и оформите заказ; он должен появиться в профиле.
5. Проверьте неверные данные входа, пустую корзину и нехватку остатка.

Проверка API и интерфейса на локальной тестовой базе выполнялась отдельно. Перед демонстрацией повторите сценарий на чистой базе, применив все три SQL-файла выше.

## Безопасность

Пароли хранятся как bcrypt-хеши; личные маршруты требуют Bearer JWT. Не коммитьте реальные пароли, токены или `.env`.
