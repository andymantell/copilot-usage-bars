// Pure helpers, kept free of the vscode module so they can be unit tested with `node --test`.

const BAR_WIDTH = 10;
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function bar(frac) {
  const n = Math.round(Math.max(0, Math.min(1, frac)) * BAR_WIDTH);
  return '▰'.repeat(n) + '▱'.repeat(BAR_WIDTH - n);
}

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : undefined;
}

// Accepts "YYYY-MM-DD" or "YYYY-MM-DD/YYYY-MM-DD"; returns [] if invalid.
function expandEntry(entry) {
  const [a, b = a] = String(entry).split('/').map((s) => s.trim());
  const start = parseDate(a);
  const end = parseDate(b);
  if (!start || !end || end < start) return [];
  const days = [];
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) days.push(ymd(d));
  return days;
}

// Merges dates into the fewest "YYYY-MM-DD" / "START/END" entries.
function toRanges(days) {
  const ranges = [];
  for (const d of [...new Set(days)].sort()) {
    const last = ranges[ranges.length - 1];
    const next = last && parseDate(last.end);
    if (next) next.setDate(next.getDate() + 1);
    if (next && ymd(next) === d) last.end = d;
    else ranges.push({ start: d, end: d });
  }
  return ranges.map((r) => (r.start === r.end ? r.start : `${r.start}/${r.end}`));
}

// cal: { workingDays: Set<'mon'..>, bank: Set<date>, extraWorking: Set<date>, extraOff: Set<date> }
function isWorkingDay(d, cal) {
  const k = ymd(d);
  if (cal.extraOff.has(k)) return false;
  if (cal.extraWorking.has(k)) return true;
  return cal.workingDays.has(WEEKDAYS[d.getDay()]) && !cal.bank.has(k);
}

// Flips a date between working and off, mutating cal.extraOff and cal.extraWorking.
// Returns whether extraOff changed.
function toggleDate(cal, date) {
  const d = parseDate(date);
  // Off by default: not in the standard week, or a bank holiday.
  const defaultOff = !cal.workingDays.has(WEEKDAYS[d.getDay()]) || cal.bank.has(date);
  let offChanged = false;
  if (isWorkingDay(d, cal)) {
    if (defaultOff) cal.extraWorking.delete(date);
    else {
      cal.extraOff.add(date);
      offChanged = true;
    }
  } else {
    offChanged = cal.extraOff.delete(date);
    // A booked day off on a day that is off anyway reverts to the default first.
    if (defaultOff && !offChanged) cal.extraWorking.add(date);
  }
  // Overrides that now match the default are redundant.
  if (!defaultOff) cal.extraWorking.delete(date);
  return offChanged;
}

function parseResetDate(resetDate) {
  return resetDate ? parseDate(String(resetDate).slice(0, 10)) : undefined;
}

// Counts today if it is a working day, up to the day before the quota resets.
// Falls back to month end when the reset date is missing, unparseable or not in the future.
function workingDaysLeft(now, cal, resetDate) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const reset = parseResetDate(resetDate);
  const end = reset && reset > today ? new Date(reset.getFullYear(), reset.getMonth(), reset.getDate() - 1)
    : new Date(now.getFullYear(), now.getMonth() + 1, 0);
  let n = 0;
  for (const d = new Date(today); d <= end; d.setDate(d.getDate() + 1)) {
    if (isWorkingDay(d, cal)) n++;
  }
  return n;
}

function resetLabel(now, resetDate) {
  const reset = parseResetDate(resetDate);
  return reset && reset > now ? `until reset on ${ymd(reset)}` : 'this month';
}

// Returns { total, remaining, unit } for a quota snapshot, or undefined if it has no usable figures.
// Without an entitlement, figures are percentages of 100.
function usageFromSnapshot(snap) {
  const hasEntitlement = typeof snap.entitlement === 'number' && snap.entitlement > 0;
  const total = hasEntitlement ? snap.entitlement : 100;
  // `remaining`/`percent_remaining` lag behind `credits_used`, so prefer the latter.
  const remaining = hasEntitlement && typeof snap.credits_used === 'number' ? total - snap.credits_used
    : typeof snap.remaining === 'number' ? snap.remaining
    : typeof snap.percent_remaining === 'number' ? (snap.percent_remaining / 100) * total
    : undefined;
  return remaining === undefined ? undefined : { total, remaining, unit: hasEntitlement ? '' : '%' };
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Hue sweeps green (120) to red (0) as frac goes 0 to 1.
const pastel = (frac) => hslToHex(120 * (1 - Math.max(0, Math.min(1, frac))), 55, 78);

module.exports = {
  WEEKDAYS,
  bar,
  ymd,
  parseDate,
  expandEntry,
  toRanges,
  isWorkingDay,
  toggleDate,
  workingDaysLeft,
  resetLabel,
  usageFromSnapshot,
  pastel,
};
