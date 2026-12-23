// Enkelt skydd för de öppna adresserna: bara spelets egen sida får anropa dem, och bara så ofta som spelet behöver.
// Räknaren finns i minnet hos varje serverinstans, så den är en broms och inte en exakt gräns.
const MINUTE = 60000, seen = new Map();
export function ours(req) {
  const from = req.headers.get('origin'); if (!from) return true; // äldre webbläsare kan utelämna den
  try { return new URL(from).host === (req.headers.get('x-forwarded-host') || req.headers.get('host')); } catch { return false; }
}
// Ger false när samma avsändare har anropat mer än max gånger den senaste minuten.
export function limit(req, what, max, now = Date.now()) {
  if (seen.size > 5000) for (const [k, v] of seen) if (now - v.from > MINUTE) seen.delete(k);
  if (seen.size > 20000) seen.clear();
  const key = what + ' ' + (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for') || ''), q = seen.get(key);
  if (!q || now - q.from > MINUTE) { seen.set(key, { from: now, n: 1 }); return true; }
  return ++q.n <= max;
}
