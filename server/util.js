const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });

export const flatten = (r) => ({
  id: r.id, ts: r.ts, device: r.device, sesi: r.sesi, parfum: r.parfum, label: r.label,
  ...JSON.parse(r.data),
});

export const sensorKeys = (rows) =>
  [...new Set(rows.flatMap((r) => Object.keys(JSON.parse(r.data))))].sort(natural);

const esc = (v) => {
  const s = v == null ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function buildCsv(rows, sep = ',') {
  const keys = sensorKeys(rows);
  const head = ['id', 'timestamp', 'device', 'sesi', 'parfum', 'label', ...keys];
  const lines = rows.map((r) => {
    const d = JSON.parse(r.data);
    return [r.id, r.ts, r.device, r.sesi, r.parfum, r.label, ...keys.map((k) => d[k])]
      .map(esc).join(sep);
  });
  return [head.join(sep), ...lines].join('\n') + '\n';
}
