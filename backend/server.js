require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');
const { randomUUID } = require('crypto');
const path = require('path');

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in backend/.env.');
const app = express();
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32 || jwtSecret.startsWith('CHANGE_ME')) throw new Error('Set a random JWT_SECRET of at least 32 bytes in backend/.env.');
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');

const { ApiError, fail, text, optionalText, idValue, decimal, nullableInteger,
  pageArgs, booleanQuery, phoneValue, imageValue, fieldsOnly } = require('./validation');
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const userView = (u) => ({ id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, role: u.role, created_at: u.created_at });
const tokenFor = (u) => jwt.sign({ role: u.role }, jwtSecret, { subject: String(u.id), expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: {
  imgSrc: ["'self'", "https:", "data:"], upgradeInsecureRequests: null
} } }));
const cookieOptions = req => ({ httpOnly: true, secure: req.secure, sameSite: 'lax', path: '/' });

const localOrigins = process.env.NODE_ENV === 'production' ? '' :
  'http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501';
const allowedOrigins = (process.env.FRONTEND_ORIGIN || localOrigins)
  .split(',').map((origin) => origin.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && !['GET','HEAD'].includes(req.method) &&
      origin !== req.protocol + '://' + req.get('host') && !allowedOrigins.includes(origin)) {
    return res.status(403).json({ error: { message: 'Источник запроса запрещён.' } });
  }
  next();
});
app.use(cors({ credentials: true, origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)) }));
app.use(express.json({ limit: '100kb' }));

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.body === undefined) req.body = {};
  if (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
    fail(400, 'INVALID_BODY', 'Ожидается объект с полями формы.');
  }
  next();
});
app.post('/api/auth/logout', (req, res) => res.clearCookie('ac_session', cookieOptions(req)).sendStatus(204));
require('./deployment')(app);

const authAttemptBuckets = new Map();
const authAttemptWindowMs = 15 * 60 * 1000;
const authAttemptLimit = (req, res, next) => {
  const now = Date.now();
  const key = `${req.ip}:${req.path}`;
  let bucket = authAttemptBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + authAttemptWindowMs };
    authAttemptBuckets.set(key, bucket);
  }
  if (bucket.count >= 10) {
    res.set('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Слишком много попыток. Повтори позже.' } });
  }
  bucket.count += 1;
  if (authAttemptBuckets.size > 10000) {
    for (const [bucketKey, value] of authAttemptBuckets) if (value.resetAt <= now) authAttemptBuckets.delete(bucketKey);
    while (authAttemptBuckets.size > 10000) authAttemptBuckets.delete(authAttemptBuckets.keys().next().value);
  }
  next();
};
const clearAuthAttempts = (req) => authAttemptBuckets.delete(`${req.ip}:${req.path}`);

function currentSession(req) {
  const match = (req.get('cookie') || '').match(/(?:^|; *)ac_session=([^;]+)/) || (req.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    const payload = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'] });
    return { id: idValue(payload.sub) };
  } catch {
    return null;
  }
}

app.get('/api/auth/session', route(async (req, res) => {
  const session = currentSession(req);
  if (!session) return res.json({ user: null });
  const { rows } = await pool.query('SELECT id,full_name,email,phone,city,avatar_url,role FROM users WHERE id=$1', [session.id]);
  res.json({ user: rows[0] || null });
}));

const auth = route(async (req, res, next) => {
  req.user = currentSession(req);
  if (!req.user) fail(401, 'AUTH_REQUIRED', 'Войдите в аккаунт, чтобы продолжить.');
  next();
});

