CREATE TABLE IF NOT EXISTS customers (
    customer_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS products (
    product_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    category TEXT NOT NULL,
    unit_of_measure TEXT NOT NULL DEFAULT 'UN'
);

-- Tabela de Pedidos (ATUALIZADA)
CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    
    execution_status TEXT NOT NULL DEFAULT 'AGUARDANDO_EXECUCAO' CHECK(execution_status IN ('AGUARDANDO_EXECUCAO', 'EM_EXECUCAO', 'AGUARDANDO_RETIRADA', 'AGUARDANDO_ENTREGA', 'CONCLUIDO', 'CANCELADO')),
    
    payment_status TEXT NOT NULL DEFAULT 'AGUARDANDO_PAGAMENTO' CHECK(payment_status IN ('AGUARDANDO_PAGAMENTO', 'PAGO', 'PAGO_PARCIALMENTE')),
    total_amount INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    pickup_datetime DATETIME,
    completed_at DATETIME,
    paid_at DATETIME,

    -- Colunas de Planeamento
    planned_wash_datetime DATETIME,
    actual_wash_datetime DATETIME,
    planned_iron_datetime DATETIME,
    actual_iron_datetime DATETIME,

    -- Observações
    customer_notes TEXT,
    internal_notes TEXT,

    FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
);

CREATE TABLE IF NOT EXISTS order_items (
    order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    product_id INTEGER NOT NULL,
    quantity REAL NOT NULL,
    unit_price INTEGER NOT NULL,
    total_price INTEGER NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products (product_id)
);

-- Tabela do Livro-Razão (Ledger)
CREATE TABLE IF NOT EXISTS ledger_transactions (
    transaction_id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    transaction_type TEXT NOT NULL CHECK(transaction_type IN (
        'SALE', 'PAYMENT_RECEIVED', 'BONUS_ADDED', 'DISCOUNT_APPLIED',
        'BALANCE_CORRECTION_CREDIT', 'BALANCE_CORRECTION_DEBIT'
    )),
    description TEXT NOT NULL,
    amount INTEGER NOT NULL,
    metadata TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
);

/* Adicionado para suportar preços específicos por cliente */
CREATE TABLE IF NOT EXISTS customer_prices (
    customer_price_id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id TEXT NOT NULL,
    product_id INTEGER NOT NULL,
    price INTEGER NOT NULL, -- O preço especial do produto para este cliente
    FOREIGN KEY (customer_id) REFERENCES customers (customer_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products (product_id) ON DELETE CASCADE,
    UNIQUE(customer_id, product_id) -- Garante que não haja preços duplicados para o mesmo item/cliente
);

CREATE TABLE IF NOT EXISTS order_payments (
    payment_id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    method TEXT NOT NULL CHECK(method IN ('SALDO', 'DINHEIRO', 'PIX', 'DEBITO', 'CREDITO')),
    amount INTEGER NOT NULL,
    paid_at DATETIME NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS zones (
    zone_id    TEXT    PRIMARY KEY,
    short_id   TEXT    NOT NULL UNIQUE,
    name       TEXT    NOT NULL,
    type       TEXT    NOT NULL CHECK(type IN ('CABIDEIRO','PRATELEIRA','ESPECIAL')),
    capacity   INTEGER NOT NULL CHECK(capacity > 0),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_slots (
    slot_id      TEXT    PRIMARY KEY,
    order_id     TEXT    NOT NULL,
    zone_id      TEXT    NOT NULL,
    position     TEXT    NOT NULL,
    description  TEXT,
    status       TEXT    NOT NULL DEFAULT 'ATIVO' CHECK(status IN ('ATIVO','COLETADO','LIBERADO')),
    collected_at DATETIME,
    released_at  DATETIME,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(order_id),
    FOREIGN KEY (zone_id)  REFERENCES zones(zone_id)
);

CREATE INDEX IF NOT EXISTS idx_slots_order_id    ON order_slots(order_id);
CREATE INDEX IF NOT EXISTS idx_slots_zone_status ON order_slots(zone_id, position, status);

CREATE TABLE IF NOT EXISTS operators (
    operator_id TEXT PRIMARY KEY,
    name        TEXT    NOT NULL,
    pin_hash    TEXT    NOT NULL,
    is_active   INTEGER NOT NULL DEFAULT 1,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_audit_log (
    log_id        TEXT PRIMARY KEY,
    order_id      TEXT NOT NULL,
    operator_id   TEXT,
    operator_name TEXT,
    action        TEXT NOT NULL,
    details       TEXT,
    timestamp     DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id)    REFERENCES orders    (order_id),
    FOREIGN KEY (operator_id) REFERENCES operators (operator_id)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_ledger_customer_id ON ledger_transactions (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (name);
CREATE INDEX IF NOT EXISTS idx_audit_order_id ON order_audit_log (order_id);