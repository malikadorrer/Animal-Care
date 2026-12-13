# Seed catalog handoff

`database/seed.sql` is compatible with `database/schema.sql` and creates 40 products in four categories. The original 10 products have local product photos. The 30 added products use the storefront built-in category icon fallback until dedicated photos are supplied. `database/additional-products.sql` adds only those 30 rows to an existing development database and is safe to rerun; it does not overwrite existing or admin-edited products. `seed.sql` is for a fresh/demo reset and restores seeded product values and stock.

| SKU | Product | Category | Pet / age, months | Price, ₸ | Stock | Image file |
| --- | --- | --- | --- | ---: | ---: | --- |
| `FOOD-DOG-GRANDORF-001` | Сухой корм Grandorf для взрослых собак, 3 кг | food | dog / 12+ | 14,500 | 25 | `assets/products/grandorf-adult-dog-3kg.jpg` |
| `FOOD-CAT-ROYAL-CANIN-KITTEN-001` | Сухой корм Royal Canin Kitten для котят, 2 кг | food | cat / 0–12 | 11,200 | 18 | `assets/products/royal-canin-kitten-2kg.jpg` |
| `FOOD-CAT-PROPLAN-SALMON-001` | Влажный корм Pro Plan Sterilised с лососем, 85 г | food | cat / 12+ | 650 | 120 | `assets/products/pro-plan-sterilised-cat-salmon-85g.jpg` |
| `FOOD-CAT-PROPLAN-GI-001` | Влажный корм Pro Plan Gastrointestinal с курицей, 85 г | food | cat / 12+ | 1,100 | 10 | `assets/products/food-proplan-gastrointestinal-chicken-85g.jpg` |
| `TOY-CAT-FEATHER-001` | Игрушка-дразнилка с перьями для кошек | toys | cat / 2+ | 2,300 | 40 | `assets/products/feather-teaser-cat.jpg` |
| `TOY-DOG-ROPE-001` | Прочный канат-игрушка для собак, 30 см | toys | dog / 3+ | 3,100 | 30 | `assets/products/rope-toy-dog-30cm.jpg` |
| `TOY-DOG-TRIXIE-DUMBBELL-001` | Резиновая игрушка Trixie «Гантель», 15 см | toys | dog / 3+ | 1,990 | 0 | `assets/products/toy-trixie-dumbbell-15cm.jpg` |
| `CARE-ALL-SHAMPOO-001` | Гипоаллергенный шампунь с алоэ, 300 мл | care | all / 2+ | 4,200 | 15 | `assets/products/hypoallergenic-shampoo.jpg` |
| `ACC-ALL-DOUBLE-BOWLS-001` | Двойная керамическая миска на подставке | accessories | all / 0+ | 7,800 | 12 | `assets/products/double-bowls-stand.jpg` |
| `ACC-CAT-CARRIER-M-001` | Пластиковая переноска с металлической дверцей, размер M | accessories | cat / 2+ | 16,900 | 2 | `assets/products/carrier-metal-door-size-m.jpg` |

Age bounds are inclusive: `min_age_months` is the lower bound, `max_age_months` is the upper bound, and `NULL` means no upper limit. Universal products use `target_species = 'all'`. The Trixie toy has zero stock so the storefront can verify the unavailable state.

Run `database/schema.sql`, then `database/seed.sql`. All listed image paths are relative to `frontend/` and are checked into `frontend/assets/products/`.

## Дополнительно добавлены 30 товаров

У новых позиций `image_url` оставлен пустым: витрина использует локальную иконку категории, чтобы не показывать сломанные внешние фото. У двух товаров остаток равен нулю для проверки состояния «Нет в наличии».