// Re-read the role from PostgreSQL for every privileged request. A JWT can stay
// valid after a role change, so the role embedded in the token is not enough.
const requireAdmin = route(async (req, res, next) => {
  const result = await pool.query('SELECT role FROM users WHERE id=$1', [req.user.id]);
  if (!result.rowCount) fail(401, 'AUTH_REQUIRED', 'Аккаунт не найден. Войдите снова.');
  req.user.role = result.rows[0].role;
  if (req.user.role !== 'admin') fail(403, 'ADMIN_REQUIRED', 'Для этого действия нужны права администратора.');
  next();
});

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const positiveNumber = (value, field) => decimal(value, field, { min: 0.01 });
const slugValue = (value, fallback) => {
  const cleaned = (value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return (cleaned || fallback).slice(0, 80);
};
const uniqueSlug = (value, fallback) => slugValue(value, fallback).slice(0, 68) + '-' + randomUUID().slice(0, 8);
const productFields = `p.id,p.category_id,c.name AS category_name,c.slug AS category_slug,p.sku,p.slug,p.name,p.short_description,p.description,p.price,p.stock_quantity,p.target_species,p.min_age_months,p.max_age_months,p.image_url,p.is_active,p.created_at,p.updated_at,p.xmin::text AS revision`;
const orderStatuses = new Set(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']);
const orderTransitions = {
  pending: new Set(['confirmed', 'cancelled']),
  confirmed: new Set(['shipped', 'cancelled']),
  shipped: new Set(['delivered']),
  delivered: new Set(),
  cancelled: new Set()
};


// Render checks liveness frequently. Let an idle Neon compute sleep between requests.
app.get('/api/live', (req, res) => res.json({ status: 'ok' }));
app.get('/api/health', route(async (req, res) => {
  await pool.query('SELECT 1');
  res.set('Cache-Control', 'no-store').json({
    status: 'ok',
    version: process.env.RENDER_GIT_COMMIT?.slice(0, 7) || 'local'
  });
}));

app.get('/api/categories', route(async (req, res) => {
  const result = await pool.query(
    `SELECT c.id,c.name,c.slug,c.description,count(p.id)::int AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id=c.id AND p.is_active=true
      WHERE c.is_active=true
      GROUP BY c.id
      ORDER BY c.name,c.id`
  );
  res.json({ items: result.rows });
}));

app.get('/api/products', route(async (req, res) => {
  const q = req.query.q ? text(String(req.query.q), 'q', 100) : null;
  const category = req.query.category ? text(String(req.query.category), 'category', 80) : null;
  const pet = req.query.pet ? String(req.query.pet) : null;
  if (pet && !['dog', 'cat'].includes(pet)) fail(400, 'VALIDATION_ERROR', 'pet должен быть dog или cat.');
  const minPrice = req.query.minPrice == null ? null : decimal(req.query.minPrice, 'Минимальная цена');
  const maxPrice = req.query.maxPrice == null ? null : decimal(req.query.maxPrice, 'Максимальная цена');
  if (maxPrice != null && minPrice > maxPrice) fail(400, 'VALIDATION_ERROR', 'Некорректная цена.');
  const { limit, offset } = pageArgs(req.query);
  const sortOptions = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', name: 'p.name ASC' };
  const sort = req.query.sort == null ? 'p.id DESC' : (hasOwn(sortOptions, req.query.sort) ? sortOptions[req.query.sort] + ',p.id' : null);
  if (!sort) fail(400, 'VALIDATION_ERROR', 'Неизвестный вариант сортировки.');
  const result = await pool.query(
    "SELECT p.id,p.category_id,c.name AS category_name,c.slug AS category_slug,p.sku,p.slug,p.name,p.short_description,p.description,p.price,p.stock_quantity,p.target_species,p.min_age_months,p.max_age_months,p.image_url,count(*) OVER()::int AS total_count FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active=true AND c.is_active=true AND ($1::text IS NULL OR p.name ILIKE '%'||$1||'%' OR p.short_description ILIKE '%'||$1||'%' OR c.name ILIKE '%'||$1||'%' OR p.description ILIKE '%'||$1||'%') AND ($2::text IS NULL OR c.slug=$2) AND ($3::text IS NULL OR p.target_species IN ($3,'all')) AND ($4::numeric IS NULL OR p.price >= $4) AND ($5::numeric IS NULL OR p.price <= $5) ORDER BY " + sort + " LIMIT $6 OFFSET $7",
    [q, category, pet, minPrice, maxPrice, limit, offset]
  );
  res.json({ items: result.rows.map(({ total_count, ...item }) => item), pagination: { limit, offset, count: result.rows[0]?.total_count || 0 } });
}));
app.get('/api/products/:id', route(async (req, res) => {
  const result = await pool.query(
    "SELECT p.id,p.category_id,c.name AS category_name,c.slug AS category_slug,p.sku,p.slug,p.name,p.short_description,p.description,p.price,p.stock_quantity,p.target_species,p.min_age_months,p.max_age_months,p.image_url FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=$1 AND p.is_active=true AND c.is_active=true",
    [idValue(req.params.id)]
  );
  if (!result.rowCount) fail(404, 'PRODUCT_NOT_FOUND', 'Товар не найден.');
  res.json({ item: result.rows[0] });
}));

app.post('/api/auth/register', authAttemptLimit, route(async (req, res) => {
  const fullName = text(req.body.full_name, 'Имя', 120);
  const email = text(req.body.email, 'email', 254).toLowerCase();
  const password = req.body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'VALIDATION_ERROR', 'Укажите корректный email.');
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) fail(400, 'VALIDATION_ERROR', 'Пароль должен быть длиной от 8 символов и не более 72 байт.');
  const phone = phoneValue(req.body.phone);
  const hash = await bcrypt.hash(password, 12);
  const result = await pool.query("INSERT INTO users (email,password_hash,full_name,phone) VALUES ($1,$2,$3,$4) RETURNING id,email,full_name,phone,role,created_at", [email, hash, fullName, phone]);
  const user = result.rows[0];
  clearAuthAttempts(req);
  res.cookie('ac_session', tokenFor(user), cookieOptions(req));
  res.status(201).json({ user: userView(user) });
}));
app.post('/api/auth/login', authAttemptLimit, route(async (req, res) => {
  const email = text(req.body.email, 'email', 254).toLowerCase();
  const password = req.body.password;
  if (typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) fail(400, 'VALIDATION_ERROR', 'Введите пароль.');
  const result = await pool.query('SELECT id,email,password_hash,full_name,phone,role,created_at FROM users WHERE email=$1', [email]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) fail(401, 'INVALID_CREDENTIALS', 'Неверный email или пароль.');
  clearAuthAttempts(req);
  res.cookie('ac_session', tokenFor(user), cookieOptions(req));
  res.json({ user: userView(user) });
}));

