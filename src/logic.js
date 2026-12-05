// Pure calculation rules, copied from the "Hours Record" workbook:
//  - Weeks run Sunday-Saturday; week 1 is the week containing 1 January.
//    A year therefore ends where next year's week 1 begins (52 or 53 weeks).
//  - Quarters are made of weeks: Q1 = 1-13, Q2 = 14-26, Q3 = 27-39, Q4 = 40-end.
//  - Hours worked = Offshore + Onshore + Holiday.
//    Mandatory Holiday, Illness and Not working are recorded but not counted.
//  - Quarter balance = target (480) + carried-in - worked.
//    Positive -> owed, carried into the next quarter. Negative -> overtime.
//  - Q1 carries in whatever was still owed at the end of the previous year's Q4.

export const DAY = 86400000;

export const TYPES = [
  { key: 'off', label: 'Offshore', short: 'Off', color: '#2563eb', counts: true, quick: 12 },
  { key: 'on', label: 'Onshore', short: 'On', color: '#16a34a', counts: true, quick: 8 },
  { key: 'hol', label: 'Holiday', short: 'Hol', color: '#d97706', counts: true, quick: 8 },
  { key: 'mand', label: 'Mandatory Holiday', short: 'Mand', color: '#7c3aed', counts: false, quick: 8 },
  { key: 'ill', label: 'Illness', short: 'Ill', color: '#dc2626', counts: false, quick: 8 },
  { key: 'nw', label: 'Not working', short: 'N/W', color: '#6b7280', counts: false, quick: 8 },
];

export const DEFAULT_TARGET = 480;
export const QUARTER_FIRST_WEEK = [1, 14, 27, 40];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ---- dates (all UTC milliseconds / 'YYYY-MM-DD' strings, so DST never shifts a day) ----
export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);
export const sundayOnOrBefore = (ms) => ms - new Date(ms).getUTCDay() * DAY;
export const week1Start = (year) => sundayOnOrBefore(Date.UTC(year, 0, 1));
export const weekCount = (year) => Math.round((week1Start(year + 1) - week1Start(year)) / (7 * DAY));

export function todayISO(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// Which year sheet a date belongs to (a week belongs to the year whose week 1 it falls on/after)
export function yearOfDate(iso) {
  const ws = sundayOnOrBefore(parseISO(iso));
  let y = new Date(ws).getUTCFullYear();
  if (week1Start(y + 1) <= ws) y += 1;
  else if (week1Start(y) > ws) y -= 1;
  return y;
}

export const quarterOfWeek = (n) => (n <= 13 ? 0 : n <= 26 ? 1 : n <= 39 ? 2 : 3);

export function buildWeeks(year) {
  const start = week1Start(year);
  const n = weekCount(year);
  return Array.from({ length: n }, (_, i) => {
    const ws = start + i * 7 * DAY;
    return { year, n: i + 1, q: quarterOfWeek(i + 1), days: Array.from({ length: 7 }, (_, d) => toISO(ws + d * DAY)) };
  });
}

// ---- calculations ----
const zero = () => Object.fromEntries([...TYPES.map((t) => [t.key, 0]), ['worked', 0]]);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function firstYearWithData(data, fallback) {
  const years = [
    ...Object.keys(data.entries || {}).map(yearOfDate),
    ...Object.keys(data.overrides || {}).map(Number),
  ].filter(Number.isFinite);
  return years.length ? Math.min(...years) : fallback;
}

export function computeYear(year, data, firstYear = firstYearWithData(data, year)) {
  const entries = data.entries || {};
  const target = num(data.target ?? DEFAULT_TARGET);
  const weeks = buildWeeks(year).map((w) => {
    const totals = zero();
    for (const d of w.days) {
      const e = entries[d];
      if (!e) continue;
      for (const t of TYPES) totals[t.key] += num(e[t.key]);
    }
    totals.worked = totals.off + totals.on + totals.hol;
    return { ...w, totals };
  });

  const quarters = [0, 1, 2, 3].map(() => zero());
  for (const w of weeks) {
    for (const t of TYPES) quarters[w.q][t.key] += w.totals[t.key];
    quarters[w.q].worked += w.totals.worked;
  }

  const prevOwed = year <= firstYear ? 0 : computeYear(year - 1, data, firstYear).quarters[3].owed;
  quarters.forEach((q, i) => {
    const ov = data.overrides?.[year]?.[i];
    q.carryAuto = i === 0 ? prevOwed : quarters[i - 1].owed;
    q.hasOverride = ov !== undefined && ov !== null && ov !== '';
    q.carry = q.hasOverride ? num(ov) : q.carryAuto;
    q.target = target;
    q.balance = target + q.carry - q.worked;
    q.owed = Math.max(q.balance, 0);
    q.overtime = Math.max(-q.balance, 0);
  });

  const totals = zero();
  for (const q of quarters) for (const k of Object.keys(totals)) totals[k] += q[k];
  totals.overtime = quarters.reduce((s, q) => s + q.overtime, 0);

  return { year, weeks, quarters, totals };
}

export const fmt = (n) => {
  const r = Math.round(num(n) * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace(/\.0$/, '');
};
