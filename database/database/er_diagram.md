# ER-диаграмма базы данных Animal Care

```mermaid
erDiagram
    users ||--o{ pets : "владеет (1:N)"
    users ||--|| cart : "имеет корзину (1:1)"
    cart ||--o{ cart_items : "содержит (1:N)"
    products ||--o{ cart_items : "добавлен в (1:N)"
    users ||--o{ orders : "оформляет (1:N)"
    orders ||--o{ order_items : "включает (1:N)"
    products ||--o{ order_items : "заказан в (1:N)"

    users {
        serial id PK
        varchar name
        varchar email UK
        text password_hash
        varchar phone
        timestamptz created_at
    }

    pets {
        serial id PK
        int user_id FK
        varchar name
        varchar species
        varchar breed
        int age_months
        numeric weight_kg
        text notes
        timestamptz created_at
    }

    products {
        serial id PK
        varchar name
        text description
        varchar category
        varchar pet_type
        numeric price
        int stock
        text image_url
        timestamptz created_at
    }

    cart {
        serial id PK
        int user_id FK,UK
        timestamptz updated_at
    }

    cart_items {
        serial id PK
        int cart_id FK
        int product_id FK
        int quantity
    }

    orders {
        serial id PK
        int user_id FK
        varchar customer_name
        varchar phone
        text delivery_address
        text comment
        numeric total_amount
        varchar status
        timestamptz created_at
    }

    order_items {
        serial id PK
        int order_id FK
        int product_id FK
        int quantity
        numeric price_at_purchase
    }
```

## Связи таблиц для защиты
- **`users` → `pets` (1:N):** у одного покупателя может быть несколько питомцев для подбора товаров.
- **`users` → `cart` (1:1) и `cart` → `cart_items` (1:N):** одна корзина на покупателя, позиции уникальны по паре `(cart_id, product_id)`.
- **`users` → `orders` (1:N) и `orders` → `order_items` (1:N):** при оформлении заказа строки попадают в `order_items` с сохранённой ценой `price_at_purchase`.
