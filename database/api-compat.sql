-- Run after database/schema.sql and database/database/seed.sql.
-- Adds the columns and relations expected by backend/server.js while retaining
-- the original columns for the database team's current schema.
BEGIN;

CREATE TABLE IF NOT EXISTS categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);
ALTER TABLE categories ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

INSERT INTO categories(name, slug)
SELECT category,
       COALESCE(NULLIF(regexp_replace(lower(category), '[^a-z0-9]+', '-', 'g'), ''),
                'category-' || substr(md5(category), 1, 10))
  FROM (SELECT DISTINCT category FROM products) source
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(120);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) NOT NULL DEFAULT 'customer';
UPDATE users SET full_name = name WHERE full_name IS NULL;
ALTER TABLE users ALTER COLUMN name DROP NOT NULL;

ALTER TABLE products ADD COLUMN IF NOT EXISTS category_id BIGINT REFERENCES categories(id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS target_species TEXT NOT NULL DEFAULT 'all';
ALTER TABLE products ADD COLUMN IF NOT EXISTS min_age_months INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS max_age_months INTEGER;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
UPDATE products p
   SET category_id = c.id,
       sku = COALESCE(p.sku, 'AC-' || p.id::text),
       slug = COALESCE(p.slug, 'product-' || p.id::text),
       stock_quantity = COALESCE(p.stock_quantity, p.stock),
       target_species = p.pet_type
  FROM categories c
 WHERE c.name = p.category;
ALTER TABLE products ALTER COLUMN category_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN sku SET NOT NULL;
ALTER TABLE products ALTER COLUMN slug SET NOT NULL;
ALTER TABLE products ALTER COLUMN stock_quantity SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS products_sku_compat_unique ON products(sku);
CREATE UNIQUE INDEX IF NOT EXISTS products_slug_compat_unique ON products(slug);
CREATE INDEX IF NOT EXISTS products_category_id_compat_idx ON products(category_id);

ALTER TABLE pets ADD COLUMN IF NOT EXISTS birth_date DATE;
ALTER TABLE pets ADD COLUMN IF NOT EXISTS sex VARCHAR(20);

ALTER TABLE cart ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS added_at TIMESTAMPTZ NOT NULL DEFAULT now();
DO $$
DECLARE constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY(con.conkey)
     WHERE con.conrelid = 'cart'::regclass AND con.contype = 'u' AND att.attname = 'user_id'
  LOOP
    EXECUTE format('ALTER TABLE cart DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS cart_one_active_per_user_compat_idx
  ON cart(user_id) WHERE status = 'active';

ALTER TABLE orders ADD COLUMN IF NOT EXISTS cart_id INTEGER REFERENCES cart(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_name VARCHAR(120);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_phone VARCHAR(40);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_address TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_note TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
UPDATE orders SET recipient_name = customer_name,
                   recipient_phone = phone,
                   shipping_address = delivery_address,
                   customer_note = comment
 WHERE recipient_name IS NULL;
ALTER TABLE orders ALTER COLUMN customer_name DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN delivery_address DROP NOT NULL;
ALTER TABLE orders ALTER COLUMN recipient_name SET NOT NULL;
ALTER TABLE orders ALTER COLUMN recipient_phone SET NOT NULL;
ALTER TABLE orders ALTER COLUMN shipping_address SET NOT NULL;

ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_name TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS unit_price NUMERIC(10,2);
UPDATE order_items oi
   SET product_name = p.name,
       sku = COALESCE(p.sku, 'AC-' || p.id::text),
       unit_price = oi.price_at_purchase
  FROM products p
 WHERE p.id = oi.product_id AND oi.product_name IS NULL;
ALTER TABLE order_items ALTER COLUMN price_at_purchase DROP NOT NULL;
ALTER TABLE order_items ALTER COLUMN product_name SET NOT NULL;
ALTER TABLE order_items ALTER COLUMN sku SET NOT NULL;
ALTER TABLE order_items ALTER COLUMN unit_price SET NOT NULL;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS line_total NUMERIC(12,2)
  GENERATED ALWAYS AS (unit_price * quantity) STORED;

COMMIT;
