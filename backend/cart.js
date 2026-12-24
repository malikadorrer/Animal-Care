const { pool, transaction } = require('./db');
const { idValue, positiveInteger, text, optionalText, phoneValue, fail } = require('./validation');

async function activeCart(db, userId) {
  const result = await db.query(
    "INSERT INTO cart (user_id, status) VALUES ($1, 'active') ON CONFLICT (user_id) WHERE status = 'active' DO UPDATE SET updated_at = now() RETURNING id, user_id, status",
    [userId]
  );
  return result.rows[0];
}
// Read cart and prices in one snapshot. Empty reads must not create carts.
async function cartView(db, userId) {
  const { rows } = await db.query(`
    SELECT c.id AS cart_id, ci.id, ci.product_id, ci.quantity, p.name, p.sku,
           p.price, p.stock_quantity, p.image_url, cat.name AS category_name,
           (p.is_active AND cat.is_active) AS available,
           (p.price * ci.quantity)::text AS line_total,
           sum(p.price * ci.quantity) OVER ()::text AS total_amount
    FROM cart c LEFT JOIN cart_items ci ON ci.cart_id=c.id
    LEFT JOIN products p ON p.id=ci.product_id
    LEFT JOIN categories cat ON cat.id=p.category_id
    WHERE c.user_id=$1 AND c.status='active' ORDER BY ci.added_at, ci.id`, [userId]);
  const id = rows[0]?.cart_id ?? null;
  const items = rows.filter(row => row.id).map(({cart_id, total_amount, ...item}) => item);
  return { id, items, total_amount: rows[0]?.total_amount || '0.00', revision: revision(id, items) };
}

// Compare the customer's basket with current rows. Only database prices enter an order.
function revision(id, items) {
  return JSON.stringify([id, items.map(x => [x.product_id, x.quantity, x.price])
    .sort(([a], [b]) => a.localeCompare(b))]);
}

// Every write locks the active cart first, then products in id order.
async function changeCart(userId, change) {
  return transaction(async db => {
    const cart = await activeCart(db, userId);
    await change(db, cart.id);
    return cartView(db, userId);
  });
}

