const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();

// POST / — transfer stock between shelves
router.post('/', (req, res) => {
  const { product_id, from_shelf_id, to_shelf_id, quantity } = req.body;

  if (!product_id || !from_shelf_id || !to_shelf_id || quantity === undefined) {
    return res.status(400).json({ error: 'product_id, from_shelf_id, to_shelf_id, and quantity are required' });
  }

  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }

  if (from_shelf_id === to_shelf_id) {
    return res.status(400).json({ error: 'from_shelf_id and to_shelf_id must be different' });
  }

  const product = db.prepare('SELECT id FROM products WHERE id = ? AND is_deleted = 0').get(product_id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const fromShelf = db.prepare('SELECT id FROM shelves WHERE id = ?').get(from_shelf_id);
  if (!fromShelf) return res.status(404).json({ error: 'Source shelf not found' });

  const toShelf = db.prepare('SELECT id FROM shelves WHERE id = ?').get(to_shelf_id);
  if (!toShelf) return res.status(404).json({ error: 'Destination shelf not found' });

  const now = new Date().toISOString();

  let result;
  try {
    result = db.transaction(() => {
      // Lock and fetch source inventory
      const source = db.prepare(
        'SELECT * FROM inventory WHERE product_id = ? AND shelf_id = ?'
      ).get(product_id, from_shelf_id);

      if (!source) {
        const err = new Error('No inventory found for source shelf');
        err.statusCode = 422;
        throw err;
      }

      if (source.quantity < quantity) {
        const err = new Error(`Insufficient quantity: available ${source.quantity}, requested ${quantity}`);
        err.statusCode = 422;
        throw err;
      }

      // Subtract from source
      db.prepare(
        'UPDATE inventory SET quantity = quantity - ?, last_updated = ? WHERE id = ?'
      ).run(quantity, now, source.id);

      // Add to destination (create if not exists)
      let dest = db.prepare(
        'SELECT * FROM inventory WHERE product_id = ? AND shelf_id = ?'
      ).get(product_id, to_shelf_id);

      if (dest) {
        db.prepare(
          'UPDATE inventory SET quantity = quantity + ?, last_updated = ? WHERE id = ?'
        ).run(quantity, now, dest.id);
        dest = db.prepare('SELECT * FROM inventory WHERE id = ?').get(dest.id);
      } else {
        const newId = uuidv4();
        db.prepare(
          'INSERT INTO inventory (id, product_id, shelf_id, quantity, last_updated) VALUES (?, ?, ?, ?, ?)'
        ).run(newId, product_id, to_shelf_id, quantity, now);
        dest = db.prepare('SELECT * FROM inventory WHERE id = ?').get(newId);
      }

      const updatedSource = db.prepare('SELECT * FROM inventory WHERE id = ?').get(source.id);

      // Create OUT log for source
      db.prepare(
        'INSERT INTO stock_logs (id, inventory_id, movement_type, quantity_changed, timestamp) VALUES (?, ?, ?, ?, ?)'
      ).run(uuidv4(), source.id, 'OUT', quantity, now);

      // Create IN log for destination
      db.prepare(
        'INSERT INTO stock_logs (id, inventory_id, movement_type, quantity_changed, timestamp) VALUES (?, ?, ?, ?, ?)'
      ).run(uuidv4(), dest.id, 'IN', quantity, now);

      return {
        source: {
          inventory_id: updatedSource.id,
          shelf_id: updatedSource.shelf_id,
          product_id: updatedSource.product_id,
          quantity: updatedSource.quantity
        },
        destination: {
          inventory_id: dest.id,
          shelf_id: dest.shelf_id,
          product_id: dest.product_id,
          quantity: dest.quantity
        }
      };
    })();
  } catch (err) {
    if (err.statusCode === 422) {
      return res.status(422).json({ error: err.message });
    }
    throw err;
  }

  res.json(result);
});

module.exports = router;
