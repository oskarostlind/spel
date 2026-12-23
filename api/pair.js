// Kopplar ihop tv:n och mobilen. Här byts bara anslutningsuppgifter, en gång per ihopkoppling. Rörelserna går sedan direkt
// mellan enheterna och passerar aldrig servern. Allt här raderas av sig självt efter tio minuter.
import { getCache } from '@vercel/functions';
import { randomInt } from 'node:crypto';
import { ours, limit } from '../lib/guard.js';
const TTL = 600, MAX = 16000, ID = /^[\w-]{16,40}$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const sdp = s => typeof s === 'string' && s.length < 12000 && s.startsWith('v=0');
export async function POST(req) {
  if (!ours(req)) return json({}, 403); if (!limit(req, 'par', 240)) return json({}, 429);
  if (+(req.headers.get('content-length') || 0) > MAX) return json({}, 413);
  const text = await req.text(); if (text.length > MAX) return json({}, 413);
  let q; try { q = JSON.parse(text) || {}; } catch { return json({}, 400); }
  const db = getCache({ namespace: 'par' }), room = ID.test(q.room) ? q.room : null, id = ID.test(q.id) ? q.id : null;
  if (q.op === 'offer') { // tv:n lägger upp sin adress och får en kod att visa
    if (!room || !id || !sdp(q.sdp)) return json({}, 400);
    const old = await db.get('rum:' + room); if (old?.code) await db.delete('kod:' + old.code);
    let code; for (let i = 0; i < 5; i++) { code = String(randomInt(100000, 1000000)); if (!await db.get('kod:' + code)) break; }
    await db.set('rum:' + room, { id, sdp: q.sdp, code }, { ttl: TTL }); await db.set('kod:' + code, room, { ttl: TTL });
    return json({ code });
  }
  if (q.op === 'join') { // mobilen hämtar tv:ns adress, med koden eller med rummet den redan varit kopplad till
    const r = room || (/^\d{6}$/.test(q.code) ? await db.get('kod:' + q.code) : null), found = r && await db.get('rum:' + r);
    return found ? json({ room: r, id: found.id, sdp: found.sdp }) : json({}, room || limit(req, 'kod', 15) ? 404 : 429);
  }
  if (q.op === 'answer') { // mobilens svar. Koden är förbrukad efter det.
    const found = room && await db.get('rum:' + room); if (!found || found.id !== id) return json({}, 404); if (!sdp(q.sdp)) return json({}, 400);
    if (await db.get('svar:' + id)) return json({}, 409);
    await db.set('svar:' + id, q.sdp, { ttl: TTL }); await db.delete('kod:' + found.code); return json({});
  }
  if (q.op === 'poll' && id) return json({ sdp: await db.get('svar:' + id) || null });
  return json({}, 400);
}
