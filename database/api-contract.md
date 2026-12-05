# Animal Care database and API contract

This is the field contract for the `database` branch and the current
`backend/server.js`. Apply `database/schema.sql` first, then
`database/seed.sql`. The backend's older `database/schema.sql` and
`database/api-compat.sql` are legacy files; do not run them alongside this
schema. The compatibility script creates a second `categories` table and
expects obsolete columns such as `users.name`, `products.category`, and
`orders.customer_name`.

## Shared field names

| Area | Table and fields used by the API |
| --- | --- |
| Account | `users(id, email, password_hash, full_name, phone, role, created_at, updated_at)` |
| Pet profile | `pets(id, user_id, name, species, breed, birth_date, sex, weight_kg, notes, created_at)` |
| Catalog | `products(id, category_id, sku, slug, name, description, price, stock_quantity, target_species, min_age_months, max_age_months, image_url, is_active, created_at, updated_at)` |
| Category | `categories(id, parent_category_id, name, slug, description, is_active, created_at)` |
| Cart | `cart(id, user_id, status, created_at, updated_at)`; `cart_items(id, cart_id, product_id, quantity, added_at)` |
| Order | `orders(id, user_id, cart_id, recipient_name, recipient_phone, shipping_address, status, total_amount, customer_note, created_at, updated_at)` |
| Order line | `order_items(id, order_id, product_id, product_name, sku, unit_price, quantity, line_total)` |

`order_items.product_name`, `sku`, and `unit_price` are snapshots taken at
checkout. `line_total` is generated as `unit_price * quantity`.

## Allowed values

- `users.role`: `customer`, `admin` (public registration always creates a
  `customer`; a privileged operation may promote one to `admin`).
- `pets.species`: `dog`, `cat`; `pets.sex`: `female`, `male`, `unknown`.
- `products.target_species`: `dog`, `cat`, `all`. Age recommendations use
  inclusive month bounds: `min_age_months` and nullable `max_age_months`.
- `cart.status`: `active`, `converted`, `abandoned`.
- `orders.status`: `pending`, `confirmed`, `shipped`, `delivered`, `cancelled`.
  Checkout creates `pending`; the admin API may set the remaining values.

The schema intentionally has no `products.category`, `products.pet_type`,
`products.stock`, `pets.age_months`, `orders.customer_name`, `orders.phone`,
`orders.delivery_address`, or `order_items.price_at_purchase`. Use the fields
above instead. It also has no `brand` or `delivery_method` field; neither is
part of the current customer-storefront API contract.

## API-to-database mapping

- `GET /api/products` filters category by `categories.slug`, pet by `products.target_species`, and prices by `products.price`.
- Registration accepts `full_name`, `email`, `password`, and optional
  `phone`; the backend stores a bcrypt hash in `password_hash`.
- Pets use `name`, `species`, `breed`, `birth_date`, `sex`, `weight_kg`, and
  `notes`, scoped to the authenticated `user_id`.
- Cart lines use `product_id` and `quantity`; only the authenticated user's
  active cart is read or changed.
- Order creation accepts `recipient_name`, `recipient_phone`,
  `shipping_address`, and optional `customer_note`. The API writes the order
  and snapshot lines, decrements `stock_quantity`, and converts the cart in
  one transaction.

The demo seed contains catalog data only. Create test accounts through the
registration API so no passwords or password hashes are committed to Git.