require('./profile')(app, { pool, auth, route, text, fail, idValue });
app.get('/api/pets', auth, route(async (req, res) => {
  const result = await pool.query('SELECT id,user_id,name,species,breed,birth_date,sex,weight_kg,notes,created_at FROM pets WHERE user_id=$1 ORDER BY created_at DESC,id DESC', [req.user.id]);
  res.json({ items: result.rows });
}));
app.post('/api/pets', auth, route(async (req, res) => {
  const name = text(req.body.name, 'Название', 100);
  const species = req.body.species;
  if (!['dog', 'cat'].includes(species)) fail(400, 'VALIDATION_ERROR', 'species должен быть dog или cat.');
  const sex = req.body.sex || null;
  if (sex && !['female', 'male', 'unknown'].includes(sex)) fail(400, 'VALIDATION_ERROR', 'Некорректное значение sex.');
  const weight = req.body.weight_kg == null || req.body.weight_kg === '' ? null : positiveNumber(req.body.weight_kg, 'weight_kg');
  if (weight != null && weight > 9999.99) fail(400, 'VALIDATION_ERROR', 'Вес не может превышать 9999,99.');
  const birthDate = req.body.birth_date ? text(req.body.birth_date, 'birth_date', 10) : null;
  const parsedBirthDate = birthDate ? new Date(`${birthDate}T00:00:00Z`) : null;
  if (birthDate && (birthDate.startsWith('0000') || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || Number.isNaN(parsedBirthDate.getTime()) || parsedBirthDate.toISOString().slice(0, 10) !== birthDate)) fail(400, 'VALIDATION_ERROR', 'Проверьте дату рождения.');
  if (birthDate && birthDate > new Date().toISOString().slice(0, 10)) fail(400, 'VALIDATION_ERROR', 'Дата рождения не может быть в будущем.');
  const result = await pool.query('INSERT INTO pets (user_id,name,species,breed,birth_date,sex,weight_kg,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,user_id,name,species,breed,birth_date,sex,weight_kg,notes,created_at', [req.user.id, name, species, req.body.breed ? text(req.body.breed,'breed',100) : null, birthDate, sex, weight, req.body.notes ? text(req.body.notes,'notes',1000) : null]);
  res.status(201).json({ item: result.rows[0] });
}));

