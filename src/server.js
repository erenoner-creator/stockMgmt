const express = require('express');
const { initSchema } = require('./db');

// Initialize DB schema before setting up routes
initSchema();

const warehousesRouter = require('./routes/warehouses');
const shelvesRouter    = require('./routes/shelves');
const productsRouter   = require('./routes/products');
const inventoryRouter  = require('./routes/inventory');
const transferRouter   = require('./routes/transfer');
const stockLogsRouter  = require('./routes/stockLogs');

const app = express();

app.use(express.json());

app.use('/api/warehouses',  warehousesRouter);
app.use('/api/shelves',     shelvesRouter);
app.use('/api/products',    productsRouter);
app.use('/api/inventory',   inventoryRouter);
app.use('/api/transfer',    transferRouter);
app.use('/api/stock-logs',  stockLogsRouter);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`WMS server running on http://localhost:${PORT}`);
});

module.exports = app;
