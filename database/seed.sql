-- Demo catalog for Animal Care. Safe to run repeatedly after schema.sql in a development database.
-- Re-running restores the seeded product prices, descriptions, and stock quantities.
-- Customer accounts are created through the registration API; never seed passwords.

BEGIN;

INSERT INTO categories (name, slug, description)
VALUES
    ('Корм и лакомства', 'food', 'Сухие и влажные корма и лакомства для питомцев.'),
    ('Игрушки', 'toys', 'Игрушки для активности и развития питомцев.'),
    ('Уход', 'care', 'Средства для ухода и гигиены питомцев.'),
    ('Аксессуары', 'accessories', 'Аксессуары для кормления и перевозки питомцев.')
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    is_active = true;

INSERT INTO products (
    category_id, sku, slug, name, description, price, stock_quantity,
    target_species, min_age_months, max_age_months, image_url, is_active
)
SELECT c.id, p.sku, p.slug, p.name, p.description, p.price, p.stock_quantity,
       p.target_species, p.min_age_months, p.max_age_months, p.image_url, true
FROM (VALUES
    ('food', 'FOOD-DOG-GRANDORF-001', 'grandorf-adult-dog-3kg',
     'Сухой корм Grandorf для взрослых собак, 3 кг',
     'Полнорационный корм Grandorf с ягнёнком и рисом для взрослых собак.',
     14500.00::numeric, 25, 'dog', 12, NULL::integer,
     'assets/products/grandorf-adult-dog-3kg.jpg'),
    ('food', 'FOOD-CAT-ROYAL-CANIN-KITTEN-001', 'royal-canin-kitten-2kg',
     'Сухой корм Royal Canin Kitten для котят, 2 кг',
     'Корм для котят до 12 месяцев для периода активного роста.',
     11200.00::numeric, 18, 'cat', 0, 12,
     'assets/products/royal-canin-kitten-2kg.jpg'),
    ('food', 'FOOD-CAT-PROPLAN-SALMON-001', 'pro-plan-sterilised-cat-salmon-85g',
     'Влажный корм Pro Plan Sterilised с лососем, 85 г',
     'Порционный рацион с лососем для взрослых стерилизованных кошек.',
     650.00::numeric, 120, 'cat', 12, NULL::integer,
     'assets/products/pro-plan-sterilised-cat-salmon-85g.jpg'),
    ('food', 'FOOD-CAT-PROPLAN-GI-001', 'pro-plan-gastrointestinal-chicken-85g',
     'Влажный корм Pro Plan Gastrointestinal с курицей, 85 г',
     'Порционный корм для кошек с чувствительным пищеварением.',
     1100.00::numeric, 10, 'cat', 12, NULL::integer,
     'assets/products/food-proplan-gastrointestinal-chicken-85g.jpg'),
    ('toys', 'TOY-CAT-FEATHER-001', 'feather-teaser-cat',
     'Игрушка-дразнилка с перьями для кошек',
     'Игрушка-удочка для совместной игры и активности кошки.',
     2300.00::numeric, 40, 'cat', 2, NULL::integer,
     'assets/products/feather-teaser-cat.jpg'),
    ('toys', 'TOY-DOG-ROPE-001', 'rope-toy-dog-30cm',
     'Прочный канат-игрушка для собак, 30 см',
     'Канат с узлами для перетягивания и совместной игры с собакой.',
     3100.00::numeric, 30, 'dog', 3, NULL::integer,
     'assets/products/rope-toy-dog-30cm.jpg'),
    ('toys', 'TOY-DOG-TRIXIE-DUMBBELL-001', 'toy-trixie-dumbbell-15cm',
     'Резиновая игрушка Trixie «Гантель», 15 см',
     'Игрушка-гантель для игр и жевания.',
     1990.00::numeric, 0, 'dog', 3, NULL::integer,
     'assets/products/toy-trixie-dumbbell-15cm.jpg'),
    ('care', 'CARE-ALL-SHAMPOO-001', 'hypoallergenic-shampoo',
     'Гипоаллергенный шампунь с алоэ, 300 мл',
     'Мягкий шампунь без сульфатов для ухода за шерстью собак и кошек.',
     4200.00::numeric, 15, 'all', 2, NULL::integer,
     'assets/products/hypoallergenic-shampoo.jpg'),
    ('accessories', 'ACC-ALL-DOUBLE-BOWLS-001', 'double-bowls-stand',
     'Двойная керамическая миска на подставке',
     'Устойчивая подставка с двумя съёмными мисками для корма и воды.',
     7800.00::numeric, 12, 'all', 0, NULL::integer,
     'assets/products/double-bowls-stand.jpg'),
    ('accessories', 'ACC-CAT-CARRIER-M-001', 'carrier-metal-door-size-m',
     'Пластиковая переноска с металлической дверцей, размер M',
     'Вентилируемая переноска для поездок с кошкой.',
     16900.00::numeric, 2, 'cat', 2, NULL::integer,
     'assets/products/carrier-metal-door-size-m.jpg')
) AS p(category_slug, sku, slug, name, description, price, stock_quantity,
       target_species, min_age_months, max_age_months, image_url)
JOIN categories AS c ON c.slug = p.category_slug
ON CONFLICT (sku) DO UPDATE
SET category_id = EXCLUDED.category_id,
    slug = EXCLUDED.slug,
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    price = EXCLUDED.price,
    stock_quantity = EXCLUDED.stock_quantity,
    target_species = EXCLUDED.target_species,
    min_age_months = EXCLUDED.min_age_months,
    max_age_months = EXCLUDED.max_age_months,
    image_url = EXCLUDED.image_url,
    is_active = EXCLUDED.is_active,
    updated_at = now();

COMMIT;
