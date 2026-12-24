BEGIN;

INSERT INTO categories (name, slug, description)
VALUES
    ('Корма', 'food', 'Сухие и влажные корма для кошек и собак.'),
    ('Игрушки', 'toys', 'Игрушки для активности и развития питомцев.'),
    ('Уход', 'care', 'Средства для ухода и гигиены питомцев.'),
    ('Аксессуары', 'accessories', 'Аксессуары для кормления и перевозки питомцев.'),
    ('Лакомства', 'treats', 'Угощения для кошек и собак'),
    ('Наполнители', 'litter', 'Наполнители для кошачьих туалетов')
ON CONFLICT (slug) DO NOTHING;

-- Only upgrade the original category and the untouched legacy product.
UPDATE categories SET name='Корма', description='Сухие и влажные корма для кошек и собак.'
WHERE slug='food' AND name='Корм и лакомства'
  AND description='Сухие и влажные корма и лакомства для питомцев.'
  AND NOT EXISTS (SELECT 1 FROM categories WHERE name='Корма');

UPDATE products p SET category_id=t.id, updated_at=now()
FROM categories f, categories t
WHERE f.slug='food' AND t.slug='treats' AND p.category_id=f.id
  AND p.sku='FOOD-CAT-PINK-MOMENTS-PUREE-001' AND p.updated_at=p.created_at
  AND p.name='Лакомство-пюре Pink Moments с лососем, курицей и тунцом, 75 г';

INSERT INTO products (
    category_id, sku, slug, name, short_description, description, price, stock_quantity,
    target_species, min_age_months, max_age_months, image_url, is_active
)
SELECT c.id, p.sku, p.slug, p.name, p.description,
       concat(p.description, ' ', p.details), p.price, p.stock_quantity,
       p.target_species, p.min_age_months, p.max_age_months, p.image_url, true
