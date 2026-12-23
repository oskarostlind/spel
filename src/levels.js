// Banor och spellägen. En ny bana är en ny post här.
// list: fasta fiender. gap = sekunder efter föregående, x = -1 vänster, 0 mitten, 1 höger.
// gen(n, r): skapar fiende nummer n. time: hur länge spelet pågår.
const S = (gap, x) => ({ gap, type: 'slime', x }), B = (gap, x) => ({ gap, type: 'bat', x }), T = (gap, x) => ({ gap, type: 'thrower', x });
const roll = gap => ({ gap, type: 'boulder' }), bull = gap => ({ gap, type: 'bull' }), gate = (gap, x) => ({ gap, type: 'gate', x });
const W = (wave, sub) => ({ wave, sub }), boss = kind => ({ gap: 1.5, type: 'boss', kind });
const pick = (r, a) => a[Math.floor(r() * a.length)];

export const LEVELS = [
  { id: 'skog', name: 'Skymningsskogen', desc: 'Lugn start med Stenjätten', theme: 'skog', kind: 'Bana', speed: 1, list: [
    W('VÅG 1', 'Slå geléklumparna'), S(1, 0), S(4, -1), S(3.2, 1), S(3.5, -1), S(1.2, 1), S(1.2, 0),
    W('VÅG 2', 'Ducka för benen, hoppa över stenen'), T(1, 0), roll(6.5), T(4, -1), S(5.5, 1), roll(3), roll(3.5),
    W('VÅG 3', 'Kliv åt sidan när tjuren kommer'), bull(1), S(6, -1), S(1, 1), bull(4.5), T(5.5, 1), roll(5.5), bull(4),
    W('BOSS', 'Stenjätten vaknar'), boss('sten')] },
  { id: 'grotta', name: 'Kristallgrottan', desc: 'Fladdrare och Kristalljätten', theme: 'grotta', kind: 'Bana', speed: 1.1, list: [
    W('VÅG 1', 'Slå fladdrarna'), B(1, 0), B(3, -1), B(1.2, 1), B(3, 0), S(1, -1), B(1, 1),
    W('VÅG 2', 'Kliv dit porten är öppen'), gate(1, -1), gate(3, 1), B(3, 0), B(1, 1), gate(3, -1), roll(3), gate(3, 1),
    W('VÅG 3', 'Håll ögonen öppna'), T(1, 1), B(4, -1), B(1, 1), roll(3), gate(3, 1), T(3, -1), B(3, 0), S(0.8, 1), B(0.8, -1),
    W('BOSS', 'Kristalljätten vaknar'), boss('kristall')] },
  { id: 'glod', name: 'Glödborgen', desc: 'Snabbast och svårast', theme: 'glod', kind: 'Bana', speed: 1.25, list: [
    W('VÅG 1', 'Det går undan här'), S(1, -1), S(1, 1), B(2, 0), roll(3), S(2, 0), B(0.8, -1), B(0.8, 1),
    W('VÅG 2', 'Tjurar och portar'), bull(1), gate(3, -1), bull(3), gate(3, 1), T(2, 0), roll(3), bull(3),
    W('VÅG 3', 'Allt på en gång'), B(1, -1), B(0.7, 1), S(0.7, 0), T(3, -1), roll(3), gate(2, 1), T(2, 1), bull(3), B(2, -1), S(0.7, 1), B(0.7, 0),
    W('BOSS', 'Glödjätten vaknar'), boss('glod')] },
  { id: 'ballong', name: 'Ballongboxen', desc: 'Smäll så många du hinner på en minut', theme: 'fest', kind: 'Spelläge', speed: 1, time: 60, score: 'punch', intro: ['BALLONGBOXEN', 'Guldballonger ger mest'],
    gen: (n, r) => ({ gap: Math.max(0.55, 1.15 - n * 0.012), type: 'balloon', x: pick(r, [-1, -0.5, 0, 0.5, 1]), gold: n % 6 === 5 }) },
  { id: 'undvik', name: 'Snöraset', desc: 'Ducka, hoppa och kliv undan i 75 sekunder', theme: 'frost', kind: 'Spelläge', speed: 1.1, ramp: 0.006, time: 75, score: 'hearts', intro: ['SNÖRASET', 'Slå inte, bara undvik'],
    gen: (n, r) => n < 4 ? [roll(0.8), gate(0.8, -1), { gap: 0.8, type: 'beam' }, gate(0.8, 1)][n] : pick(r, [roll(0.6), { gap: 0.6, type: 'beam' }, gate(0.6, -1), gate(0.6, 1), bull(0.6)]) },
  { id: 'evig', name: 'Evighetsnatten', desc: 'Hur länge klarar du dig?', theme: 'natt', kind: 'Spelläge', speed: 1, ramp: 0.004, endless: true, score: 'time', intro: ['EVIGHETSNATTEN', 'Det blir svårare hela tiden'],
    gen: (n, r) => n % 12 === 11 ? { gap: 1, type: 'heart', x: pick(r, [-1, 0, 1]) } : pick(r, [S(1.6, pick(r, [-1, 0, 1])), S(1, pick(r, [-1, 1])), B(1.4, pick(r, [-1, 0, 1])), B(1, pick(r, [-1, 1])), T(2, pick(r, [-1, 0, 1])), roll(2), gate(2, pick(r, [-1, 1])), bull(2), { gap: 2, type: 'beam' }]) },
];

export function starsFor(level, S, won) {
  if (level.score === 'punch') { const q = S.hits / Math.max(1, S.spawned); return q > 0.8 ? 3 : q > 0.55 ? 2 : S.hits > 5 ? 1 : 0; }
  if (level.score === 'time') return S.t > 150 ? 3 : S.t > 80 ? 2 : S.t > 35 ? 1 : 0;
  return !won ? 0 : S.hearts >= 4 ? 3 : S.hearts >= 2 ? 2 : 1;
}