| SKU | Товар | Категория | Кому | Цена, ₸ | Остаток |
| --- | --- | --- | --- | ---: | ---: |
| `FOOD-CAT-CIAO-MAGURO-001` | CIAO Pouch тунец и куриное филе, 40 г | food | cat | 700 | 12 |
| `CARE-CAT-KOYANI-LITTER-001` | Koyani композитный наполнитель | care | cat | 1 830 | 20 |
| `FOOD-CAT-PINK-MOMENTS-PUREE-001` | Pink Moments пюре с лососем, курицей и тунцом, 75 г | food | cat | 1 535 | 16 |
| `FOOD-DOG-COMPLIMENT-RABBIT-DUCK-001` | Compliment: кроличьи уши с уткой, 90 г | food | dog | 1 785 | 8 |
| `FOOD-DOG-GREEDY-DUCK-PEAR-18KG-001` | Greedy Family утка и груша, 1,8 кг | food | dog | 17 990 | 5 |
| `FOOD-DOG-PINK365-LAMB-TUNA-400G-001` | Pink 365 ягнёнок с тунцом, 400 г | food | dog | 3 115 | 10 |
| `FOOD-CAT-GREEDY-DUCK-COD-15KG-001` | Greedy Family утка и треска, 1,5 кг | food | cat | 17 990 | 9 |
| `FOOD-CAT-INABA-CHURU-RENAL-001` | INABA CIAO Churu, куриное филе | food | cat | 1 900 | 8 |
| `FOOD-CAT-PINK-MEGA3-15KG-001` | Pink MEGA 3 с курицей, 1,5 кг | food | cat | 18 610 | 7 |
| `FOOD-DOG-DOG-LUNCH-BEEF-PUMPKIN-750G-001` | Dog Lunch говядина и тыква, 750 г | food | dog | 1 040 | 0 |
| `FOOD-CAT-PADDY-TIME-DIGESTION-40G-001` | Paddy Time функциональное пюре, 40 г | food | cat | 1 415 | 0 |
| `FOOD-CAT-TURKEY-PUREE-10X15G-001` | Пюре с индейкой для кошек, 10 × 15 г | food | cat | 1 700 | 15 |
| `CARE-CAT-CAT-GRASS-50G-001` | Трава для кошек, смесь семян, 50 г | care | cat | 4 150 | 12 |
| `FOOD-DOG-BEEF-TREATS-650G-001` | Мясное лакомство для собак, 650 г | food | dog | 3 550 | 8 |
| `FOOD-CAT-LAMB-PUREE-10X15G-001` | Пюре с ягнёнком для кошек, 10 × 15 г | food | cat | 550 | 14 |
| `TOY-DOG-PLANT-FIBER-BALL-001` | Мяч из растительного волокна для собак | toys | dog | 8 000 | 6 |
| `ACC-ALL-HISTOTREE-COMB-9202-001` | Расчёска HistoTree 9202 | accessories | all | 2 000 | 10 |
| `ACC-CAT-LITTER-TRAY-SCOOP-001` | Лоток с бортиком и совком | accessories | cat | 6 500 | 6 |
| `ACC-DOG-PANDA-LEASH-2M-001` | Поводок PANDA, 2 м | accessories | dog | 6 350 | 8 |
| `ACC-DOG-COLLAR-ORANGE-S-001` | Оранжевый ошейник для прогулок, S | accessories | dog | 2 350 | 12 |
| `ACC-DOG-HARNESS-LEASH-ORANGE-M-001` | Оранжевая шлейка с поводком, M | accessories | dog | 20 000 | 4 |
| `CARE-ALL-SHOWSTYLE-SHAMPOO-SHORT-001` | Show Style шампунь для короткой шерсти, 5 л | care | all | 1 600 | 5 |
| `CARE-CAT-RICHCAT-NEUTRAL-LITTER-4L-001` | RICH CAT силикагелевый наполнитель, 4 л | care | cat | 2 250 | 20 |
| `ACC-DOG-COLLAR-BLUE-S-001` | Голубой ошейник для прогулок, S | accessories | dog | 830 | 16 |
| `TOY-CAT-FEATHER-TEASER-PLASTIC-001` | Пластиковая дразнилка с перьями | toys | cat | 4 900 | 8 |
| `CARE-ALL-HELLOPET-SLICKER-SMALL-001` | Пуходёрка Hello PET, малая | care | all | 1 000 | 14 |
| `CARE-ALL-CLINY-EAR-LOTION-100ML-001` | Cliny гель-лосьон для ушей, 100 мл | care | all | 2 800 | 10 |
| `TOY-DOG-TENNIS-BALL-YELLOW-7CM-001` | Жёлтый теннисный мяч для собак, 7 см | toys | dog | 2 300 | 18 |
| `TOY-CAT-CATNIP-20G-001` | Кошачья мята, 20 г | toys | cat | 1 600 | 15 |
| `CARE-ALL-MPETS-SCISSORS-13327-001` | Прямые ножницы M-Pets для ухода | care | all | 1 700 | 11 |

Цены и наименования сверены с публичными каталогами [Zoolemur.kz](https://zoolemur.kz/) и [Ayanmarket](https://ayanmarket.kz/shou-sharm-1230/zootovary-269?page=2) 13 декабря 2026 года; перед реальными продажами их следует проверить повторно.
