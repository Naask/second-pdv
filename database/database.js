// database/database.js
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

// Caminho para o arquivo do banco de dados
const dbPath = path.resolve(__dirname, 'lavanderia_ledger.db');

// Verifica se o arquivo do banco de dados já existe
const dbExists = fs.existsSync(dbPath);

// Cria uma nova instância do banco de dados ou conecta a uma existente
const db = new Database(dbPath, { verbose: console.log });

// Se o banco de dados não existia, inicializamos o schema
if (!dbExists) {
  console.log('Criando o schema do banco de dados pela primeira vez...');
  try {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    db.exec(schemaSql);
    console.log('Schema do banco de dados criado com sucesso.');
  } catch (error) {
    console.error('Erro ao criar o schema do banco de dados:', error);
    // Se a criação do schema falhar, removemos o arquivo de DB vazio para tentar de novo na próxima vez.
    fs.unlinkSync(dbPath);
    process.exit(1); // Encerra o processo se a inicialização do DB falhar
  }
} else {
  console.log('Conectado ao banco de dados existente.');
}

// Migrations: run on every startup against existing databases
function runMigrations() {
  db.pragma('foreign_keys = OFF');

  // --- Recovery: clean up any broken state from previous failed migrations ---
  const ordersOldExists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orders_old'").get();
  const ordersExists    = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orders'").get();

  if (!ordersExists && ordersOldExists) {
    // orders was renamed away but new table was never created — rename back
    db.prepare('ALTER TABLE orders_old RENAME TO orders').run();
  } else if (ordersExists && ordersOldExists) {
    // both exist: previous migration copied data but failed at DROP
    db.prepare('DROP TABLE orders_old').run();
  }

  // Clean up any half-created temp tables
  ['orders_new', 'order_items_new', 'order_payments_new'].forEach(t => {
    if (db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='${t}'`).get()) {
      db.prepare(`DROP TABLE ${t}`).run();
    }
  });

  // --- Migration 1: add CANCELADO to orders.execution_status CHECK constraint ---
  const ordersSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'").get()?.sql;
  if (ordersSql && !ordersSql.includes("'CANCELADO'")) {
    console.log('Migração 1: adicionando CANCELADO ao execution_status...');
    const m1 = db.transaction(() => {
      db.prepare(`
        CREATE TABLE orders_new (
          order_id         TEXT    PRIMARY KEY,
          customer_id      TEXT    NOT NULL,
          execution_status TEXT    NOT NULL DEFAULT 'AGUARDANDO_EXECUCAO'
            CHECK(execution_status IN (
              'AGUARDANDO_EXECUCAO','EM_EXECUCAO',
              'AGUARDANDO_RETIRADA','AGUARDANDO_ENTREGA',
              'CONCLUIDO','CANCELADO'
            )),
          payment_status   TEXT    NOT NULL DEFAULT 'AGUARDANDO_PAGAMENTO'
            CHECK(payment_status IN ('AGUARDANDO_PAGAMENTO','PAGO','PAGO_PARCIALMENTE')),
          total_amount     INTEGER NOT NULL DEFAULT 0,
          created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
          pickup_datetime  DATETIME,
          completed_at     DATETIME,
          paid_at          DATETIME,
          planned_wash_datetime DATETIME,
          actual_wash_datetime  DATETIME,
          planned_iron_datetime DATETIME,
          actual_iron_datetime  DATETIME,
          FOREIGN KEY (customer_id) REFERENCES customers (customer_id)
        )
      `).run();
      db.prepare('INSERT INTO orders_new SELECT * FROM orders').run();
      db.prepare('DROP TABLE orders').run();
      db.prepare('ALTER TABLE orders_new RENAME TO orders').run();
      db.prepare('CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id)').run();
    });
    m1();
    console.log('Migração 1 aplicada.');
  }

  // --- Migration 2: fix order_items FK if it was rewritten to reference orders_old ---
  const orderItemsSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='order_items'").get()?.sql;
  if (orderItemsSql && orderItemsSql.includes('orders_old')) {
    console.log('Migração 2: corrigindo FK de order_items...');
    const m2 = db.transaction(() => {
      db.prepare(`
        CREATE TABLE order_items_new (
          order_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
          order_id      TEXT    NOT NULL,
          product_id    INTEGER NOT NULL,
          quantity      REAL    NOT NULL,
          unit_price    INTEGER NOT NULL,
          total_price   INTEGER NOT NULL,
          FOREIGN KEY (order_id)   REFERENCES orders   (order_id)   ON DELETE CASCADE,
          FOREIGN KEY (product_id) REFERENCES products (product_id)
        )
      `).run();
      db.prepare('INSERT INTO order_items_new SELECT * FROM order_items').run();
      db.prepare('DROP TABLE order_items').run();
      db.prepare('ALTER TABLE order_items_new RENAME TO order_items').run();
      db.prepare('CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items (order_id)').run();
    });
    m2();
    console.log('Migração 2 aplicada.');
  }

  // --- Migration 3: fix order_payments FK if it was rewritten to reference orders_old ---
  const orderPaymentsSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='order_payments'").get()?.sql;
  if (orderPaymentsSql && orderPaymentsSql.includes('orders_old')) {
    console.log('Migração 3: corrigindo FK de order_payments...');
    const m3 = db.transaction(() => {
      db.prepare(`
        CREATE TABLE order_payments_new (
          payment_id TEXT    PRIMARY KEY,
          order_id   TEXT    NOT NULL,
          method     TEXT    NOT NULL CHECK(method IN ('SALDO','DINHEIRO','PIX','DEBITO','CREDITO')),
          amount     INTEGER NOT NULL,
          paid_at    DATETIME NOT NULL,
          FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE CASCADE
        )
      `).run();
      db.prepare('INSERT INTO order_payments_new SELECT * FROM order_payments').run();
      db.prepare('DROP TABLE order_payments').run();
      db.prepare('ALTER TABLE order_payments_new RENAME TO order_payments').run();
    });
    m3();
    console.log('Migração 3 aplicada.');
  }

  db.pragma('foreign_keys = ON');

  // New tables added after initial schema — safe to run every startup.
  db.prepare(`
    CREATE TABLE IF NOT EXISTS zones (
      zone_id    TEXT    PRIMARY KEY,
      short_id   TEXT    NOT NULL UNIQUE,
      name       TEXT    NOT NULL,
      type       TEXT    NOT NULL CHECK(type IN ('CABIDEIRO','PRATELEIRA','ESPECIAL')),
      capacity   INTEGER NOT NULL CHECK(capacity > 0),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  db.prepare(`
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
    )
  `).run();

  db.prepare('CREATE INDEX IF NOT EXISTS idx_slots_order_id    ON order_slots(order_id)').run();
  db.prepare('CREATE INDEX IF NOT EXISTS idx_slots_zone_status ON order_slots(zone_id, position, status)').run();

  db.prepare(`
    CREATE TABLE IF NOT EXISTS operators (
      operator_id TEXT PRIMARY KEY,
      name        TEXT    NOT NULL,
      pin_hash    TEXT    NOT NULL,
      is_active   INTEGER NOT NULL DEFAULT 1,
      created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `).run();

  db.prepare(`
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
    )
  `).run();

  db.prepare('CREATE INDEX IF NOT EXISTS idx_audit_order_id ON order_audit_log (order_id)').run();

  // --- Migration 4: add customer_notes and internal_notes to orders ---
  const hasCustomerNotes = db.prepare("SELECT 1 FROM pragma_table_info('orders') WHERE name='customer_notes'").get();
  if (!hasCustomerNotes) {
    db.prepare('ALTER TABLE orders ADD COLUMN customer_notes TEXT').run();
    db.prepare('ALTER TABLE orders ADD COLUMN internal_notes TEXT').run();
    console.log('Migração 4: adicionadas colunas customer_notes e internal_notes.');
  }
}

runMigrations();

// Garante que o banco de dados será fechado corretamente ao sair do processo
process.on('exit', () => db.close());
process.on('SIGHUP', () => process.exit(128 + 1));
process.on('SIGINT', () => process.exit(128 + 2));
process.on('SIGTERM', () => process.exit(128 + 15));

// Exporta a instância do banco de dados para ser usada em outras partes da aplicação
module.exports = db;