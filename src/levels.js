import { TENNIS } from './tennis.js';
import { PINGIS } from './pingis.js';
import { BOWLING } from './bowling.js';
import { GOLF } from './golf.js';
import { BASKET } from './basket.js';
import { BOXNING } from './boxning.js';
import { DARTS } from './dart.js';
import { SPRING } from './spring.js';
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

// Sporterna. play väljer spelsätt i sport.js: shoot (skott mot målvakt), targets (prickar), keeper (stå i mål), run (åk förbi) och header (nicka).
const three = (v, a, b, c) => v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0;
const goals = S => `${S.goals} mål på ${S.tries} försök`;
const HOCKEY = [
  { id: 'h_straff', name: 'Straffar', desc: 'Tio skott mot målvakten', play: 'shoot', tries: 10, intro: ['STRAFFAR', 'Kliv i sidled för att sikta, svinga med båda händerna'], stars: S => three(S.goals, 2, 5, 8), sum: goals },
  { id: 'h_prick', name: 'Prickskytte', desc: 'Träffa så många prickar du hinner', play: 'targets', time: 60, intro: ['PRICKSKYTTE', 'Ställ dig mitt för pricken, svinga med båda händerna'], stars: S => three(S.goals, 5, 11, 18), sum: S => `${S.goals} träffar på ${S.tries} skott` },
  { id: 'h_mal', name: 'Stå i mål', desc: 'Rädda pucken med händerna', play: 'keeper', tries: 15, intro: ['STÅ I MÅL', 'Sträck handskarna mot ringen'], stars: S => three(S.goals, 4, 8, 12), sum: S => `${S.goals} räddningar på ${S.tries} skott` },
  { id: 'h_friak', name: 'Friåkning', desc: 'Åk förbi försvaret och skjut', play: 'run', rushes: 3, intro: ['FRIÅKNING', 'Kliv undan backarna, hoppa över klubborna'], stars: (S, won) => won ? three(S.goals + S.hearts, 1, 5, 7) : 0, sum: S => `${S.goals} mål, ${S.hits} förbi försvaret` },
].map(l => ({ ...l, kind: 'Hockey', sport: 'hockey' }));
const FOTBOLL = [
  { id: 'f_straff', name: 'Straffsparkar', desc: 'Tio sparkar mot målvakten', play: 'shoot', tries: 10, intro: ['STRAFFSPARKAR', 'Kliv i sidled för att sikta, sparka för att skjuta'], stars: S => three(S.goals, 2, 5, 8), sum: goals },
  { id: 'f_prick', name: 'Prickspark', desc: 'Sparka på prickarna i 60 sekunder', play: 'targets', time: 60, intro: ['PRICKSPARK', 'Ställ dig mitt för pricken och sparka'], stars: S => three(S.goals, 4, 9, 15), sum: S => `${S.goals} träffar på ${S.tries} sparkar` },
  { id: 'f_mal', name: 'Målvakt', desc: 'Rädda bollen med händerna', play: 'keeper', tries: 15, intro: ['MÅLVAKT', 'Sträck handskarna mot ringen'], stars: S => three(S.goals, 4, 8, 12), sum: S => `${S.goals} räddningar på ${S.tries} skott` },
  { id: 'f_nick', name: 'Nickmästaren', desc: 'Hoppa och nicka in inläggen', play: 'header', tries: 12, intro: ['NICKMÄSTAREN', 'Ställ dig i ringen och hoppa när bollen kommer'], stars: S => three(S.goals, 3, 6, 9), sum: goals },
].map(l => ({ ...l, kind: 'Fotboll', sport: 'fotboll', strike: ['shoot', 'targets'].includes(l.play) ? 'kick' : null }));

// Startmenyn. En ny sport är en ny post här.
export const GAMES = [
  { id: 'block', name: 'Blockvärlden', desc: 'Slå monster, ducka och hoppa', thumb: 'skog', pick: 'Välj bana', levels: LEVELS },
  { id: 'spring', name: 'Springbanan', desc: 'Spring, hoppa och samla, inga fiender', thumb: SPRING[0].id, pick: 'Välj bana', levels: SPRING },
  { id: 'hockey', name: 'Hockey', desc: 'Skjut, rädda och åk förbi', thumb: 'h_straff', pick: 'Välj läge', levels: HOCKEY },
  { id: 'fotboll', name: 'Fotboll', desc: 'Sparka, nicka och stå i mål', thumb: 'f_straff', pick: 'Välj läge', levels: FOTBOLL },
  { id: 'tennis', name: 'Tennis', desc: 'Svinga racketen, tre lägen', thumb: 't_match', pick: 'Välj läge', levels: TENNIS },
  { id: 'basket', name: 'Basket', desc: 'Kasta i korgen och fånga pass', thumb: 'b_straff', pick: 'Välj läge', levels: BASKET },
  { id: 'pingis', name: 'Pingis', desc: 'Snabba bollar över bordet', thumb: PINGIS[0].id, pick: 'Välj läge', levels: PINGIS },
  { id: 'bowling', name: 'Bowling', desc: 'Rulla klotet och fäll käglorna', thumb: BOWLING[0].id, pick: 'Välj läge', levels: BOWLING },
  { id: 'golf', name: 'Golf', desc: 'Svinga klubban och hitta hålet', thumb: GOLF[0].id, pick: 'Välj läge', levels: GOLF },
  { id: 'boxning', name: 'Boxning', desc: 'Slagserier och ronder, för vuxna', thumb: BOXNING[0].id, pick: 'Välj läge', levels: BOXNING },
  { id: 'dart', name: 'Dart', desc: '301, duell och närmast mitten, för vuxna', thumb: DARTS[0].id, pick: 'Välj läge', levels: DARTS },
];

export function starsFor(level, S, won) {
  if (level.stars) return level.stars(S, won);
  if (level.score === 'punch') { const q = S.hits / Math.max(1, S.spawned); return q > 0.8 ? 3 : q > 0.55 ? 2 : S.hits > 5 ? 1 : 0; }
  if (level.score === 'time') return S.t > 150 ? 3 : S.t > 80 ? 2 : S.t > 35 ? 1 : 0;
  return !won ? 0 : S.hearts >= 4 ? 3 : S.hearts >= 2 ? 2 : 1;
}