require('./cart')(app, { auth, route });

// Admin API. Every route checks the current database role, not only the JWT.
app.get('/api/admin/products', auth, requireAdmin, route(async (req, res) => {
  const q = req.query.q ? text(String(req.query.q), 'q', 100) : null;
  const categoryId = req.query.category_id == null ? null : idValue(req.query.category_id);
  const isActive = booleanQuery(req.query.is_active, 'is_active');
  const { limit, offset } = pageArgs(req.query);
  const result = await pool.query(
    `SELECT ${productFields},count(*) OVER()::int AS total_count
       FROM products p JOIN categories c ON c.id=p.category_id
      WHERE ($1::text IS NULL OR p.name ILIKE '%'||$1||'%' OR p.sku ILIKE '%'||$1||'%')
        AND ($2::bigint IS NULL OR p.category_id=$2)
        AND ($3::boolean IS NULL OR p.is_active=$3)
      ORDER BY p.updated_at DESC,p.id DESC LIMIT $4 OFFSET $5`,
    [q, categoryId, isActive, limit, offset]
  );
  res.json({ items: result.rows.map(({ total_count, ...item }) => item), pagination: { limit, offset, count: result.rows[0]?.total_count || 0 } });
}));

app.post('/api/admin/products', auth, requireAdmin, route(async (req, res) => {
  const name = text(req.body.name, 'Название', 200);
  const description = optionalText(req.body.description, 'description', 5000) ?? '';
  const categoryId = idValue(req.body.category_id);
  const categoryResult = await pool.query('SELECT id,name FROM categories WHERE id=$1 AND is_active=true', [categoryId]);
  if (!categoryResult.rowCount) fail(404, 'CATEGORY_NOT_FOUND', 'Активная категория не найдена.');
  const categoryName = categoryResult.rows[0].name;
  const sku = optionalText(req.body.sku, 'sku', 120) || 'AC-' + randomUUID().slice(0, 8).toUpperCase();
  const slug = hasOwn(req.body, 'slug') ? slugValue(text(req.body.slug, 'slug', 120), 'product-' + randomUUID().slice(0, 8)) : uniqueSlug(name, 'product');
  const price = positiveNumber(req.body.price, 'Цена');
  const stock = nullableInteger(req.body.stock_quantity, 'stock_quantity');
  if (stock == null) fail(400, 'VALIDATION_ERROR', 'Укажите остаток stock_quantity.');
  const targetSpecies = req.body.target_species == null ? 'all' : text(req.body.target_species, 'target_species', 50);
  if (!['dog', 'cat', 'all'].includes(targetSpecies)) fail(400, 'VALIDATION_ERROR', 'target_species должен быть dog, cat или all.');
  const minAge = nullableInteger(req.body.min_age_months, 'min_age_months') ?? 0;
  const maxAge = nullableInteger(req.body.max_age_months, 'max_age_months');
  if (minAge != null && maxAge != null && minAge > maxAge) fail(400, 'VALIDATION_ERROR', 'Минимальный возраст не может превышать максимальный.');
  const imageUrl = imageValue(req.body.image_url) ?? '';
  const shortDescription = optionalText(req.body.short_description, 'Краткое описание', 300) ?? '';
  const isActive = req.body.is_active == null ? true : req.body.is_active;
  if (typeof isActive !== 'boolean') fail(400, 'VALIDATION_ERROR', 'is_active должно быть true или false.');
  const result = await pool.query(
    `INSERT INTO products (category_id,sku,slug,name,description,price,stock_quantity,target_species,min_age_months,max_age_months,image_url,is_active,short_description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING id,category_id,sku,slug,name,description,price,stock_quantity,target_species,min_age_months,max_age_months,image_url,is_active,created_at,updated_at,short_description,xmin::text AS revision`,
    [categoryId, sku, slug, name, description, price, stock, targetSpecies, minAge, maxAge, imageUrl, isActive, shortDescription]
  );
  res.status(201).json({ item: { ...result.rows[0], category_name: categoryName } });
}));

