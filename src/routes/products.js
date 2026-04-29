const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();

// GET / — list all non-deleted products
router.get('/', (req, res) => {
  const products = db.prepare('SELECT * FROM products WHERE is_deleted = 0').all();
  res.json(products);
});

// POST / — create product
router.post('/', (req, res) => {
  const { sku, name, description } = req.body;

  if (!sku || !name) {
    return res.status(400).json({ error: 'sku and name are required' });
  }

  const id = uuidv4();

  try {
    db.prepare(
      'INSERT INTO products (id, sku, name, description, is_deleted) VALUES (?, ?, ?, ?, 0)'
    ).run(id, sku, name, description || null);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'SKU already exists' });
    }
    throw err;
  }

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.status(201).json(product);
});

// GET /:id
router.get('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  res.json(product);
});

// PUT /:id
router.put('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  const sku = req.body.sku !== undefined ? req.body.sku : product.sku;
  const name = req.body.name !== undefined ? req.body.name : product.name;
  const description = req.body.description !== undefined ? req.body.description : product.description;

  try {
    db.prepare(
      'UPDATE products SET sku = ?, name = ?, description = ? WHERE id = ?'
    ).run(sku, name, description, req.params.id);
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'SKU already exists' });
    }
    throw err;
  }

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// DELETE /:id — soft delete
router.delete('/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ? AND is_deleted = 0').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });

  db.prepare('UPDATE products SET is_deleted = 1 WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;
