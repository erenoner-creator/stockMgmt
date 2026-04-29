const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'dev.db');

const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS warehouses (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location_code TEXT NOT NULL UNIQUE,
      total_capacity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shelves (
      id TEXT PRIMARY KEY,
      warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
      shelf_label TEXT NOT NULL,
      category_type TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id),
      shelf_id TEXT NOT NULL REFERENCES shelves(id),
      quantity INTEGER NOT NULL DEFAULT 0 CHECK(quantity >= 0),
      last_updated TEXT NOT NULL,
      UNIQUE(product_id, shelf_id)
    );

    CREATE TABLE IF NOT EXISTS stock_logs (
      id TEXT PRIMARY KEY,
      inventory_id TEXT NOT NULL REFERENCES inventory(id),
      movement_type TEXT NOT NULL CHECK(movement_type IN ('IN','OUT','TRANSFER')),
      quantity_changed INTEGER NOT NULL,
      timestamp TEXT NOT NULL
    );
  `);
}

module.exports = { db, initSchema };
