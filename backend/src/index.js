import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { pool } from './db.js';
import routes from './routes/index.js';
import { startPrintWorker } from './printing/worker.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'connected', printMode: config.printMode });
  } catch (err) {
    res.status(500).json({ ok: false, db: 'not connected', error: err?.message || err?.code || String(err) });
  }
});

app.use('/api', routes);

// TODO (Mehak): serve the built frontend here later: app.use(express.static('../frontend/dist'))

app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
  startPrintWorker();
});
