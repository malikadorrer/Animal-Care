-- Рабочие SQL-запросы для backend и демонстрации на защите Animal Care

-- 1. Каталог с фильтрацией (GET /api/products)
SELECT id, name, description, category, pet_type, price, stock, image_url
FROM products
WHERE ($1::text IS NULL OR name ILIKE '%' || $1 || '%' OR description ILIKE '%' || $1 || '%')
  AND ($2::text IS NULL OR category = $2)
  AND ($3::text IS NULL OR pet_type = $3 OR pet_type = 'all')
  AND ($4::numeric IS NULL OR price >= $4)
  AND ($5::numeric IS NULL OR price <= $5)
ORDER BY id ASC;

-- 2. Подбор товаров по питомцу покупателя
SELECT p.id, p.name, p.category, p.pet_type, p.price, p.stock, p.image_url
FROM products p
JOIN pets pt ON (p.pet_type = pt.species OR p.pet_type = 'all')
WHERE pt.id = $1 AND pt.user_id = $2 AND p.stock > 0
ORDER BY p.category, p.price;

-- 3. Просмотр корзины покупателя с JOIN (GET /api/cart)
SELECT
    ci.id AS cart_item_id,
    c.id AS cart_id,
    p.id AS product_id,
    p.name,
    p.image_url,
    p.price,
    p.stock,
    ci.quantity,
    (p.price * ci.quantity) AS subtotal
FROM cart c
JOIN cart_items ci ON ci.cart_id = c.id
JOIN products p ON p.id = ci.product_id
WHERE c.user_id = $1
ORDER BY ci.id ASC;

-- 4. [ДЛЯ ЗАЩИТЫ] Запрос с JOIN: детализация заказов покупателя с товарами
SELECT
    o.id AS order_id,
    u.name AS buyer_name,
    u.email AS buyer_email,
    o.customer_name,
    o.phone,
    o.delivery_address,
    o.total_amount,
    o.status,
    o.created_at,
    oi.product_id,
    p.name AS product_name,
    oi.quantity,
    oi.price_at_purchase,
    (oi.quantity * oi.price_at_purchase) AS line_total
FROM orders o
JOIN users u ON u.id = o.user_id
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
WHERE o.user_id = $1
ORDER BY o.created_at DESC, oi.id ASC;

-- 5. [ДЛЯ ЗАЩИТЫ] Проверка последних заказов и количества позиций
SELECT
    o.id AS order_id,
    o.customer_name,
    o.delivery_address,
    o.total_amount,
    o.status,
    o.created_at,
    COUNT(oi.id) AS items_count
FROM orders o
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id
ORDER BY o.id DESC
LIMIT 5;
