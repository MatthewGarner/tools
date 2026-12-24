/* SVG for the score distributions + an HTML natural-frequency box. Pure — SVG as
   strings, XML-safe (double-quoted attrs, single-quoted font stacks via txt()).
   The two Gaussians are drawn at EQUAL height with a caption, not scaled by class
   share: at the base rates this tool is about (1–2%) a share-scaled real curve is
   invisible, so the dots below carry the base rate and the curves show the
   overlap/threshold trade-off (the standard signal-detection picture). */
import {esc} from '../assets/svg.js';
import {SANS, SERIF, FIG, txt, useFace} from './face.js';
import {LIMITS, ratePct, ratesLine} from './engine.js';

/* score axis + plot margins, shared so app.js can invert a drag's clientX → t */
export const AXIS = {X0: -3, X1: 8, ML: 16, MR: 16};
const {X0, X1} = AXIS;
const pdf = z => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
const PEAK = pdf(0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = n => (Math.round(n * 10) / 10).toString();

/* invert the x-map: a pointer x within the SVG's own coordinate space → threshold */
export function tFromSvgX(svgX, w){
  return clamp(X0 + (svgX - AXIS.ML) / (w - AXIS.ML - AXIS.MR) * (X1 - X0), LIMITS.tMin, LIMITS.tMax);
}

export function renderDistributions({baseRate, dprime, t}, c, {w, h, intent}){
  useFace(intent);
  const ml = AXIS.ML, mr = AXIS.MR, mt = 44, mb = 62, narrow = w < 520;
  const px = w - ml - mr, py = h - mt - mb, base = mt + py;
  const xp = x => ml + (x - X0) / (X1 - X0) * px;
  const yp = v => base - clamp(v, 0, 1) * py;
  const centre = clamp(dprime, 0, X1), cut = clamp(t, X0, X1), tx = xp(cut);

  /* one class's curve between two scores */
  const points = (mid, from, to) => {
    const pts = [];
    for(let k = 0; k <= 120; k++){
      const x = from + (to - from) * k / 120;
      pts.push(r1(xp(x)) + ',' + r1(yp(pdf(x - mid) / PEAK)));
    }
    return pts.join(' L');
  };
  const area = (mid, from, to, fill, opacity) => to - from < 1e-6 ? '' :
    '<path d="M' + r1(xp(from)) + ',' + r1(base) + ' L' + points(mid, from, to) + ' L' + r1(xp(to)) + ',' + r1(base) +
    ' Z" fill="' + fill + '" fill-opacity="' + opacity + '"/>';

  const parts = [];
  parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
    '" viewBox="0 0 ' + w + ' ' + h + '" class="dists" font-family="' + SANS + '"' + FIG + '>');

  // each class is pale where it stays quiet and strong where it sets off the alarm
  parts.push(area(0, X0, cut, c.muted, 0.12), area(centre, X0, cut, c.accent, 0.10));
  parts.push(area(centre, cut, X1, c.accent, 0.40), area(0, cut, X1, c.ink, 0.62));   // false alarms in ink, like their dots
  parts.push('<path d="M' + points(0, X0, X1) + '" fill="none" stroke="' + c.muted + '" stroke-width="1.5"/>');
  parts.push('<path d="M' + points(centre, X0, X1) + '" fill="none" stroke="' + c.accent + '" stroke-width="2"/>');

  // baseline + integer ticks
  parts.push('<line x1="' + ml + '" y1="' + base + '" x2="' + (ml + px) + '" y2="' + base +
    '" stroke="' + c.border + '" stroke-width="1"/>');
  for(let x = X0; x <= X1; x++){
    if(narrow && x % 2) continue;
    parts.push(txt(xp(x), base + 18, String(x).replace('-', '−'), 12, c.muted, {anchor: 'middle'}));
  }

  // curve labels, pushed apart when the curves nearly coincide
  const close = xp(centre) - xp(0) < 96;
  parts.push(txt(xp(0) + (close ? -8 : 0), mt - 8, 'Benign', 13, c.muted, {anchor: close ? 'end' : 'middle', weight: 600}));
  parts.push(txt(Math.min(w - 40, xp(centre) + (close ? 8 : 0)), mt - 8, 'Real issues', 13, c.accentInk || c.accent, {anchor: close ? 'start' : 'middle', weight: 600}));

  // threshold: drag group — line, round grip, value, 44px invisible hit rect
  parts.push('<g data-drag="threshold" tabindex="0" role="slider" aria-label="Alarm threshold"' +
    ' aria-valuemin="-3" aria-valuemax="6" aria-valuenow="' + r1(t) + '">');
  parts.push('<line x1="' + r1(tx) + '" y1="20" x2="' + r1(tx) + '" y2="' + (base + 42) +
    '" stroke="' + c.ink + '" stroke-width="1.5"/>');
  parts.push('<circle cx="' + r1(tx) + '" cy="' + r1(mt + py / 2) + '" r="8" fill="' + c.ink + '" stroke="' + c.card + '" stroke-width="2"/>');
  parts.push(txt(clamp(tx, 64, w - 64), 13, 'Threshold ' + r1(t).replace('-', '−'), 13, c.ink, {anchor: 'middle', weight: 600, halo: c.card}));
  parts.push('<rect data-hit="" x="' + r1(tx - 22) + '" y="0" width="44" height="' + (base + 42) +
    '" fill="' + c.bg + '" fill-opacity="0"/>');
  parts.push('</g>');
  // what each side of the threshold means
  if(tx - 10 > ml + 72) parts.push(txt(tx - 10, base + 38, '← Stays quiet', 12, c.ink, {anchor: 'end', weight: 600}));
  if(tx + 10 < w - 96) parts.push(txt(tx + 10, base + 38, 'Sets off the alarm →', 12, c.ink, {weight: 600}));

  // caption
  parts.push(txt(ml, h - 4, narrow ? 'Detector score. Both curves are drawn at one height.' :
    'Detector score. Both curves are drawn at the same height; the dots below show the base rate.', 12, c.muted));

  parts.push('</svg>');
  return parts.join('');
}