app.patch('/api/admin/products/:id', auth, requireAdmin, route(async (req, res) => {
  const id = idValue(req.params.id);
  const currentResult = await pool.query(`SELECT ${productFields} FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=$1`, [id]);
  if (!currentResult.rowCount) fail(404, 'PRODUCT_NOT_FOUND', 'Товар не найден.');
  const current = currentResult.rows[0];
  fieldsOnly(req.body, ['name','description','short_description','category_id','sku','slug','price',
    'stock_quantity','target_species','min_age_months','max_age_months','image_url','is_active','revision']);
  const changed = () => fail(409, 'PRODUCT_CHANGED', 'Данные товара изменились. Закройте форму и откройте товар заново.');
  if (hasOwn(req.body, 'revision') && req.body.revision !== current.revision) changed();
  const has = (key) => Object.prototype.hasOwnProperty.call(req.body, key);
  const name = has('name') ? text(req.body.name, 'Название', 200) : current.name;
  const description = has('description') ? (optionalText(req.body.description, 'description', 5000) ?? '') : current.description;
  const categoryId = has('category_id') ? idValue(req.body.category_id) : String(current.category_id);
  const categoryResult = await pool.query('SELECT id,name,is_active FROM categories WHERE id=$1', [categoryId]);
  if (!categoryResult.rowCount) fail(404, 'CATEGORY_NOT_FOUND', 'Категория не найдена.');
  const categoryName = categoryResult.rows[0].name;
  if (!categoryResult.rows[0].is_active && String(current.category_id) !== categoryId) fail(409, 'CATEGORY_INACTIVE', 'Нельзя переместить товар в неактивную категорию.');
  const sku = has('sku') ? text(req.body.sku, 'sku', 120) : current.sku;
  const slug = has('slug') ? slugValue(text(req.body.slug, 'slug', 120), 'product-' + id) : current.slug;
  const price = has('price') ? positiveNumber(req.body.price, 'Цена') : Number(current.price);
  const stock = has('stock_quantity') ? nullableInteger(req.body.stock_quantity, 'stock_quantity') : current.stock_quantity;
  if (stock == null) fail(400, 'VALIDATION_ERROR', 'Укажите целый неотрицательный остаток.');
  const targetSpecies = has('target_species') ? text(req.body.target_species, 'target_species', 50) : current.target_species;
  if (!['dog', 'cat', 'all'].includes(targetSpecies)) fail(400, 'VALIDATION_ERROR', 'target_species должен быть dog, cat или all.');
  const minAge = has('min_age_months') ? (nullableInteger(req.body.min_age_months, 'min_age_months') ?? 0) : current.min_age_months;
  const maxAge = has('max_age_months') ? nullableInteger(req.body.max_age_months, 'max_age_months') : current.max_age_months;
  if (minAge != null && maxAge != null && minAge > maxAge) fail(400, 'VALIDATION_ERROR', 'Минимальный возраст не может превышать максимальный.');
  const imageUrl = has('image_url') ? (imageValue(req.body.image_url) ?? '') : current.image_url;
  const shortDescription = has('short_description')
    ? (optionalText(req.body.short_description, 'Краткое описание', 300) ?? '') : current.short_description;
  const isActive = has('is_active') ? req.body.is_active : current.is_active;
  if (typeof isActive !== 'boolean') fail(400, 'VALIDATION_ERROR', 'is_active должно быть true или false.');
  const result = await pool.query(
    `UPDATE products SET category_id=$1,sku=$2,slug=$3,name=$4,description=$5,price=$6,
       stock_quantity=$7,target_species=$8,min_age_months=$9,max_age_months=$10,
       image_url=$11,is_active=$12,short_description=$14,updated_at=now()
     WHERE id=$13 AND xmin::text=$15
     RETURNING id,category_id,sku,slug,name,description,price,stock_quantity,target_species,min_age_months,max_age_months,image_url,is_active,created_at,updated_at,short_description,xmin::text AS revision`,
    [categoryId, sku, slug, name, description, price, stock, targetSpecies, minAge, maxAge, imageUrl, isActive, id, shortDescription, current.revision]
  );
  if (!result.rowCount) changed();
  res.json({ item: { ...result.rows[0], category_name: categoryName } });
}));

