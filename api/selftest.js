// Tillfällig: kör ihopkopplingen steg för steg i skilda anrop på förhandsversionen. Tas bort före publicering.
import { POST } from './pair.js';
export async function GET(req) {
  if (process.env.VERCEL_ENV === 'production') return new Response(null, { status: 404 });
  const q = Object.fromEntries(new URL(req.url).searchParams), t = Date.now(); if (q.sdp) q.sdp = 'v=0' + q.sdp;
  const r = await POST(new Request('https://x/api/pair', { method: 'POST', body: JSON.stringify(q) }));
  return Response.json({ status: r.status, body: await r.json(), ms: Date.now() - t, region: process.env.VERCEL_REGION });
}
