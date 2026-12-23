// Testläget: tar emot rörelsedata från telefoner som är kopplade med testlänken och skriver den i projektets egen logg.
// Loggen kan bara läsas av projektets ägare och raderas av sig själv. Bara siffror och korta koder tas emot, aldrig bild, ljud eller namn.
import { createHash } from 'node:crypto';
import { ours, limit } from '../lib/guard.js';
const KEY = '0680dac42f02d80fd542c9cbe9940c23660525344097aabd1575e433a8e3dfd9'; // sha256 av nyckeln i testlänken
const CODE = process.env.TEST_CODE; // kort kod som skrivs in i startmenyn, finns bara i projektets inställningar
const MAX = 12000;
export async function POST(req) {
  if (!ours(req)) return new Response(null, { status: 403 });
  const given = req.headers.get('x-test') || '';
  if (!(CODE && given === CODE) && createHash('sha256').update(given).digest('hex') !== KEY) return new Response(null, { status: limit(req, 'nyckel', 10) ? 403 : 429 });
  if (+(req.headers.get('content-length') || 0) > MAX) return new Response(null, { status: 413 });
  const text = await req.text();
  if (text.length > MAX || !/^[\wåäöÅÄÖ .,:;|=+\-%/]*$/.test(text)) return new Response(null, { status: 400 });
  console.log('REC ' + text);
  return new Response(null, { status: 204 });
}