FROM (VALUES
    ('food', 'FOOD-DOG-GRANDORF-001', 'grandorf-adult-dog-3kg',
     'Сухой корм Grandorf для взрослых собак, 3 кг',
     'Полнорационный корм Grandorf с ягнёнком и рисом для взрослых собак.',
     14500.00::numeric, 25, 'dog', 12, NULL::integer,
     'assets/products/grandorf-adult-dog-3kg.jpg',
     'В упаковке 3 кг сухих гранул. После открытия плотно закрывай пакет, чтобы гранулы дольше сохраняли аромат.'),
    ('food', 'FOOD-CAT-ROYAL-CANIN-KITTEN-001', 'royal-canin-kitten-2kg',
     'Сухой корм Royal Canin Kitten для котят, 2 кг',
     'Корм для котят до 12 месяцев для периода активного роста.',
     11200.00::numeric, 18, 'cat', 0, 12,
     'assets/products/royal-canin-kitten-2kg.jpg',
     'Пакет весом 2 кг рассчитан на период роста. При выборе порции сверяйся с таблицей на упаковке для возраста котёнка.'),
    ('food', 'FOOD-CAT-PROPLAN-SALMON-001', 'pro-plan-sterilised-cat-salmon-85g',
     'Влажный корм Pro Plan Sterilised с лососем, 85 г',
     'Порционный рацион с лососем для взрослых стерилизованных кошек.',
     650.00::numeric, 120, 'cat', 12, NULL::integer,
     'assets/products/pro-plan-sterilised-cat-salmon-85g.jpg',
     'Мягкая упаковка содержит 85 г влажного корма. Формат удобен, когда нужно отмерить порцию без весов.'),
    ('food', 'FOOD-CAT-PROPLAN-GI-001', 'pro-plan-gastrointestinal-chicken-85g',
     'Влажный корм Pro Plan Gastrointestinal с курицей, 85 г',
     'Порционный корм для кошек с чувствительным пищеварением.',
     1100.00::numeric, 10, 'cat', 12, NULL::integer,
     'assets/products/food-proplan-gastrointestinal-chicken-85g.jpg',
     'В одном пакетике 85 г влажного корма с курицей. Выбор специализированного рациона обсуди с ветеринарным врачом.'),
    ('toys', 'TOY-CAT-FEATHER-001', 'feather-teaser-cat',
     'Игрушка-дразнилка с перьями для кошек',
     'Игрушка-удочка для совместной игры и активности кошки.',
     2300.00::numeric, 40, 'cat', 2, NULL::integer,
     'assets/products/feather-teaser-cat.jpg',
     'Веди перья вдоль пола и меняй направление, чтобы кошка могла выслеживать и ловить добычу. После игры убери удочку.'),
    ('toys', 'TOY-DOG-ROPE-001', 'rope-toy-dog-30cm',
     'Прочный канат-игрушка для собак, 30 см',
     'Канат с узлами для перетягивания и совместной игры с собакой.',
     3100.00::numeric, 30, 'dog', 3, NULL::integer,
     'assets/products/rope-toy-dog-30cm.jpg',
     'Длина каната 30 см. За узлы удобно держаться с двух сторон во время игры дома или на прогулке.'),
    ('toys', 'TOY-DOG-TRIXIE-DUMBBELL-001', 'toy-trixie-dumbbell-15cm',
     'Резиновая игрушка Trixie «Гантель», 15 см',
     'Игрушка-гантель для игр и жевания.',
     1990.00::numeric, 0, 'dog', 3, NULL::integer,
     'assets/products/toy-trixie-dumbbell-15cm.jpg',
     'Резиновую гантель длиной 15 см можно катить по полу или бросать на короткие расстояния. Перед игрой проверь целостность игрушки.'),
    ('care', 'CARE-ALL-SHAMPOO-001', 'hypoallergenic-shampoo',
     'Гипоаллергенный шампунь с алоэ, 300 мл',
     'Мягкий шампунь без сульфатов для ухода за шерстью собак и кошек.',
     4200.00::numeric, 15, 'all', 2, NULL::integer,
     'assets/products/hypoallergenic-shampoo.jpg',
     'Флакон объёмом 300 мл удобно хранить рядом с принадлежностями для купания. Шампунь с алоэ подходит и кошкам, и собакам.'),
    ('accessories', 'ACC-ALL-DOUBLE-BOWLS-001', 'double-bowls-stand',
     'Двойная керамическая миска на подставке',
     'Устойчивая подставка с двумя съёмными мисками для корма и воды.',
     7800.00::numeric, 12, 'all', 0, NULL::integer,
     'assets/products/double-bowls-stand.jpg',
     'Для мытья каждую керамическую чашу можно вынуть отдельно. Подставка помогает держать корм и воду в одном месте.'),
    ('accessories', 'ACC-CAT-CARRIER-M-001', 'carrier-metal-door-size-m',
     'Пластиковая переноска с металлической дверцей, размер M',
     'Вентилируемая переноска для поездок с кошкой.',
     16900.00::numeric, 2, 'cat', 2, NULL::integer,
     'assets/products/carrier-metal-door-size-m.jpg',
     'Жёсткий корпус и металлическая дверца подходят для перевозки. Перед покупкой сравни габариты размера M с длиной и высотой питомца.'),
    ('food', 'FOOD-CAT-CIAO-MAGURO-001', 'ciao-pouch-tuna-maguro-shirasu-40g', 'Влажный корм CIAO Pouch с тунцом магуро, куриным филе и ширасу, 40 г', 'Порционный влажный корм CIAO с тунцом, курицей и ширасу для взрослых кошек.', 700.00::numeric, 12, 'cat', 12, NULL::integer, 'assets/products/ciao-pouch-tuna-maguro-shirasu-40g.jpg',
     'В пакетике 40 г корма с сочетанием рыбы и птицы. Небольшую упаковку удобно взять с собой в поездку.'),
    ('litter', 'CARE-CAT-KOYANI-LITTER-001', 'koyani-composite-clay-silica-litter', 'Наполнитель Koyani из композитной глины и силикагеля', 'Комбинированный наполнитель для кошачьего туалета.', 1830.00::numeric, 20, 'cat', 1, NULL::integer, 'assets/products/koyani-composite-clay-silica-litter.jpg',
     'В одной смеси сочетаются гранулы композитной глины и силикагеля. Толщину слоя и частоту замены смотри на упаковке.'),
    ('treats', 'FOOD-CAT-PINK-MOMENTS-PUREE-001', 'pink-moments-salmon-chicken-tuna-75g', 'Лакомство-пюре Pink Moments с лососем, курицей и тунцом, 75 г', 'Нежное порционное лакомство-пюре для кошек.', 1535.00::numeric, 16, 'cat', 2, NULL::integer, 'assets/products/pink-moments-salmon-chicken-tuna-75g.png',
     'В составе вкуса сочетаются лосось, курица и тунец. Пюре можно предложить с ложки или выложить в миску.'),
    ('treats', 'FOOD-DOG-COMPLIMENT-RABBIT-DUCK-001', 'compliment-rabbit-ears-duck-90g', 'Лакомство Compliment для собак: кроличьи уши с уткой, 90 г', 'Жевательное мясное лакомство для собак.', 1785.00::numeric, 8, 'dog', 3, NULL::integer, 'assets/products/compliment-rabbit-ears-duck-90g.jpg',
     'В пачке 90 г кроличьих ушей с уткой. Такой формат подойдёт для спокойного занятия после прогулки.'),
    ('food', 'FOOD-DOG-GREEDY-DUCK-PEAR-18KG-001', 'greedy-family-duck-pear-dog-18kg', 'Корм Greedy Family с уткой и грушей для собак, 1,8 кг', 'Беззерновой запечённый полнорационный корм для взрослых собак и щенков.', 17990.00::numeric, 5, 'dog', 2, NULL::integer, 'assets/products/greedy-family-duck-pear-dog-18kg.jpg',
     'В рецепте сочетаются утка и груша. В пакете 1,8 кг, поэтому для хранения хватит небольшого контейнера с крышкой.'),
    ('food', 'FOOD-DOG-PINK365-LAMB-TUNA-400G-001', 'pink-365-lamb-tuna-dog-400g', 'Консервы Pink 365 для собак «Ягнёнок с тунцом», 400 г', 'Полнорационные влажные консервы для собак.', 3115.00::numeric, 10, 'dog', 2, NULL::integer, 'assets/products/pink-365-lamb-tuna-dog-400g.jpg',
     'В банке 400 г корма с ягнёнком и тунцом. Если делишь содержимое на несколько порций, следуй инструкции по хранению после открытия.'),
    ('food', 'FOOD-CAT-GREEDY-DUCK-COD-15KG-001', 'greedy-family-duck-cod-cat-15kg', 'Корм Greedy Family с уткой и треской для кошек, 1,5 кг', 'Беззерновой запечённый корм для взрослых кошек и котят.', 17990.00::numeric, 9, 'cat', 2, NULL::integer, 'assets/products/greedy-family-duck-cod-cat-15kg.jpg',
     'В рецепте сочетаются утка и треска. Упаковка весит 1,5 кг, порцию удобно отмерять кухонными весами.'),
    ('treats', 'FOOD-CAT-INABA-CHURU-RENAL-001', 'inaba-ciao-churu-kidney-care-cat', 'Лакомство-пюре INABA CIAO Churu для кошек, куриное филе', 'Порционное кремовое лакомство для кошек.', 1900.00::numeric, 8, 'cat', 2, NULL::integer, 'assets/products/inaba-ciao-churu-kidney-care-cat.png',
     'Мягкое пюре с куриным филе можно выдавливать понемногу. Подойдёт для поощрения во время общения с питомцем.'),
    ('food', 'FOOD-CAT-PINK-MEGA3-15KG-001', 'pink-mega3-cat-food-15kg', 'Сухой корм Pink MEGA 3 с курицей для кошек, 1,5 кг', 'Полнорационный сухой корм для взрослых кошек.', 18610.00::numeric, 7, 'cat', 12, NULL::integer, 'assets/products/pink-mega3-cat-food-15kg.jpg',
     'Пакет с курицей весит 1,5 кг. Гранулы удобно отмерять заранее для нескольких кормлений в течение дня.'),
    ('food', 'FOOD-DOG-DOG-LUNCH-BEEF-PUMPKIN-750G-001', 'dog-lunch-beef-pumpkin-750g', 'Консервы Dog Lunch для собак с говядиной и тыквой, 750 г', 'Влажный корм для собак с говядиной и тыквой в соусе.', 1040.00::numeric, 0, 'dog', 2, NULL::integer, 'assets/products/dog-lunch-beef-pumpkin-750g.png',
     'Большая банка содержит 750 г. Перед подачей перемешай кусочки и соус, чтобы равномерно распределить их между порциями.'),
    ('treats', 'FOOD-CAT-PADDY-TIME-DIGESTION-40G-001', 'paddy-time-digestion-puree-cat-40g', 'Лакомство-пюре Paddy Time для кошек с треской, курицей и уткой, 40 г', 'Функциональное порционное лакомство для кошек.', 1415.00::numeric, 0, 'cat', 2, NULL::integer, 'assets/products/paddy-time-digestion-puree-cat-40g.png',
     'В упаковке 40 г пюре со вкусом трески, курицы и утки. Его можно подавать отдельно или как добавку к основному корму.'),
    ('treats', 'FOOD-CAT-TURKEY-PUREE-10X15G-001', 'turkey-puree-cat-treat-10x15g', 'Лакомство-пюре с индейкой для кошек, 10 × 15 г', 'Набор порционных лакомств-пюре для кошек.', 1700.00::numeric, 15, 'cat', 2, NULL::integer, 'assets/products/turkey-puree-cat-treat-10x15g.webp',
     'В коробке десять пакетиков с индейкой по 15 г. Каждый открывается отдельно, остальные остаются запечатанными.'),
    ('care', 'CARE-CAT-CAT-GRASS-50G-001', 'cat-grass-seed-mix-50g', 'Трава для кошек, смесь семян, 50 г', 'Смесь для выращивания домашней травы для кошек.', 4150.00::numeric, 12, 'cat', 2, NULL::integer, 'assets/products/cat-grass-seed-mix-50g.webp',
     'В пакете 50 г семян. Их можно высевать небольшими партиями в подходящую ёмкость на подоконнике.'),
    ('treats', 'FOOD-DOG-BEEF-TREATS-650G-001', 'dog-beef-snack-650g', 'Мясное лакомство для собак, 650 г', 'Жевательное мясное лакомство для поощрения собак.', 3550.00::numeric, 8, 'dog', 3, NULL::integer, 'assets/products/dog-beef-snack-650g.webp',
     'В упаковке 650 г угощения. Для тренировки удобно заранее отложить часть лакомств в карманную сумку.'),
    ('treats', 'FOOD-CAT-LAMB-PUREE-10X15G-001', 'lamb-puree-cat-treat-10x15g', 'Лакомство-пюре с ягнёнком для кошек, 10 × 15 г', 'Набор порционных лакомств-пюре для кошек.', 550.00::numeric, 14, 'cat', 2, NULL::integer, 'assets/products/lamb-puree-cat-treat-10x15g.webp',
     'Десять отдельных пакетиков с ягнёнком по 15 г можно разделить между несколькими питомцами или брать по одному в дорогу.'),
    ('toys', 'TOY-DOG-PLANT-FIBER-BALL-001', 'plant-fiber-ball-dog-toy', 'Игрушка-мяч из растительного волокна для собак', 'Мяч для самостоятельной игры и активности собаки.', 8000.00::numeric, 6, 'dog', 3, NULL::integer, 'assets/products/plant-fiber-ball-dog-toy.webp',
     'Фактура растительного волокна отличает мяч от гладких резиновых игрушек. Попробуй катить его по полу, меняя направление.'),
    ('accessories', 'ACC-ALL-HISTOTREE-COMB-9202-001', 'histotree-comb-9202-red', 'Расчёска HistoTree 9202, красная', 'Расчёска для ухода за шерстью домашних животных.', 2000.00::numeric, 10, 'all', 2, NULL::integer, 'assets/products/histotree-comb-9202-red.webp',
     'Красную расчёску легко найти среди принадлежностей для груминга. С её помощью удобно разделять шерсть на небольшие пряди.'),
    ('accessories', 'ACC-CAT-LITTER-TRAY-SCOOP-001', 'cat-litter-tray-scoop-purple', 'Лоток для кошек с бортиком и совком, фиолетовый', 'Туалет-лоток для кошек с бортиком и совком.', 6500.00::numeric, 6, 'cat', 2, NULL::integer, 'assets/products/cat-litter-tray-scoop-purple.webp',
     'Бортик помогает удерживать наполнитель внутри, а совок из комплекта пригодится для ежедневной уборки.'),
    ('accessories', 'ACC-DOG-PANDA-LEASH-2M-001', 'panda-nylon-dog-leash-jp142504l-2m', 'Поводок PANDA JP142504L, нейлон, 2 м', 'Нейлоновый поводок для прогулок с собакой.', 6350.00::numeric, 8, 'dog', 3, NULL::integer, 'assets/products/panda-nylon-dog-leash-jp142504l-2m.webp',
     'Поводок длиной два метра даёт собаке пространство для движения. Для прогулки подбери подходящий по размеру ошейник или шлейку.'),
    ('accessories', 'ACC-DOG-COLLAR-ORANGE-S-001', 'orange-walking-collar-dog-size-s', 'Ошейник для прогулок, размер S, оранжевый', 'Регулируемый ошейник для собак мелких пород.', 2350.00::numeric, 12, 'dog', 3, NULL::integer, 'assets/products/orange-walking-collar-dog-size-s.webp',
     'Яркую оранжевую ленту хорошо видно на шерсти. Перед заказом измерь обхват шеи и сверь его с размером S.'),
    ('accessories', 'ACC-DOG-HARNESS-LEASH-ORANGE-M-001', 'orange-dog-harness-leash-size-m', 'Шлейка с поводком для собак, размер M, оранжевая', 'Комплект для прогулок: шлейка и поводок для собаки.', 20000.00::numeric, 4, 'dog', 3, NULL::integer, 'assets/products/orange-dog-harness-leash-size-m.webp',
     'Оранжевая шлейка и поводок уже подобраны в комплект. Перед покупкой сверь обхват груди собаки с размером M.'),
    ('care', 'CARE-ALL-SHOWSTYLE-SHAMPOO-SHORT-001', 'show-style-short-coat-shampoo-5l', 'Шампунь Show Style для короткой шерсти, 5 л', 'Шампунь для ухода за короткой шерстью собак.', 1600.00::numeric, 5, 'all', 2, NULL::integer, 'assets/products/show-style-short-coat-shampoo-5l.webp',
     'Канистра объёмом 5 л подходит для регулярного груминга. Для удобства можно перелить часть шампуня в небольшой флакон.'),
    ('litter', 'CARE-CAT-RICHCAT-NEUTRAL-LITTER-4L-001', 'rich-cat-neutral-silica-litter-4l', 'Силикагелевый наполнитель RICH CAT, нейтральный, 4 л', 'Впитывающий силикагелевый наполнитель для кошачьего туалета.', 2250.00::numeric, 20, 'cat', 1, NULL::integer, 'assets/products/rich-cat-neutral-silica-litter-4l.webp',
     'Упаковка объёмом 4 л с нейтральным ароматом. Количество наполнителя для одной засыпки зависит от площади лотка.'),
    ('accessories', 'ACC-DOG-COLLAR-BLUE-S-001', 'blue-walking-collar-dog-size-s', 'Ошейник для прогулок, размер S, голубой', 'Ошейник для собак мелких пород.', 830.00::numeric, 16, 'dog', 3, NULL::integer, 'assets/products/blue-walking-collar-dog-size-s.webp',
     'Голубая модель размера S для ежедневных прогулок. Для выбора размера измерь обхват шеи питомца.'),
    ('toys', 'TOY-CAT-FEATHER-TEASER-PLASTIC-001', 'plastic-feather-teaser-cat', 'Дразнилка с перьями для кошек, пластик', 'Игрушка-удочка для совместной игры с кошкой.', 4900.00::numeric, 8, 'cat', 2, NULL::integer, 'assets/products/plastic-feather-teaser-cat.webp',
     'Пластиковая ручка позволяет двигать перья на расстоянии. Чередуй быстрые движения с паузами, давая кошке поймать игрушку.'),
    ('care', 'CARE-ALL-HELLOPET-SLICKER-SMALL-001', 'hello-pet-small-slicker-brush', 'Пуходёрка Hello PET, малая', 'Щётка-пуходёрка для ухода за шерстью животных.', 1000.00::numeric, 14, 'all', 2, NULL::integer, 'assets/products/hello-pet-small-slicker-brush.webp',
     'Компактная рабочая часть удобна для небольших участков. Разделяй шерсть на пряди и очищай щётку после использования.'),
    ('care', 'CARE-ALL-CLINY-EAR-LOTION-100ML-001', 'cliny-ear-care-lotion-100ml', 'Гель-лосьон Cliny для ухода за ушами животных, 100 мл', 'Средство для гигиенического ухода за ушами кошек и собак.', 2800.00::numeric, 10, 'all', 2, NULL::integer, 'assets/products/cliny-ear-care-lotion-100ml.webp',
     'Средство выпускается во флаконе объёмом 100 мл. Перед применением ознакомься с инструкцией производителя.'),
    ('toys', 'TOY-DOG-TENNIS-BALL-YELLOW-7CM-001', 'yellow-tennis-ball-dog-7cm', 'Теннисный мяч для собак, 7 см, жёлтый', 'Игрушка-мяч для апортировки и активных игр с собакой.', 2300.00::numeric, 18, 'dog', 3, NULL::integer, 'assets/products/yellow-tennis-ball-dog-7cm.webp',
     'Яркий жёлтый мяч диаметром 7 см легко заметить в траве. Подходит для игры в «принеси» на площадке.'),
    ('toys', 'TOY-CAT-CATNIP-20G-001', 'catnip-for-cats-20g', 'Кошачья мята, 20 г', 'Сухая кошачья мята для игр и обогащения среды питомца.', 1600.00::numeric, 15, 'cat', 3, NULL::integer, 'assets/products/catnip-for-cats-20g.webp',
     'Небольшое количество сухой мяты можно насыпать на когтеточку или положить внутрь подходящей игрушки. Пакет содержит 20 г.'),
    ('care', 'CARE-ALL-MPETS-SCISSORS-13327-001', 'mpets-straight-grooming-scissors-13327', 'Ножницы M-Pets для ухода за шерстью', 'Прямые ножницы для домашнего ухода за шерстью животных.', 1700.00::numeric, 11, 'all', 2, NULL::integer, 'assets/products/mpets-straight-grooming-scissors-13327.webp',
     'Прямые лезвия предназначены для аккуратного выравнивания длины шерсти. Храни ножницы закрытыми в отдельном чехле.')
) AS p(category_slug, sku, slug, name, description, price, stock_quantity,
       target_species, min_age_months, max_age_months, image_url, details)
