import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';
import { flatten, sensorKeys, buildCsv } from './util.js';

const app = express();
const PORT = process.env.PORT || 3000;
const LABELS = ['Udara', 'Original', 'Palsu', 'Campuran Alkohol', 'Uji Gas Korek'];
const KELAS = ['Original', 'Palsu', 'Campuran Alkohol'];
const META = new Set(['device']);

let sesi = { id: 'awal', label: 'Udara', parfum: '-' };

const insert = db.prepare(
  'INSERT INTO readings (ts, device, sesi, parfum, label, data) VALUES (?, ?, ?, ?, ?, ?)'
);

app.use(express.json());
app.use(express.static(join(dirname(fileURLToPath(import.meta.url)), 'public')));

app.post('/api/data', (req, res) => {
  const data = {};
  for (const [k, v] of Object.entries(req.body || {})) {
    if (META.has(k)) continue;
    const n = Number(v);
    if (/^[a-z][a-z0-9_]*$/i.test(k) && Number.isFinite(n)) data[k.toLowerCase()] = n;
  }
  if (!Object.keys(data).length) return res.status(400).json({ error: 'tidak ada nilai sensor' });
  insert.run(new Date().toISOString(), req.body.device || 'esp32-1', sesi.id, sesi.parfum, sesi.label, JSON.stringify(data));
  res.json({ ok: true });
});

app.get('/api/data', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 2000);
  const rows = db.prepare('SELECT * FROM readings ORDER BY id DESC LIMIT ?').all(limit).reverse();
  res.json({ sensors: sensorKeys(rows), rows: rows.map(flatten) });
});

app.get('/api/stats', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) n FROM readings').get().n;
  const perLabel = db.prepare('SELECT label, COUNT(*) n FROM readings GROUP BY label').all();
  const last = db.prepare('SELECT ts, device FROM readings ORDER BY id DESC LIMIT 1').get();
  res.json({ total, perLabel, terakhir: last?.ts ?? null, device: last?.device ?? null, now: new Date().toISOString() });
});

app.get('/api/sesi', (req, res) => res.json({ sesi, labels: LABELS }));

app.post('/api/sesi', (req, res) => {
  const { label, parfum } = req.body || {};
  if (!LABELS.includes(label)) return res.status(400).json({ error: 'label tidak dikenal' });
  const id = 'S' + new Date().toISOString().replace(/\D/g, '').slice(2, 14);
  sesi = { id, label, parfum: String(parfum || '-').slice(0, 60) };
  res.json({ sesi });
});

app.get('/api/export.csv', (req, res) => {
  const { sesi: s, label, sep } = req.query;
  const where = [], args = [];
  if (s) { where.push('sesi = ?'); args.push(s); }
  if (label) { where.push('label = ?'); args.push(label); }
  const rows = db.prepare(`SELECT * FROM readings ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id`).all(...args);
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="parfum_data_${stamp}.csv"`,
  });
  res.send('\ufeff' + buildCsv(rows, sep === ';' ? ';' : ','));
});

app.get('/api/predict', (req, res) => {
  const latest = db.prepare('SELECT data FROM readings ORDER BY id DESC LIMIT 5').all().map((r) => JSON.parse(r.data));
  const train = db.prepare(`SELECT label, data FROM readings WHERE label IN (${KELAS.map(() => '?').join(',')})`)
    .all(...KELAS).map((r) => ({ label: r.label, d: JSON.parse(r.data) }));
  if (!latest.length || !train.length) return res.json(null);

  const keys = Object.keys(latest[0]);
  const x = Object.fromEntries(keys.map((k) => [k, latest.reduce((s, d) => s + (d[k] ?? 0), 0) / latest.length]));
  const range = {};
  for (const k of keys) {
    const v = train.map((t) => t.d[k]).filter((n) => n != null);
    const min = Math.min(...v), max = Math.max(...v);
    range[k] = { min, span: max - min || 1 };
  }
  const norm = (k, v) => (v - range[k].min) / range[k].span;

  const jarak = [];
  for (const label of KELAS) {
    const rows = train.filter((t) => t.label === label);
    if (!rows.length) continue;
    let sum = 0;
    for (const k of keys) {
      const v = rows.map((t) => t.d[k]).filter((n) => n != null);
      if (!v.length) continue;
      const c = v.reduce((a, b) => a + b, 0) / v.length;
      sum += (norm(k, x[k]) - norm(k, c)) ** 2;
    }
    jarak.push({ label, d: Math.sqrt(sum) });
  }
  if (jarak.length < 2) return res.json(null);

  const w = jarak.map((j) => 1 / (j.d + 0.05));
  const total = w.reduce((a, b) => a + b, 0);
  const skor = jarak.map((j, i) => ({ label: j.label, persen: Math.round((w[i] / total) * 100) }));
  skor.sort((a, b) => b.persen - a.persen);
  res.json({ label: skor[0].label, skor });
});

app.delete('/api/data', (req, res) => {
  db.exec("DELETE FROM readings; DELETE FROM sqlite_sequence WHERE name = 'readings';");
  res.json({ ok: true });
});

app.listen(PORT, '0.0.0.0', () => console.log(`Dashboard: http://localhost:${PORT}`));
