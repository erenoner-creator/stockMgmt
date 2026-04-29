const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();

// GET / — list all warehouses
router.get('/', (req, res) => {
  const warehouses = db.prepare('SELECT * FROM warehouses').all();
  res.json(warehouses);
});

// POST / — create warehouse
router.post('/', (req, res) => {
  const { name, location_code, total_capacity } = req.body;

  if (!name || !location_code || total_capacity === undefined) {
    return res.status(400).json({ error: 'name, location_code, and total_capacity are required' });
  }

  if (typeof total_capacity !== 'number' || !Number.isInteger(total_capacity) || total_capacity <= 0) {
    return res.status(400).json({ error: 'total_capacity must be a positive integer' });
  }

  const id = uuidv4();

  try {
    db.prepare(
      'INSERT INTO warehouses (id, name, location_code, total_capacity) VALUES (?, ?, ?, ?)'
    ).run(id, name, location_code, total_capacity);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'location_code already exists' });
    }
    throw err;
  }

  const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(id);
  res.status(201).json(warehouse);
});

// GET /:id
router.get('/:id', (req, res) => {
  const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
  if (!warehouse) return res.status(404).json({ error: 'Warehouse not found' });
  res.json(warehouse);
});

// PUT /:id
router.put('/:id', (req, res) => {
  const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
  if (!warehouse) return res.status(404).json({ error: 'Warehouse not found' });

  const name = req.body.name !== undefined ? req.body.name : warehouse.name;
  const location_code = req.body.location_code !== undefined ? req.body.location_code : warehouse.location_code;
  const total_capacity = req.body.total_capacity !== undefined ? req.body.total_capacity : warehouse.total_capacity;

  if (req.body.total_capacity !== undefined) {
    if (typeof total_capacity !== 'number' || !Number.isInteger(total_capacity) || total_capacity <= 0) {
      return res.status(400).json({ error: 'total_capacity must be a positive integer' });
    }
  }

  try {
    db.prepare(
      'UPDATE warehouses SET name = ?, location_code = ?, total_capacity = ? WHERE id = ?'
    ).run(name, location_code, total_capacity, req.params.id);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'location_code already exists' });
    }
    throw err;
  }

  const updated = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// DELETE /:id — hard delete, only if no shelves
router.delete('/:id', (req, res) => {
  const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(req.params.id);
  if (!warehouse) return res.status(404).json({ error: 'Warehouse not found' });

  const shelfCount = db.prepare('SELECT COUNT(*) as count FROM shelves WHERE warehouse_id = ?').get(req.params.id);
  if (shelfCount.count > 0) {
    return res.status(409).json({ error: 'Cannot delete warehouse with existing shelves' });
  }

  db.prepare('DELETE FROM warehouses WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;
