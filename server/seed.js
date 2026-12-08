import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import db, { DATA_DIR } from './db.js';
import { buildCsv } from './util.js';

const UDARA = { mq2: 600, mq3: 450, mq4: 700, mq9: 550 };
const TARGET = {
  Udara: UDARA,
  Original: { mq2: 1100, mq3: 1500, mq4: 900, mq9: 800 },
  Palsu: { mq2: 1700, mq3: 2300, mq4: 1200, mq9: 1300 },
  'Campuran Alkohol': { mq2: 1400, mq3: 3300, mq4: 1000, mq9: 1000 },
  'Uji Gas Korek': { mq2: 3200, mq3: 1500, mq4: 3000, mq9: 2500 },
};
const SESI = [
  ['Udara', '-'],
  ['Original', 'Parfum A'], ['Original', 'Parfum B'],
  ['Palsu', 'Parfum C'], ['Palsu', 'Parfum D'],
  ['Campuran Alkohol', 'Parfum E'], ['Campuran Alkohol', 'Parfum F'],
  ['Uji Gas Korek', '-'],
];
const N = 60, STEP_MS = 2000;

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
const kurva = (label, i) => {
  if (label === 'Udara') return 0;
  if (label === 'Uji Gas Korek') return i < 10 ? 0 : i < 25 ? 1 - Math.exp(-(i - 10) / 2) : Math.exp(-(i - 25) / 6);
  return i >= 48 ? Math.exp(-(i - 48) / 5) : 1 - Math.exp(-i / 12);
};

db.exec("DELETE FROM readings; DELETE FROM sqlite_sequence WHERE name = 'readings';");
const insert = db.prepare('INSERT INTO readings (ts, device, sesi, parfum, label, data) VALUES (?, ?, ?, ?, ?, ?)');
let t = new Date('2026-12-07T09:00:00+07:00').getTime();

db.exec('BEGIN');
{
  SESI.forEach(([label, parfum], s) => {
    const id = `S${String(s + 1).padStart(3, '0')}`;
    const skala = 1 + (Math.random() - 0.5) * 0.16;
    for (let i = 0; i < N; i++) {
      const data = {};
      for (const k of Object.keys(UDARA)) {
        const base = UDARA[k], tgt = TARGET[label][k];
        const v = base + (tgt - base) * kurva(label, i) * skala + gauss() * Math.max(base * 0.03, tgt * 0.015);
        data[k] = Math.max(0, Math.min(4095, Math.round(v)));
      }
      insert.run(new Date(t).toISOString(), 'esp32-1', id, parfum, label, JSON.stringify(data));
      t += STEP_MS;
    }
    t += 5 * 60 * 1000;
  });
}
db.exec('COMMIT');

const rows = db.prepare('SELECT * FROM readings ORDER BY id').all();
writeFileSync(join(DATA_DIR, 'dummy_parfum.csv'), buildCsv(rows));
console.log(`${rows.length} baris dummy -> data/dummy_parfum.csv`);