JOIN categories AS c ON c.slug = p.category_slug
-- Replace only descriptions generated by the old seed. Preserve edits, stock and prices.
ON CONFLICT (sku) DO UPDATE SET
    short_description = COALESCE(products.short_description, EXCLUDED.short_description),
    image_url = CASE WHEN products.image_url IS NULL OR
      (EXCLUDED.image_url LIKE '%.webp' AND products.image_url = replace(EXCLUDED.image_url, '.webp', '.png'))
      OR (EXCLUDED.image_url LIKE '%.png' AND products.image_url = replace(EXCLUDED.image_url, '.png', '.jpg'))
      THEN EXCLUDED.image_url ELSE products.image_url END,
    description = CASE WHEN products.description LIKE
      EXCLUDED.short_description || ' % Минимальный возраст в месяцах — ' || products.min_age_months || '.'
      THEN EXCLUDED.description ELSE products.description END
WHERE products.short_description IS NULL OR products.image_url IS NULL
   OR (EXCLUDED.image_url LIKE '%.webp' AND products.image_url = replace(EXCLUDED.image_url, '.webp', '.png'))
   OR (EXCLUDED.image_url LIKE '%.png' AND products.image_url = replace(EXCLUDED.image_url, '.png', '.jpg'))
   OR products.description LIKE
      EXCLUDED.short_description || ' % Минимальный возраст в месяцах — ' || products.min_age_months || '.';

COMMIT;
