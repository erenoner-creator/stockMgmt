const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();

// GET / — list all shelves, optionally filtered by warehouse_id
router.get('/', (req, res) => {
  const { warehouse_id } = req.query;

  let shelves;
  if (warehouse_id) {
    shelves = db.prepare('SELECT * FROM shelves WHERE warehouse_id = ?').all(warehouse_id);
  } else {
    shelves = db.prepare('SELECT * FROM shelves').all();
  }

  res.json(shelves);
});

// POST / — create shelf
router.post('/', (req, res) => {
  const { warehouse_id, shelf_label, category_type } = req.body;

  if (!warehouse_id || !shelf_label || !category_type) {
    return res.status(400).json({ error: 'warehouse_id, shelf_label, and category_type are required' });
  }

  const warehouse = db.prepare('SELECT id FROM warehouses WHERE id = ?').get(warehouse_id);
  if (!warehouse) {
    return res.status(404).json({ error: 'Warehouse not found' });
  }

  const id = uuidv4();
  db.prepare(
    'INSERT INTO shelves (id, warehouse_id, shelf_label, category_type) VALUES (?, ?, ?, ?)'
  ).run(id, warehouse_id, shelf_label, category_type);

  const shelf = db.prepare('SELECT * FROM shelves WHERE id = ?').get(id);
  res.status(201).json(shelf);
});

// GET /:id
router.get('/:id', (req, res) => {
  const shelf = db.prepare('SELECT * FROM shelves WHERE id = ?').get(req.params.id);
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' });
  res.json(shelf);
});

// PUT /:id
router.put('/:id', (req, res) => {
  const shelf = db.prepare('SELECT * FROM shelves WHERE id = ?').get(req.params.id);
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' });

  const warehouse_id = req.body.warehouse_id !== undefined ? req.body.warehouse_id : shelf.warehouse_id;
  const shelf_label = req.body.shelf_label !== undefined ? req.body.shelf_label : shelf.shelf_label;
  const category_type = req.body.category_type !== undefined ? req.body.category_type : shelf.category_type;

  if (req.body.warehouse_id !== undefined) {
    const warehouse = db.prepare('SELECT id FROM warehouses WHERE id = ?').get(warehouse_id);
    if (!warehouse) {
      return res.status(404).json({ error: 'Warehouse not found' });
    }
  }

  db.prepare(
    'UPDATE shelves SET warehouse_id = ?, shelf_label = ?, category_type = ? WHERE id = ?'
  ).run(warehouse_id, shelf_label, category_type, req.params.id);

  const updated = db.prepare('SELECT * FROM shelves WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// DELETE /:id
router.delete('/:id', (req, res) => {
  const shelf = db.prepare('SELECT * FROM shelves WHERE id = ?').get(req.params.id);
  if (!shelf) return res.status(404).json({ error: 'Shelf not found' });

  db.prepare('DELETE FROM shelves WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;