app.get('/api/admin/categories', auth, requireAdmin, route(async (req, res) => {
  const result = await pool.query(
    `SELECT c.id,c.name,c.slug,c.description,c.is_active,count(p.id)::int AS product_count
       FROM categories c LEFT JOIN products p ON p.category_id=c.id
      GROUP BY c.id ORDER BY c.name,c.id`
  );
  res.json({ items: result.rows });
}));

app.post('/api/admin/categories', auth, requireAdmin, route(async (req, res) => {
  const name = text(req.body.name, 'Название', 120);
  const description = optionalText(req.body.description, 'description', 2000) ?? null;
  const slug = Object.prototype.hasOwnProperty.call(req.body, 'slug') ? slugValue(text(req.body.slug, 'slug', 120), 'category-' + randomUUID().slice(0, 8)) : uniqueSlug(name, 'category');
  const isActive = req.body.is_active == null ? true : req.body.is_active;
  if (typeof isActive !== 'boolean') fail(400, 'VALIDATION_ERROR', 'is_active должно быть true или false.');
  const result = await pool.query('INSERT INTO categories (name,slug,description,is_active) VALUES ($1,$2,$3,$4) RETURNING id,name,slug,description,is_active', [name, slug, description, isActive]);
  res.status(201).json({ item: result.rows[0] });
}));

