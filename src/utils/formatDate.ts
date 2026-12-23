/**
 * Formats a stored date (e.g. "2024-09-10" or "2024-09-10T00:00:00+00:00") for display,
 * e.g. "10 Sep 2024". The calendar date is kept exactly as stored (no time-zone shift).
 * Unrecognised values are returned unchanged.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDisplayDate(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  if (!m) return String(value ?? '');
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : String(value);
}
