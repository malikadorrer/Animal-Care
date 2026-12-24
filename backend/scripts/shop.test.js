const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

test('Animal Care · PostgreSQL + HTTP', async t => {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a local test database.');
  const url = new URL(process.env.TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !url.search,
    'Use a local test database URL without query parameters.');
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  const db = new Client({ connectionString: url.href });
  await db.connect();
  await db.query('CREATE SCHEMA ' + schema);
  let server, pool;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    if (pool) await pool.end();
    await db.query('DROP SCHEMA ' + schema + ' CASCADE');
    await db.end();
  });
  await db.query('SET search_path TO ' + schema);
  url.searchParams.set('options', '-c search_path=' + schema);
  Object.assign(process.env, {
    DATABASE_URL: url.href, DATABASE_SSL: 'false', DB_AUTO_SETUP: 'true', DB_SEED_CATALOG: 'true',
    PORT: '3000', SERVE_FRONTEND: 'true', JWT_SECRET: randomUUID(), RENDER_DEPLOY_HOOK: '',
    FRONTEND_ORIGIN: 'http://127.0.0.1:5500', TRUST_PROXY: '0'
  });
  const init = () => execFileSync(process.execPath, [path.join(__dirname, 'bootstrap-db.js')]);
  init();
  init();
  const app = require('../server');
  pool = require('../db').pool;
  assert.equal((await pool.query('SELECT current_schema()')).rows[0].current_schema, schema);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  function client() {
    let cookie = '';
    return async (route, method = 'GET', data, status = 200) => {
      const response = await fetch(base + '/api' + route, {
        method, headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: AbortSignal.timeout(15000)
      });
      const body = response.status === 204 ? {} : await response.json();
      assert.ok([status].flat().includes(response.status), method + ' ' + route + ' ' + response.status + ' ' + (body.error?.message || ''));
      const session = response.headers.get('set-cookie');
      if (session) {
        assert.match(session, /HttpOnly/);
        cookie = session.split(';')[0];
      }
      return body;
    };
  }
  const buyer = client(), admin = client();
  const registration = { full_name: 'Покупатель', email: 'customer@example.invalid', password: randomUUID() };
  const delivery = { recipient_name: 'Получатель', recipient_phone: '+7 700 000 00 00', shipping_address: 'Алматы, дом 1' };
  const { items } = await buyer('/products?limit=100');
  const first = items.find(p => p.stock_quantity >= 12);
  const add = { product_id: first.id };
  const productPath = '/admin/products/' + first.id;

  await t.test('seed, категории, фильтры, цены, фотографии и оба интерфейса', async () => {
    assert.equal(items.length, 40);
    assert.equal(new Set(items.map(p => p.sku)).size, 40);
    const categories = (await buyer('/categories')).items;
    assert.equal(categories.length, 6);
    for (const category of categories) {
      const page = await buyer('/products?category=' + category.slug);
      assert.equal(page.items.length, category.product_count);
      assert.ok(page.items.every(p => p.category_id === category.id));
    }
    const dogs = await buyer('/products?pet=dog&sort=price_asc&minPrice=100&limit=100');
    assert.ok(dogs.items.every((p,i,a) => p.target_species !== 'cat' && (!i || +p.price >= +a[i-1].price)));
    for (const p of items) {
      const photo = await fetch(new URL(p.image_url, base));
      const types = {'.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp'};
      assert.equal(photo.headers.get('content-type'), types[path.extname(p.image_url)]);
      assert.equal(photo.redirected, false);
      assert.ok((await photo.arrayBuffer()).byteLength > 100);
      assert.ok(+p.price > 0);
      assert.ok(p.description.length > p.short_description.length);
    }
    for (const old of ['catnip-for-cats-20g.png', 'pink-moments-salmon-chicken-tuna-75g.jpg']) {
      const photo = await fetch(base + '/assets/products/' + old);
      assert.ok(photo.redirected && photo.ok);
    }
    for (const page of ['/', '/admin.html', '/admin.js', '/app.js', '/styles.css', '/admin.css']) {
      assert.ok((await fetch(base + page)).ok);
    }
    await buyer('/products?minPrice=2&maxPrice=1', 'GET', undefined, 400);
    await buyer('/products/99999999', 'GET', undefined, 404);
    const preflight = await fetch(base + '/api/cart', {method: 'OPTIONS', headers: {
      Origin: 'http://127.0.0.1:5500', 'Access-Control-Request-Method': 'POST'
    }});
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5500');
  });
  await t.test('регистрация, сессии, профиль, питомцы и избранное', async () => {
    assert.equal((await buyer('/auth/session')).user, null);
    await buyer('/auth/register', 'POST', undefined, 400);
    await buyer('/auth/register', 'POST', registration, 201);
    await buyer('/auth/register', 'POST', registration, 409);
    await buyer('/admin/users', 'GET', undefined, 403);
    const user = (await buyer('/auth/session')).user;
    assert.equal(user.city, 'Алматы');
    await buyer('/profile', 'PUT', {...user, phone: '123'}, 400);
    await buyer('/profile', 'PUT', {...user, city: 'Астана'});
    assert.equal((await buyer('/profile')).user.city, 'Астана');
    await buyer('/pets', 'POST', {name:'Барсик',species:'cat',birth_date:'2023-02-29'}, 400);
    await buyer('/pets', 'POST', {name:'Барсик',species:'cat',birth_date:'2024-02-29'}, 201);
    assert.equal((await buyer('/pets')).items[0].birth_date, '2024-02-29');
    for (const method of ['PUT','PUT','DELETE']) await buyer('/favorites/'+first.id, method, undefined, 204);
    assert.deepEqual((await buyer('/favorites')).ids, []);
    await buyer('/auth/logout','POST',undefined,204);
    await buyer('/profile','GET',undefined,401);
    await buyer('/auth/login','POST',registration);
    const user2 = (await admin('/auth/register','POST',{...registration,email:'admin@example.invalid'},201)).user;
    await db.query("UPDATE users SET role='admin' WHERE id=$1",[user2.id]);
    await admin('/admin/users/'+user2.id+'/role','PATCH',{role:'customer'},409);
  });
  await t.test('параллельные запросы, остатки, изменения цены, оформление и отмена', async () => {
    await buyer('/cart');
    assert.equal((await db.query('SELECT id FROM cart')).rowCount, 0);
    await Promise.all(Array.from({length:12}, () => buyer('/cart/items','POST',add,201)));
    const [line] = (await buyer('/cart')).cart.items;
    assert.equal(line.quantity,12);
    await admin('/cart/items/'+line.id,'DELETE',undefined,404);
    await buyer('/cart/items/'+line.id,'PATCH',{quantity:first.stock_quantity+1},409);
    const previous = (await buyer('/cart/items/'+line.id,'PATCH',{quantity:2})).cart;
    const changed = (await admin(productPath,'PATCH',{price: '123.45',short_description:'Изменено'})).item;
    await buyer('/orders','POST',{...delivery,revision:previous.revision},409);
    const cart = (await buyer('/cart')).cart;
    assert.equal(cart.total_amount,'246.90');
    const { order } = await buyer('/orders','POST',{...delivery,revision:cart.revision},201);
    assert.equal(order.total_amount,'246.90');
    await buyer('/orders','POST',delivery,400);
    await admin(productPath,'PATCH',{stock_quantity:99,revision:changed.revision},409);
    const product = async () => (await buyer('/products/'+first.id)).item;
    init();
    assert.equal((await product()).stock_quantity, first.stock_quantity-2);
    assert.equal((await product()).short_description,'Изменено');
    assert.equal((await buyer('/orders/my')).items[0].items[0].line_total,246.90);
    assert.equal((await admin('/admin/orders?q='+order.id)).items[0].id,order.id);
    const path = '/admin/orders/'+order.id+'/status';
    await admin(path,'PATCH',{status:'delivered'},409);
    await Promise.all([1,2].map(() => admin(path,'PATCH',{status:'cancelled'})));
    assert.equal((await product()).stock_quantity,first.stock_quantity);
  });
  await t.test('управление товарами и категориями, недоступный товар, контрольные SQL', async () => {
    const category = (await admin('/admin/categories','POST',{name:'Тестовая категория'},201)).item;
    const draft = {name:'Новый товар', category_id:category.id,price:1500,stock_quantity:0};
    const item = (await admin('/admin/products','POST',draft,201)).item;
    await buyer('/cart/items','POST',{product_id:item.id},409);
    await admin('/admin/products/'+item.id,'PATCH',{stock_quantity:1});
    const line = (await buyer('/cart/items','POST',{product_id:item.id},201)).cart.items[0];
    await admin('/admin/categories/'+category.id,'PATCH',{is_active:false});
    assert.equal((await buyer('/cart')).cart.items[0].available,false);
    await buyer('/orders','POST',delivery,409);
    await buyer('/cart/items/'+line.id,'DELETE');
    await buyer('/favorites/'+item.id,'PUT',undefined,404);
    await admin('/admin/categories/'+category.id,'PATCH',{is_active:true});
    await Promise.all([admin,buyer].map(user => user('/cart/items','POST',{product_id:item.id},201)));
    const submit = async user => {
      const {cart} = await user('/cart');
      const reply = await user('/orders','POST',{...delivery,revision:cart.revision},[201,409]);
      return reply.order ? 'ordered' : reply.error.code;
    };
    const outcomes = await Promise.all([submit(admin),submit(buyer)]);
    assert.deepEqual(outcomes.sort(), ['INSUFFICIENT_STOCK','ordered']);
    assert.equal((await buyer('/products/'+item.id)).item.stock_quantity,0);
    const results = await db.query(readFileSync(path.join(__dirname,'../../database/queries.sql'),'utf8'));
    assert.equal(results.length,6);
  });
});
