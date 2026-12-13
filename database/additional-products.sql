-- Additive, idempotent catalog expansion for an existing development database.
-- New rows only: existing products and admin-edited values are preserved.
BEGIN;

INSERT INTO products (
    category_id, sku, slug, name, description, price, stock_quantity,
    target_species, min_age_months, max_age_months, image_url, is_active
)
SELECT c.id, p.sku, p.slug, p.name, p.description, p.price, p.stock_quantity,
       p.target_species, p.min_age_months, p.max_age_months, p.image_url, true
FROM (VALUES
    ('food', 'FOOD-CAT-CIAO-MAGURO-001', 'ciao-pouch-tuna-maguro-shirasu-40g', 'Влажный корм CIAO Pouch с тунцом магуро, куриным филе и ширасу, 40 г', 'Порционный влажный корм CIAO с тунцом, курицей и ширасу для взрослых кошек.', 700.00::numeric, 12, 'cat', 12, NULL::integer, NULL::text),
    ('care', 'CARE-CAT-KOYANI-LITTER-001', 'koyani-composite-clay-silica-litter', 'Наполнитель Koyani из композитной глины и силикагеля', 'Комбинированный наполнитель для кошачьего туалета.', 1830.00::numeric, 20, 'cat', 1, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-PINK-MOMENTS-PUREE-001', 'pink-moments-salmon-chicken-tuna-75g', 'Лакомство-пюре Pink Moments с лососем, курицей и тунцом, 75 г', 'Нежное порционное лакомство-пюре для кошек.', 1535.00::numeric, 16, 'cat', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-DOG-COMPLIMENT-RABBIT-DUCK-001', 'compliment-rabbit-ears-duck-90g', 'Лакомство Compliment для собак: кроличьи уши с уткой, 90 г', 'Жевательное мясное лакомство для собак.', 1785.00::numeric, 8, 'dog', 3, NULL::integer, NULL::text),
    ('food', 'FOOD-DOG-GREEDY-DUCK-PEAR-18KG-001', 'greedy-family-duck-pear-dog-18kg', 'Корм Greedy Family с уткой и грушей для собак, 1,8 кг', 'Беззерновой запечённый полнорационный корм для взрослых собак и щенков.', 17990.00::numeric, 5, 'dog', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-DOG-PINK365-LAMB-TUNA-400G-001', 'pink-365-lamb-tuna-dog-400g', 'Консервы Pink 365 для собак «Ягнёнок с тунцом», 400 г', 'Полнорационные влажные консервы для собак.', 3115.00::numeric, 10, 'dog', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-GREEDY-DUCK-COD-15KG-001', 'greedy-family-duck-cod-cat-15kg', 'Корм Greedy Family с уткой и треской для кошек, 1,5 кг', 'Беззерновой запечённый корм для взрослых кошек и котят.', 17990.00::numeric, 9, 'cat', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-INABA-CHURU-RENAL-001', 'inaba-ciao-churu-kidney-care-cat', 'Лакомство-пюре INABA CIAO Churu для кошек, куриное филе', 'Порционное кремовое лакомство для кошек.', 1900.00::numeric, 8, 'cat', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-PINK-MEGA3-15KG-001', 'pink-mega3-cat-food-15kg', 'Сухой корм Pink MEGA 3 с курицей для кошек, 1,5 кг', 'Полнорационный сухой корм для взрослых кошек.', 18610.00::numeric, 7, 'cat', 12, NULL::integer, NULL::text),
    ('food', 'FOOD-DOG-DOG-LUNCH-BEEF-PUMPKIN-750G-001', 'dog-lunch-beef-pumpkin-750g', 'Консервы Dog Lunch для собак с говядиной и тыквой, 750 г', 'Влажный корм для собак с говядиной и тыквой в соусе.', 1040.00::numeric, 0, 'dog', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-PADDY-TIME-DIGESTION-40G-001', 'paddy-time-digestion-puree-cat-40g', 'Лакомство-пюре Paddy Time для кошек с треской, курицей и уткой, 40 г', 'Функциональное порционное лакомство для кошек.', 1415.00::numeric, 0, 'cat', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-TURKEY-PUREE-10X15G-001', 'turkey-puree-cat-treat-10x15g', 'Лакомство-пюре с индейкой для кошек, 10 × 15 г', 'Набор порционных лакомств-пюре для кошек.', 1700.00::numeric, 15, 'cat', 2, NULL::integer, NULL::text),
    ('care', 'CARE-CAT-CAT-GRASS-50G-001', 'cat-grass-seed-mix-50g', 'Трава для кошек, смесь семян, 50 г', 'Смесь для выращивания домашней травы для кошек.', 4150.00::numeric, 12, 'cat', 2, NULL::integer, NULL::text),
    ('food', 'FOOD-DOG-BEEF-TREATS-650G-001', 'dog-beef-snack-650g', 'Мясное лакомство для собак, 650 г', 'Жевательное мясное лакомство для поощрения собак.', 3550.00::numeric, 8, 'dog', 3, NULL::integer, NULL::text),
    ('food', 'FOOD-CAT-LAMB-PUREE-10X15G-001', 'lamb-puree-cat-treat-10x15g', 'Лакомство-пюре с ягнёнком для кошек, 10 × 15 г', 'Набор порционных лакомств-пюре для кошек.', 550.00::numeric, 14, 'cat', 2, NULL::integer, NULL::text),
    ('toys', 'TOY-DOG-PLANT-FIBER-BALL-001', 'plant-fiber-ball-dog-toy', 'Игрушка-мяч из растительного волокна для собак', 'Мяч для самостоятельной игры и активности собаки.', 8000.00::numeric, 6, 'dog', 3, NULL::integer, NULL::text),
    ('accessories', 'ACC-ALL-HISTOTREE-COMB-9202-001', 'histotree-comb-9202-red', 'Расчёска HistoTree 9202, красная', 'Расчёска для ухода за шерстью домашних животных.', 2000.00::numeric, 10, 'all', 2, NULL::integer, NULL::text),
    ('accessories', 'ACC-CAT-LITTER-TRAY-SCOOP-001', 'cat-litter-tray-scoop-purple', 'Лоток для кошек с бортиком и совком, фиолетовый', 'Туалет-лоток для кошек с бортиком и совком.', 6500.00::numeric, 6, 'cat', 2, NULL::integer, NULL::text),
    ('accessories', 'ACC-DOG-PANDA-LEASH-2M-001', 'panda-nylon-dog-leash-jp142504l-2m', 'Поводок PANDA JP142504L, нейлон, 2 м', 'Нейлоновый поводок для прогулок с собакой.', 6350.00::numeric, 8, 'dog', 3, NULL::integer, NULL::text),
    ('accessories', 'ACC-DOG-COLLAR-ORANGE-S-001', 'orange-walking-collar-dog-size-s', 'Ошейник для прогулок, размер S, оранжевый', 'Регулируемый ошейник для собак мелких пород.', 2350.00::numeric, 12, 'dog', 3, NULL::integer, NULL::text),
    ('accessories', 'ACC-DOG-HARNESS-LEASH-ORANGE-M-001', 'orange-dog-harness-leash-size-m', 'Шлейка с поводком для собак, размер M, оранжевая', 'Комплект для прогулок: шлейка и поводок для собаки.', 20000.00::numeric, 4, 'dog', 3, NULL::integer, NULL::text),
    ('care', 'CARE-ALL-SHOWSTYLE-SHAMPOO-SHORT-001', 'show-style-short-coat-shampoo-5l', 'Шампунь Show Style для короткой шерсти, 5 л', 'Шампунь для ухода за короткой шерстью собак.', 1600.00::numeric, 5, 'all', 2, NULL::integer, NULL::text),
    ('care', 'CARE-CAT-RICHCAT-NEUTRAL-LITTER-4L-001', 'rich-cat-neutral-silica-litter-4l', 'Силикагелевый наполнитель RICH CAT, нейтральный, 4 л', 'Впитывающий силикагелевый наполнитель для кошачьего туалета.', 2250.00::numeric, 20, 'cat', 1, NULL::integer, NULL::text),
    ('accessories', 'ACC-DOG-COLLAR-BLUE-S-001', 'blue-walking-collar-dog-size-s', 'Ошейник для прогулок, размер S, голубой', 'Ошейник для собак мелких пород.', 830.00::numeric, 16, 'dog', 3, NULL::integer, NULL::text),
    ('toys', 'TOY-CAT-FEATHER-TEASER-PLASTIC-001', 'plastic-feather-teaser-cat', 'Дразнилка с перьями для кошек, пластик', 'Игрушка-удочка для совместной игры с кошкой.', 4900.00::numeric, 8, 'cat', 2, NULL::integer, NULL::text),
    ('care', 'CARE-ALL-HELLOPET-SLICKER-SMALL-001', 'hello-pet-small-slicker-brush', 'Пуходёрка Hello PET, малая', 'Щётка-пуходёрка для ухода за шерстью животных.', 1000.00::numeric, 14, 'all', 2, NULL::integer, NULL::text),
    ('care', 'CARE-ALL-CLINY-EAR-LOTION-100ML-001', 'cliny-ear-care-lotion-100ml', 'Гель-лосьон Cliny для ухода за ушами животных, 100 мл', 'Средство для гигиенического ухода за ушами кошек и собак.', 2800.00::numeric, 10, 'all', 2, NULL::integer, NULL::text),
    ('toys', 'TOY-DOG-TENNIS-BALL-YELLOW-7CM-001', 'yellow-tennis-ball-dog-7cm', 'Теннисный мяч для собак, 7 см, жёлтый', 'Игрушка-мяч для апортировки и активных игр с собакой.', 2300.00::numeric, 18, 'dog', 3, NULL::integer, NULL::text),
    ('toys', 'TOY-CAT-CATNIP-20G-001', 'catnip-for-cats-20g', 'Кошачья мята, 20 г', 'Сухая кошачья мята для игр и обогащения среды питомца.', 1600.00::numeric, 15, 'cat', 3, NULL::integer, NULL::text),
    ('care', 'CARE-ALL-MPETS-SCISSORS-13327-001', 'mpets-straight-grooming-scissors-13327', 'Ножницы M-Pets для ухода за шерстью', 'Прямые ножницы для домашнего ухода за шерстью животных.', 1700.00::numeric, 11, 'all', 2, NULL::integer, NULL::text)
) AS p(category_slug, sku, slug, name, description, price, stock_quantity,
       target_species, min_age_months, max_age_months, image_url)
JOIN categories AS c ON c.slug = p.category_slug
ON CONFLICT (sku) DO NOTHING;

COMMIT;
