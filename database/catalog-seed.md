# Seed catalog handoff

`database/seed.sql` is compatible with `database/schema.sql` and creates exactly 10 products in four categories. It is for development only; rerunning it restores the seeded product values and stock quantities. Image paths are relative to `frontend/` and point to local files checked into the repository.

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
