// Rules about entries: what repeats, what looks logged twice, and which payouts look forgotten.
const Rules = (() => {
  const idx = p => +p.slice(0, 4) * 12 + +p.slice(5, 7) - 1;
  const per = i => Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0');
  const day = s => { const [y, m, d] = s.split('-'); return Date.UTC(+y, m - 1, +(d || 1)) / 864e5; };
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const median = a => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

  // The latest payout from a source, by the month it was earned.
  const lastIncome = (S, src) => S.E.filter(e => e.t === 'in' && e.src === src).sort((a, b) => (a.period + a.date < b.period + b.date ? 1 : -1))[0];
  // The latest entry for each different expense, newest first.
  function lastExpenses(S, cat, max = 4) {
    const seen = new Set();
    return S.E.filter(e => e.t === 'out' && (!cat || e.cat === cat)).sort((a, b) => a.date < b.date ? 1 : -1)
      .filter(e => { const k = e.cat + e.name.trim().toLowerCase(); return !seen.has(k) && seen.add(k); }).slice(0, max);
  }

  // match: the same payout or the same expense. others: how many more share the category that month.
  const key = d => d.t === 'in' ? `in|${d.src}|${d.period}` : `out|${d.cat}|${d.name.trim().toLowerCase()}|${d.date.slice(0, 7)}`;
  function already(S, d) {
    if (d.t === 'in') return {match: d.src && d.period ? S.E.filter(e => e.t === 'in' && e.id !== d.id && e.src === d.src && e.period === d.period) : [], others: 0};
    const month = d.cat && d.date ? S.E.filter(e => e.t === 'out' && e.id !== d.id && e.cat === d.cat && e.date.slice(0, 7) === d.date.slice(0, 7)) : [];
    const match = d.name.trim() ? month.filter(e => same(e.name, d.name)) : [];
    return {match, others: month.length - match.length};
  }

  // Learns each source's rhythm. Needs 3 logged months, and stays quiet about irregular sources.
  function missing(S, today) {
    const out = [];
    for (const s of S.src) {
      if (s.off || S.mute?.[s.id]) continue;
      const first = new Map();
      S.E.forEach(e => { if (e.t === 'in' && e.src === s.id) { const i = idx(e.period); if (!first.has(i) || e.date < first.get(i)) first.set(i, e.date); } });
      const P = [...first.keys()].sort((a, b) => a - b); if (P.length < 3) continue;
      const near = P.slice(-7), gaps = near.slice(1).map((p, i) => p - near[i]), gap = median(gaps);
      if (gap > 12 || gaps.filter(g => g === gap).length < gaps.length * 2 / 3) continue;
      const lags = near.map(i => day(first.get(i)) - day(per(i))), wait = Math.min(Math.max(...lags), median(lags) + 15) + 4;
      const last = P.at(-1), months = [], skip = S.skip?.[s.id] || [];
      const from = gap === 1 ? Math.max(P[0], idx(today) - 12) : last + gap;
      for (let i = from; day(per(i)) + wait < day(today); i += gap) if (!first.has(i) && !skip.includes(per(i))) months.push(per(i));
      if (months.length) out.push({src: s.id, name: s.name, months: months.slice(-12)});
    }
    return out;
  }
  return {idx, per, key, lastIncome, lastExpenses, already, missing};
})();
if (typeof module !== 'undefined') module.exports = Rules;
