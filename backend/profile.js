const { phoneValue, imageValue } = require('./validation');

module.exports = (app, { pool, auth, route, text, fail, idValue }) => {
  const fields = 'id,full_name,email,phone,city,avatar_url,role';
  app.get('/api/profile', auth, route(async (req, res) => {
    const result = await pool.query('SELECT ' + fields + ' FROM users WHERE id=$1', [req.user.id]);
    if (!result.rowCount) fail(401, 'AUTH_REQUIRED', 'Войдите заново.');
    res.json({ user: result.rows[0] });
  }));
  app.put('/api/profile', auth, route(async (req, res) => {
    const body = req.body || {};
    const email = text(body.email, 'email', 254).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, 'EMAIL', 'Проверьте почту.');
    const result = await pool.query(
      'UPDATE users SET full_name=$2, city=$3, email=$4, phone=$5, avatar_url=$6, updated_at=now() WHERE id=$1 RETURNING ' + fields,
      [req.user.id, text(body.full_name, 'Имя', 120), text(body.city, 'Город', 100),
        email, phoneValue(body.phone), imageValue(body.avatar_url || null)]);
    res.json({ user: result.rows[0] });
  }));
  app.get('/api/favorites', auth, route(async (req, res) => {
    const result = await pool.query('SELECT product_id FROM favorites WHERE user_id=$1', [req.user.id]);
    res.json({ ids: result.rows.map(row => String(row.product_id)) });
  }));
  app.put('/api/favorites/:id', auth, route(async (req, res) => {
    const productId = idValue(req.params.id);
    const result = await pool.query(`
      WITH active AS (
        SELECT p.id FROM products p JOIN categories c ON c.id=p.category_id
        WHERE p.id=$2 AND p.is_active AND c.is_active
      ), saved AS (
        INSERT INTO favorites(user_id,product_id) SELECT $1,id FROM active ON CONFLICT DO NOTHING
      )
      SELECT id FROM active`, [req.user.id, productId]);
    if (!result.rowCount) fail(404, 'PRODUCT_NOT_FOUND', 'Товар недоступен.');
    res.sendStatus(204);
  }));
  app.delete('/api/favorites/:id', auth, route(async (req, res) => {
    await pool.query('DELETE FROM favorites WHERE user_id=$1 AND product_id=$2',
      [req.user.id, idValue(req.params.id)]);
    res.sendStatus(204);
  }));
};
