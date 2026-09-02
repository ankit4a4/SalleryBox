/**
 * Minimal money-safe helpers for Phase 6 payroll. All amounts are
 * stored as plain Numbers (major currency unit, e.g. rupees) to stay
 * consistent with the existing Employee.salary field, but every
 * arithmetic op below routes through integer minor-unit (paise/cent)
 * math so repeated addition/proration doesn't drift from floating
 * point error, then converts back and rounds to 2 decimals.
 */

function toMinor(amount) {
  return Math.round(Number(amount || 0) * 100);
}

function toMajor(minor) {
  return Math.round(minor) / 100;
}

/** Rounds a single amount to 2 decimals via integer minor units. */
function roundMoney(amount) {
  return toMajor(toMinor(amount));
}

/** Sums a list of amounts (or objects) via integer minor units. */
function sumMoney(list, pick = (x) => x) {
  const totalMinor = (list || []).reduce((acc, item) => acc + toMinor(pick(item)), 0);
  return toMajor(totalMinor);
}

module.exports = { toMinor, toMajor, roundMoney, sumMoney };
