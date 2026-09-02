/**
 * Server-local calendar date key, 'YYYY-MM-DD'. Shared by attendance,
 * leave, and holiday modules so they all key dates identically.
 */
function dateKeyFor(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Inclusive calendar-day count between two 'YYYY-MM-DD' keys (or Dates). */
function dayCountInclusive(startKey, endKey) {
  const start = new Date(`${startKey}T00:00:00Z`);
  const end = new Date(`${endKey}T00:00:00Z`);
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

module.exports = { dateKeyFor, dayCountInclusive };
