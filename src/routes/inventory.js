const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();

// GET / — joined view
router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT
      inv.id          AS inventory_id,
      p.id            AS product_id,
      p.name          AS product_name,
      p.sku           AS sku,
      w.id            AS warehouse_id,
      w.name          AS warehouse_name,
      s.id            AS shelf_id,
      s.shelf_label   AS shelf_label,
      inv.quantity    AS quantity,
      inv.last_updated AS last_updated
    FROM inventory inv
    JOIN products p ON p.id = inv.product_id
    JOIN shelves s  ON s.id = inv.shelf_id
    JOIN warehouses w ON w.id = s.warehouse_id
    WHERE p.is_deleted = 0
    ORDER BY inv.last_updated DESC
  `).all();

  res.json(rows);
});

// POST /intake — add stock
router.post('/intake', (req, res) => {
  const { product_id, shelf_id, quantity } = req.body;

  if (!product_id || !shelf_id || quantity === undefined) {
    return res.status(400).json({ error: 'product_id, shelf_id, and quantity are required' });
  }

  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }

  const product = db.prepare('SELECT id FROM products WHERE id = ? AND is_deleted = 0').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const shelf = db.prepare('SELECT id FROM shelves WHERE id = ?').get(shelf_id);
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' });

  const now = new Date().toISOString();

  const intake = db.transaction(() => {
    let record = db.prepare('SELECT * FROM inventory WHERE product_id = ? AND shelf_id = ?').get(product_id, shelf_id);

    if (record) {
      db.prepare(
        'UPDATE inventory SET quantity = quantity + ?, last_updated = ? WHERE id = ?'
      ).run(quantity, now, record.id);
      record = db.prepare('SELECT * FROM inventory WHERE id = ?').get(record.id);
    } else {
      const newId = uuidv4();
      db.prepare(
        'INSERT INTO inventory (id, product_id, shelf_id, quantity, last_updated) VALUES (?, ?, ?, ?, ?)'
      ).run(newId, product_id, shelf_id, quantity, now);
      record = db.prepare('SELECT * FROM inventory WHERE id = ?').get(newId);
    }

    const logId = uuidv4();
    db.prepare(
      'INSERT INTO stock_logs (id, inventory_id, movement_type, quantity_changed, timestamp) VALUES (?, ?, ?, ?, ?)'
    ).run(logId, record.id, 'IN', quantity, now);

    return record;
  });

  const result = intake();
  res.status(201).json(result);
});

// GET /:id
router.get('/:id', (req, res) => {
  const record = db.prepare(`
    SELECT
      inv.id          AS inventory_id,
      p.id            AS product_id,
      p.name          AS product_name,
      p.sku           AS sku,
      w.id            AS warehouse_id,
      w.name          AS warehouse_name,
      s.id            AS shelf_id,
      s.shelf_label   AS shelf_label,
      inv.quantity    AS quantity,
      inv.last_updated AS last_updated
    FROM inventory inv
    JOIN products p ON p.id = inv.product_id
    JOIN shelves s  ON s.id = inv.shelf_id
    JOIN warehouses w ON w.id = s.warehouse_id
    WHERE inv.id = ?
  `).get(req.params.id);

  if (!record) return res.status(404).json({ error: 'Inventory record not found' });
  res.json(record);
});

module.exports = router;