app.patch('/api/admin/categories/:id', auth, requireAdmin, route(async (req, res) => {
  const id = idValue(req.params.id);
  const has = (key) => Object.prototype.hasOwnProperty.call(req.body, key);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT id,name,slug,description,is_active FROM categories WHERE id=$1 FOR UPDATE', [id]);
    if (!currentResult.rowCount) fail(404, 'CATEGORY_NOT_FOUND', 'Категория не найдена.');
    const current = currentResult.rows[0];
    const name = has('name') ? text(req.body.name, 'Название', 120) : current.name;
    const description = has('description') ? (optionalText(req.body.description, 'description', 2000) ?? null) : current.description;
    const slug = has('slug') ? slugValue(text(req.body.slug, 'slug', 120), 'category-' + id) : current.slug;
    const isActive = has('is_active') ? req.body.is_active : current.is_active;
    if (typeof isActive !== 'boolean') fail(400, 'VALIDATION_ERROR', 'is_active должно быть true или false.');
    const result = await client.query('UPDATE categories SET name=$1,slug=$2,description=$3,is_active=$4 WHERE id=$5 RETURNING id,name,slug,description,is_active', [name, slug, description, isActive, id]);
    await client.query('COMMIT');
    res.json({ item: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

app.get('/api/admin/orders', auth, requireAdmin, route(async (req, res) => {
  const status = req.query.status == null || req.query.status === '' ? null : text(String(req.query.status), 'status', 30);
  if (status && !orderStatuses.has(status)) fail(400, 'VALIDATION_ERROR', 'Неизвестный статус заказа.');
  const q = req.query.q ? text(String(req.query.q), 'q', 100) : null;
  const { limit, offset } = pageArgs(req.query);
  const [result, count] = await Promise.all([
    pool.query(
      `SELECT o.id,o.user_id,o.status,o.total_amount,o.recipient_name,o.recipient_phone,o.shipping_address,o.customer_note,o.created_at,o.updated_at,
              u.email,u.full_name AS customer_full_name,u.phone AS customer_phone,
              COALESCE(json_agg(json_build_object('id',oi.id,'product_id',oi.product_id,'product_name',oi.product_name,'sku',oi.sku,'unit_price',oi.unit_price,'quantity',oi.quantity,'line_total',oi.line_total)) FILTER (WHERE oi.id IS NOT NULL),'[]') AS items
         FROM orders o JOIN users u ON u.id=o.user_id LEFT JOIN order_items oi ON oi.order_id=o.id
        WHERE ($1::text IS NULL OR o.status=$1)
          AND ($2::text IS NULL OR o.id::text=ltrim($2,'№# ') OR o.recipient_name ILIKE '%'||$2||'%' OR o.recipient_phone ILIKE '%'||$2||'%' OR o.shipping_address ILIKE '%'||$2||'%' OR u.email ILIKE '%'||$2||'%' OR u.full_name ILIKE '%'||$2||'%')
        GROUP BY o.id,u.id ORDER BY o.created_at DESC,o.id DESC LIMIT $3 OFFSET $4`,
      [status, q, limit, offset]
    ),
    pool.query(
      `SELECT count(*)::int AS count FROM orders o JOIN users u ON u.id=o.user_id
        WHERE ($1::text IS NULL OR o.status=$1)
          AND ($2::text IS NULL OR o.id::text=ltrim($2,'№# ') OR o.recipient_name ILIKE '%'||$2||'%' OR o.recipient_phone ILIKE '%'||$2||'%' OR o.shipping_address ILIKE '%'||$2||'%' OR u.email ILIKE '%'||$2||'%' OR u.full_name ILIKE '%'||$2||'%')`,
      [status, q]
    )
  ]);
  res.json({ items: result.rows, pagination: { limit, offset, count: count.rows[0].count } });
}));

app.patch('/api/admin/orders/:id/status', auth, requireAdmin, route(async (req, res) => {
  const id = idValue(req.params.id);
  const status = text(req.body.status, 'status', 30);
  if (!orderStatuses.has(status)) fail(400, 'VALIDATION_ERROR', 'Статус должен быть pending, confirmed, shipped, delivered или cancelled.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT id,status FROM orders WHERE id=$1 FOR UPDATE', [id]);
    if (!currentResult.rowCount) fail(404, 'ORDER_NOT_FOUND', 'Заказ не найден.');
    const current = currentResult.rows[0];
    if (current.status !== status && !orderTransitions[current.status]?.has(status)) {
      fail(409, 'INVALID_STATUS_TRANSITION', 'Нельзя изменить статус заказа с ' + current.status + ' на ' + status + '.');
    }
    if (current.status !== 'cancelled' && status === 'cancelled') {
      await client.query(`SELECT p.id FROM products p JOIN order_items oi ON p.id=oi.product_id
                          WHERE oi.order_id=$1 ORDER BY p.id FOR UPDATE OF p`, [id]);
      await client.query(
        `UPDATE products p
            SET stock_quantity = p.stock_quantity + oi.quantity, updated_at = now()
           FROM order_items oi
          WHERE oi.order_id = $1 AND oi.product_id = p.id`,
        [id]
      );
    }
    const result = await client.query('UPDATE orders SET status=$1,updated_at=now() WHERE id=$2 RETURNING id,status,updated_at', [status, id]);
    await client.query('COMMIT');
    res.json({ item: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

app.get('/api/admin/users', auth, requireAdmin, route(async (req, res) => {
  const q = req.query.q ? text(String(req.query.q), 'q', 100) : null;
  const role = req.query.role == null || req.query.role === '' ? null : text(String(req.query.role), 'role', 30);
  if (role && !['admin', 'customer'].includes(role)) fail(400, 'VALIDATION_ERROR', 'role должен быть admin или customer.');
  const { limit, offset } = pageArgs(req.query);
  const result = await pool.query(
    `SELECT id,email,full_name,phone,role,created_at,count(*) OVER()::int AS total_count
       FROM users WHERE ($1::text IS NULL OR role=$1)
         AND ($2::text IS NULL OR email ILIKE '%'||$2||'%' OR full_name ILIKE '%'||$2||'%' OR phone ILIKE '%'||$2||'%')
      ORDER BY created_at DESC,id DESC LIMIT $3 OFFSET $4`,
    [role, q, limit, offset]
  );
  res.json({ items: result.rows.map(({ total_count, ...item }) => item), pagination: { limit, offset, count: result.rows[0]?.total_count || 0 } });
}));

app.patch('/api/admin/users/:id/role', auth, requireAdmin, route(async (req, res) => {
  const id = idValue(req.params.id);
  const role = text(req.body.role, 'role', 30);
  if (!['admin', 'customer'].includes(role)) fail(400, 'VALIDATION_ERROR', 'role должен быть admin или customer.');
  if (String(req.user.id) === id && role !== 'admin') fail(409, 'SELF_DEMOTION_BLOCKED', 'Нельзя снять роль администратора с собственной учётной записи.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize demotions so two admins cannot remove the last admin at once.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('animal-care-admin-role-change'))");
    const currentResult = await client.query('SELECT id,role FROM users WHERE id=$1 FOR UPDATE', [id]);
    if (!currentResult.rowCount) fail(404, 'USER_NOT_FOUND', 'Пользователь не найден.');
    const current = currentResult.rows[0];
    if (current.role === 'admin' && role !== 'admin') {
      const admins = await client.query("SELECT count(*)::int AS count FROM users WHERE role='admin'");
      if (admins.rows[0].count <= 1) fail(409, 'LAST_ADMIN', 'Нельзя снять роль с последнего администратора.');
    }
    const result = await client.query('UPDATE users SET role=$1 WHERE id=$2 RETURNING id,email,full_name,phone,role,created_at', [role, id]);
    await client.query('COMMIT');
    res.json({ item: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}));

if (process.env.SERVE_FRONTEND === 'true') {
  const frontend = path.resolve(__dirname, '../frontend');
  app.use(express.static(frontend, { extensions: ['html'] }));
  // Keep previously shared links valid after correcting mislabeled product images.
  const files = new Set(require('node:fs').readdirSync(path.join(frontend, 'assets/products')));
  app.get('/assets/products/:image', (req, res, next) => {
    const match = /^([a-z0-9-]+)\.(jpg|png)$/.exec(req.params.image);
    if (!match) return next();
    const replacement = match[1] + (match[2] === 'jpg' ? '.png' : '.webp');
    if (!files.has(replacement)) return next();
    res.redirect(301, '/assets/products/' + replacement);
  });
}

app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не найден.' } }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let code = error.code || 'INTERNAL_ERROR';
  let message = error instanceof ApiError ? error.message : 'Некорректный запрос.';
  if (error.type === 'entity.parse.failed') { status = 400; code = 'INVALID_JSON'; message = 'Проверьте формат данных.'; }
  if (status === 413) { code = 'TOO_LARGE'; message = 'Слишком большой объём данных.'; }
  if (error.code === '23505') { status = 409; code = 'ALREADY_EXISTS'; message = 'Запись с такими данными уже существует.'; }
  if (['23502','23503','23514','22P02','22001','22003','22007','22008'].includes(error.code)) { status = 400; code = 'INVALID_DATA'; message = 'Данные не прошли проверку.'; }
  if (status >= 500) {
    console.error('Request failed:', req.method, req.route?.path, error.code || error.name);
    code = 'INTERNAL_ERROR';
    message = 'Внутренняя ошибка сервера.';
  }
  res.status(status).json({ error: { code, message } });
});

module.exports = app;
if (require.main === module) {
  const server = app.listen(port, process.env.HOST || '127.0.0.1', () => console.log('Animal Care API listening on port ' + port));
  async function shutdown() { server.close(async () => { await pool.end(); process.exit(0); }); }
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
}
