const express = require('express');
const { db } = require('../db');

const router = express.Router();

// GET / — list all stock logs, optionally filtered by inventory_id
router.get('/', (req, res) => {
  const { inventory_id } = req.query;

  let logs;
  if (inventory_id) {
    logs = db.prepare(
      'SELECT * FROM stock_logs WHERE inventory_id = ? ORDER BY timestamp DESC'
    ).all(inventory_id);
  } else {
    logs = db.prepare(
      'SELECT * FROM stock_logs ORDER BY timestamp DESC'
    ).all();
  }

  res.json(logs);
});

module.exports = router;