module.exports = (app, { auth, route }) => {
  app.get('/api/cart', auth, route(async (req, res) => { res.json({ cart: await cartView(pool, req.user.id) }); }));
  app.post('/api/cart/items', auth, route(async (req, res) => {
    const productId = idValue(req.body.product_id);
    const quantity = req.body.quantity == null ? 1 : positiveInteger(req.body.quantity, 'Количество');
    const cart = await changeCart(req.user.id, async (db, cartId) => {
      const product = await db.query('SELECT p.id,p.stock_quantity FROM products p JOIN categories cat ON cat.id=p.category_id WHERE p.id=$1 AND p.is_active=true AND cat.is_active=true FOR SHARE OF p,cat', [productId]);
      if (!product.rowCount) fail(404, 'PRODUCT_NOT_FOUND', 'Товар не найден.');
      const current = await db.query('SELECT quantity FROM cart_items WHERE cart_id=$1 AND product_id=$2', [cartId, productId]);
      if (quantity + (current.rows[0]?.quantity || 0) > product.rows[0].stock_quantity) fail(409, 'INSUFFICIENT_STOCK', 'На складе недостаточно товара.');
      await db.query("INSERT INTO cart_items (cart_id,product_id,quantity) VALUES ($1,$2,$3) ON CONFLICT (cart_id,product_id) DO UPDATE SET quantity=cart_items.quantity+EXCLUDED.quantity", [cartId, productId, quantity]);
    });
    res.status(201).json({ cart });
  }));

  app.patch('/api/cart/items/:id', auth, route(async (req, res) => {
    const id = idValue(req.params.id);
    const quantity = positiveInteger(req.body.quantity, 'Количество');
    const cart = await changeCart(req.user.id, async (db, cartId) => {
      const { rows: [item] } = await db.query(`
        SELECT p.stock_quantity, p.is_active AND cat.is_active AS available
        FROM cart_items ci JOIN products p ON p.id=ci.product_id
        JOIN categories cat ON cat.id=p.category_id
        WHERE ci.id=$1 AND ci.cart_id=$2 FOR SHARE OF p,cat`, [id, cartId]);
      if (!item) fail(404, 'CART_ITEM_NOT_FOUND', 'Позиция корзины не найдена.');
      if (!item.available) fail(409, 'PRODUCT_INACTIVE', 'Товар недоступен. Удалите его из корзины.');
      if (quantity > item.stock_quantity) fail(409, 'INSUFFICIENT_STOCK', 'На складе недостаточно товара.');
      await db.query('UPDATE cart_items SET quantity=$1 WHERE id=$2', [quantity, id]);
    });
    res.json({ cart });
  }));

  app.delete('/api/cart/items/:id', auth, route(async (req, res) => {
    const id = idValue(req.params.id);
    const cart = await changeCart(req.user.id, async (db, cartId) => {
      const result = await db.query('DELETE FROM cart_items WHERE id=$1 AND cart_id=$2', [id, cartId]);
      if (!result.rowCount) fail(404, 'CART_ITEM_NOT_FOUND', 'Позиция корзины не найдена.');
    });
    res.json({ cart });
  }));

  app.post('/api/orders', auth, route(async (req, res) => {
    const recipientName = text(req.body.recipient_name, 'Получатель', 120);
    const recipientPhone = phoneValue(req.body.recipient_phone, true);
    const address = text(req.body.shipping_address, 'Адрес', 500);
    const note = optionalText(req.body.customer_note, 'Комментарий', 1000);
    const result = await transaction(async client => {
      const cart = await client.query("SELECT id FROM cart WHERE user_id=$1 AND status='active' FOR UPDATE", [req.user.id]);
      if (!cart.rowCount) fail(400, 'CART_EMPTY', 'Корзина пуста.');
      const cartId = cart.rows[0].id;
      const items = await client.query('SELECT ci.product_id,ci.quantity,p.name,p.sku,p.price,p.stock_quantity,p.is_active,cat.is_active AS category_is_active FROM cart_items ci JOIN products p ON p.id=ci.product_id JOIN categories cat ON cat.id=p.category_id WHERE ci.cart_id=$1 ORDER BY p.id FOR UPDATE OF p FOR SHARE OF cat', [cartId]);
      if (!items.rowCount) fail(400, 'CART_EMPTY', 'Корзина пуста.');
      if (items.rows.some((item) => !item.is_active || !item.category_is_active || item.stock_quantity < item.quantity)) fail(409, 'INSUFFICIENT_STOCK', 'Товар недоступен или остатка не хватает. Обновите корзину.');
      if (req.body.revision !== undefined && req.body.revision !== revision(cartId, items.rows)) {
        fail(409, 'CART_CHANGED', 'Состав или цена изменились. Проверьте обновлённую корзину и подтвердите заказ.');
      }
      const orderResult = await client.query("INSERT INTO orders (user_id,cart_id,recipient_name,recipient_phone,shipping_address,customer_note,total_amount) SELECT $1,$2,$3,$4,$5,$6,SUM(p.price*ci.quantity) FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.cart_id=$2 RETURNING id,user_id,cart_id,recipient_name,recipient_phone,shipping_address,status,total_amount,customer_note,created_at", [req.user.id, cartId, recipientName, recipientPhone, address, note]);
      const order = orderResult.rows[0];
      await client.query('INSERT INTO order_items (order_id,product_id,product_name,sku,unit_price,quantity) SELECT $1,p.id,p.name,p.sku,p.price,ci.quantity FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.cart_id=$2', [order.id, cartId]);
      const updated = await client.query('UPDATE products p SET stock_quantity=p.stock_quantity-ci.quantity,updated_at=now() FROM cart_items ci WHERE ci.cart_id=$1 AND ci.product_id=p.id AND p.stock_quantity>=ci.quantity RETURNING p.id', [cartId]);
      if (updated.rowCount !== items.rowCount) fail(409, 'INSUFFICIENT_STOCK', 'Остаток изменился. Повторите оформление.');
      await client.query("UPDATE cart SET status='converted',updated_at=now() WHERE id=$1", [cartId]);
      return { ...order, items: items.rows.map(x => ({
        product_id: x.product_id, product_name: x.name, sku: x.sku, unit_price: x.price, quantity: x.quantity
      })) };
    });
    res.status(201).json({ order: result });
  }));

  app.get('/api/orders/my', auth, route(async (req, res) => {
    const result = await pool.query("SELECT o.id,o.status,o.total_amount,o.recipient_name,o.recipient_phone,o.shipping_address,o.customer_note,o.created_at,o.updated_at,COALESCE(json_agg(json_build_object('id',oi.id,'product_id',oi.product_id,'product_name',oi.product_name,'sku',oi.sku,'unit_price',oi.unit_price,'quantity',oi.quantity,'line_total',oi.line_total)) FILTER (WHERE oi.id IS NOT NULL),'[]') AS items FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id WHERE o.user_id=$1 GROUP BY o.id ORDER BY o.created_at DESC LIMIT 50", [req.user.id]);
    res.json({ items: result.rows });
  }));
};
