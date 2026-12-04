-- Тестовые данные каталога Animal Care (без паролей и секретов)

TRUNCATE TABLE order_items, orders, cart_items, cart, pets, products, users RESTART IDENTITY CASCADE;

INSERT INTO products (name, description, category, pet_type, price, stock, image_url) VALUES
(
    'Сухой корм Grandorf для взрослых собак (ягнёнок и рис), 3 кг',
    'Гипоаллергенный полнорационный корм для собак средних и крупных пород с чувствительным пищеварением.',
    'food',
    'dog',
    14500.00,
    25,
    'assets/products/grandorf-adult-dog-3kg.jpg'
),
(
    'Влажный корм Pro Plan для стерилизованных кошек (лосось), 85 г',
    'Сбалансированный влажный рацион для поддержания здоровья мочевыделительной системы кошек.',
    'food',
    'cat',
    650.00,
    120,
    'assets/products/pro-plan-sterilised-cat-salmon-85g.jpg'
),
(
    'Сухой корм Royal Canin Kitten для котят до 12 месяцев, 2 кг',
    'Поддержка иммунитета и здорового пищеварения в период активного роста котёнка.',
    'food',
    'cat',
    11200.00,
    18,
    'assets/products/royal-canin-kitten-2kg.jpg'
),
(
    'Интерактивная игрушка-дразнилка с перьями',
    'Лёгкая удочка с натуральными перьями для активных игр и охотничьих инстинктов кошки.',
    'toys',
    'cat',
    2300.00,
    40,
    'assets/products/feather-teaser-cat.jpg'
),
(
    'Прочный канат-игрушка для собак, 30 см',
    'Хлопковый канат с двумя узлами для перетягивания и мягкой очистки зубов собаки.',
    'toys',
    'dog',
    3100.00,
    30,
    'assets/products/rope-toy-dog-30cm.jpg'
),
(
    'Шампунь гипоаллергенный с экстрактом алоэ, 300 мл',
    'Мягкий уходовый шампунь без сульфатов для регулярного купания собак и кошек.',
    'care',
    'all',
    4200.00,
    15,
    'assets/products/hypoallergenic-shampoo.jpg'
),
(
    'Керамическая двойная миска на деревянной подставке',
    'Устойчивая подставка с двумя съёмными керамическими мисками для корма и воды.',
    'accessories',
    'all',
    7800.00,
    12,
    'assets/products/double-bowls-stand.jpg'
),
(
    'Зерновая смесь для волнистых попугаев с витаминами, 500 г',
    'Натуральный рацион из отборного проса, овса и льняного семени.',
    'food',
    'bird',
    1900.00,
    35,
    'assets/products/budgie-food-rio-500g.jpg'
),
(
    'Переноска пластиковая с металлической дверцей (размер M)',
    'Вентилируемая переноска для безопасных поездок к ветеринару и путешествий.',
    'accessories',
    'cat',
    16900.00,
    2,
    'assets/products/carrier-metal-door-size-m.jpg'
),
-- Additional existing items and listed Almaty prices checked on 2026-12-04.
-- Sources: ZooMart Kazakhfilm and ZooMart TРЦ Москва on Wolt. Store/app prices can vary.
(
    'Игрушка для собак Trixie «Гантель», 15 см',
    'Резиновая игрушка-гантель для игр и жевания.',
    'toys',
    'dog',
    1990.00,
    0,
    'assets/products/toy-trixie-dumbbell-15cm.jpg'
),
(
    'Игрушка Denta Fun — верёвка для собак, 15 см',
    'Верёвочная игрушка для совместной игры с собакой.',
    'toys',
    'dog',
    800.00,
    14,
    'assets/products/toy-denta-fun-rope-15cm.jpg'
),
(
    'Мягкая игрушка Triol для щенков «Оленёнок», розовая, 100 × 185 мм',
    'Мягкая игрушка для щенков.',
    'toys',
    'dog',
    3500.00,
    12,
    'assets/products/toy-triol-deer-pink.jpg'
),
(
    'Мягкая игрушка Triol для щенков «Оленёнок», голубая, 100 × 185 мм',
    'Мягкая игрушка для щенков.',
    'toys',
    'dog',
    3500.00,
    9,
    'assets/products/toy-triol-deer-blue.jpg'
),
(
    'Мягкая игрушка Triol для собак «Крошка-лама», 85 мм',
    'Небольшая мягкая игрушка для собаки.',
    'toys',
    'dog',
    3300.00,
    6,
    'assets/products/toy-triol-lama-85mm.jpg'
),
(
    'Игрушка GiGwi для собак «Заяц» с пищалкой',
    'Мягкая игрушка с пищалкой для собак.',
    'toys',
    'dog',
    5200.00,
    5,
    'assets/products/toy-gigwi-rabbit-squeaker.jpg'
),
(
    'Влажный корм Pro Plan Sterilised с говядиной в соусе, 85 г',
    'Порционный влажный корм для стерилизованных кошек.',
    'food',
    'cat',
    790.00,
    20,
    'assets/products/food-proplan-sterilised-beef-85g.jpg'
),
(
    'Влажный корм Royal Canin Kitten в соусе, 85 г',
    'Порционный влажный корм для котят.',
    'food',
    'cat',
    1050.00,
    18,
    'assets/products/food-royal-canin-kitten-pouch-85g.jpg'
),
(
    'Влажный корм Monge для котят с тунцом, курицей и печенью, 80 г',
    'Порционный влажный корм для котят.',
    'food',
    'cat',
    1650.00,
    12,
    'assets/products/food-monge-kitten-tuna-chicken-80g.jpg'
),
(
    'Влажный корм Monge Fresh Cat Sterilised с уткой, 85 г',
    'Порционный влажный корм для стерилизованных кошек.',
    'food',
    'cat',
    1030.00,
    15,
    'assets/products/food-monge-sterilised-duck-85g.jpg'
),
(
    'Влажный корм Royal Canin Sterilised, 85 г',
    'Порционный влажный корм для стерилизованных кошек.',
    'food',
    'cat',
    990.00,
    8,
    'assets/products/food-royal-canin-sterilised-85g.jpg'
),
(
    'Влажный корм Pro Plan Gastrointestinal с курицей, 85 г',
    'Порционный влажный корм для кошек.',
    'food',
    'cat',
    1100.00,
    10,
    'assets/products/food-proplan-gastrointestinal-chicken-85g.jpg'
);