/* The headings of the two groups of dots: every count sits with the dots it counts. */
export function renderBins({tp, fp, tn, fn}){
  const bin = (n, name, parts) => '<h3 class="bin"><b>' + n + '</b> ' + name + '<span>' + parts + '</span></h3>';
  return bin(tp + fp, tp + fp === 1 ? 'alarm' : 'alarms', tp + ' real, ' + fp + ' false') +
    bin(tn + fn, 'quiet', tn + ' correctly quiet, ' + fn + ' missed');
}

/* The three rates, each with what it is a share of. */
export function renderBox(rates){
  const rate = (label, val, means) => '<div><dt>' + label + '</dt><dd><b class="fig">' + esc(ratePct(val)) + '</b> ' + means + '</dd></div>';
  return '<dl class="rates">' +
    rate('Precision', rates.precision, 'of alarms are real') +
    rate('Sensitivity', rates.sensitivity, 'of real issues set off the alarm') +
    rate('Specificity', rates.specificity, 'of benign cases stay quiet') + '</dl>';
}

/* A recipient needs the base-rate argument, not just the detector curves.
   Export the same expected counts as the live natural frequencies. */
export function renderArtefact(params, counts, reading, c, href = '', intent){
  useFace(intent);
  const W = 900, P = 32, s = [];
  let y = 36;
  const line = (text, size = 14, color = c.ink, weight = 400) => {
    const max = Math.floor((W - P * 2) / (size * .56));
    const chunks = String(text).match(new RegExp('.{1,' + max + '}(?:\\s|$)|.{1,' + max + '}', 'g')) || [];
    for(const chunk of chunks){ s.push(txt(P, y, chunk.trim(), size, color, {weight, family: size === 26 ? SERIF : undefined})); y += size * 1.45; }
  };
  line('ALARM · BASE RATE', 12, c.muted, 700);
  y += 12; line(reading.alarm, 26, c.ink, 400);
  line(reading.miss, 14); y += 8;
  line('Base rate ' + Number((params.baseRate * 100).toPrecision(3)) + '% · detector d′ ' + r1(params.dprime) + ' · threshold ' + r1(params.t), 14, c.muted);
  line(ratesLine(reading.rates), 13, c.muted);
  y += 18;
  const plot = renderDistributions(params, c, {w: W - P * 2, h: 238, intent})
    .replace('class="dists"', 'x="' + P + '" y="' + y + '"');
  s.push(plot); y += 264;
  line('1,000 CASES, ON AVERAGE', 12, c.muted, 700); y += 8;
  /* Three small groups on row one; the large quiet group is a full-width band on row two (same dot size and pitch). */
  const group = (x, top, key, label, columns) => {
    s.push(txt(x, top + 28, String(counts[key]), 30, c.ink, {weight: 700}));
    s.push(txt(x, top + 49, label, 13, c.muted));
    for(let j = 0; j < counts[key]; j++) s.push('<circle cx="' + (x + (j % columns) * 8 + 3) + '" cy="' + (top + 68 + Math.floor(j / columns) * 7) + '" r="2" fill="' + (key === 'tp' || key === 'fn' ? c.accent : c.muted) + '"/>');
    return top + 90 + Math.ceil(counts[key] / columns) * 7;
  };
  let rowEnd = y;
  [['tp', 'true alarms'], ['fp', 'false alarms'], ['fn', 'missed real cases']].forEach(([key, label], i) => { rowEnd = Math.max(rowEnd, group(P + i * 212, y, key, label, 20)); });
  y = group(P, rowEnd, 'tn', 'correctly quiet', Math.floor((W - P * 2) / 8));
  line('Counts are the model\'s average, rounded to whole cases. A real 1,000 cases will differ.', 12, c.muted);
  line('The model assumes normal scores with equal spread. The threshold sets the balance between misses and false alarms.', 12, c.muted);
  if(href){ y += 8; line('Open this model: ' + href, 12, c.muted); }
  const H = Math.ceil(y + 24);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' + esc(reading.alarm) + '"><rect width="' + W + '" height="' + H + '" fill="' + c.card + '"/>' + s.join('') + '</svg>';
}
