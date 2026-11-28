-- 013_orders.sql — покупки в магазине (ЛР13). Скрипт можно запускать повторно: он ничего не сломает.
-- ВАЖНО: таблица `orders` в этом проекте уже занята оптовыми ЗАЯВКАМИ (форма «Оптовая заявка»),
-- поэтому заказы корзины живут в shop_orders / shop_order_items — старые данные не затрагиваются.
BEGIN;

-- остаток товара; CHECK — последняя линия защиты от «минус 3 банок мёда»
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock integer NOT NULL DEFAULT 0;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_stock_check;
ALTER TABLE products ADD CONSTRAINT products_stock_check CHECK (stock >= 0);

CREATE TABLE IF NOT EXISTS shop_orders (
    id         serial PRIMARY KEY,
    buyer_id   integer NOT NULL REFERENCES users(id),
    status     text NOT NULL DEFAULT 'new'
               CHECK (status IN ('new', 'confirmed', 'shipped', 'cancelled')),
    total      integer NOT NULL CHECK (total >= 0),
    address    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- позиции заказа; price — цена НА МОМЕНТ заказа, а не ссылка на текущую цену товара
CREATE TABLE IF NOT EXISTS shop_order_items (
    order_id   integer NOT NULL REFERENCES shop_orders(id) ON DELETE CASCADE,
    product_id integer NOT NULL REFERENCES products(id),
    quantity   integer NOT NULL CHECK (quantity > 0),
    price      integer NOT NULL CHECK (price >= 0),
    PRIMARY KEY (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS shop_orders_buyer_id_idx ON shop_orders (buyer_id);
CREATE INDEX IF NOT EXISTS shop_order_items_product_id_idx ON shop_order_items (product_id);

COMMIT;
