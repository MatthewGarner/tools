/* Preset resolution, rule evaluation, point-in-zone, zone geometry. Pure. */

const ALWAYS = [{expr:'x', op:'>', val:-1}];   // internal catch-all

/* Every preset's verdict() returns {line, fig}: the one quotable sentence and the
   ONE load-bearing figure inside it, verbatim, so the renderer can mark it in brand
   without re-deriving (or regexing) the number. Swiss 6b. */
export const PRESETS = {
  assumptions: {
    axes: {x:{label:'Evidence', low:'none', high:'strong'}, y:{label:'Importance', low:'low', high:'high'}},
    grid: null, cellNames: [],
    ruleZones: [
      {name:'test first',     tone:'bad',  rules:[{expr:'x', op:'<', val:50}, {expr:'y', op:'>', val:50}]},
      {name:'keep an eye on', tone:'warn', rules:[{expr:'x+y', op:'>', val:100}]},
      {name:'safe enough',    tone:'good', rules: ALWAYS},
    ],
    fields: ['test'],
    advice: {
      'test first': 'High importance, weak evidence. Design a cheap test before you build.',
      'keep an eye on': 'Important or thin evidence. Check again when new evidence arrives.',
      'safe enough': 'Strong evidence or low importance. Spend discovery effort elsewhere.',
    },
    flag: (item, zone) => zone === 'test first' && !item.fields.some(f => f.key === 'test')
      ? 'no test designed. Pick a method: interview, prototype or data pull.' : null,
    verdict(st){
      if(!st.placed) return {line: 'No assumptions are placed. Drag assumptions onto the map.', fig: ''};
      const tf = (st.byZone.get('test first') || []).length;
      const nt = st.flagged.length;
      const fig = tf + ' of ' + st.placed;
      return {line: fig + ' assumption' + (st.placed === 1 ? '' : 's') + (tf === 1 ? ' is' : ' are') +
        ' in test first' + (nt ? '. ' + nt + (nt === 1 ? ' has' : ' have') + ' no test designed.' : '.'),
        fig};
    },
  },
  stakeholders: {
    axes: {x:{label:'Interest', low:'low', high:'high'}, y:{label:'Power', low:'low', high:'high'}},
    grid: {cols:2, rows:2},
    cellNames: [
      {col:1, row:2, name:'keep satisfied'}, {col:2, row:2, name:'manage closely'},
      {col:1, row:1, name:'monitor'},        {col:2, row:1, name:'keep informed'},
    ],
    ruleZones: [], fields: ['attitude'],
    advice: {
      'manage closely': 'High power, high interest. Engage directly and often.',
      'keep satisfied': 'High power, low interest. Keep them content with little contact. Watch for a rise in interest.',
      'keep informed': 'High interest, low power. Send accurate updates. They can spread your message.',
      'monitor': 'Low power, low interest. Check now and then. Do not spend much effort.',
    },
    flag: item => item.y != null && item.y > 50 && !item.fields.some(f => f.key === 'attitude')
      ? 'high power, no attitude field' : null,
    verdict(st){
      if(!st.placed) return {line: 'No stakeholders are placed. Drag stakeholders onto the grid.', fig: ''};
      const mc = (st.byZone.get('manage closely') || []).length;
      const fig = mc + ' stakeholder' + (mc === 1 ? '' : 's');
      return {line: fig + (mc === 1 ? ' is' : ' are') + ' in manage closely' +
        (st.flagged.length ? '. ' + st.flagged.length + (st.flagged.length === 1 ? ' has' : ' have') + ' high power and no attitude field.' : '.'),
        fig};
    },
  },
  futures: {
    axes: {x:{label:'Uncertainty A', low:'one pole', high:'other pole'},
           y:{label:'Uncertainty B', low:'one pole', high:'other pole'}},
    grid: {cols:2, rows:2},
    cellNames: [
      {col:1, row:2, name:'Scenario A'}, {col:2, row:2, name:'Scenario B'},
      {col:1, row:1, name:'Scenario C'}, {col:2, row:1, name:'Scenario D'},
    ],
    ruleZones: [], fields: [],
    advice: {},
    axisHint: 'The futures preset needs your two critical uncertainties as x: and y: labels.',
    flag: () => null,
    verdict(st){
      if(!st.placed) return {line: 'No signals are placed. Drag signals into the worlds.', fig: ''};
      const occupied = [...st.byZone.values()].filter(v => v.length).length;
      const fig = occupied + ' of 4 worlds';
      return {line: st.placed + ' signal' + (st.placed === 1 ? '' : 's') + ' across ' + fig + '.', fig};
    },
  },
  risk: {
    axes: {x:{label:'Probability', low:'rare', high:'likely'}, y:{label:'Impact', low:'minor', high:'severe'}},
    grid: {cols:3, rows:3}, cellNames: [],
    ruleZones: [
      {name:'severe',   tone:'bad',  rules:[{expr:'x+y', op:'>', val:140}]},
      {name:'moderate', tone:'warn', rules:[{expr:'x+y', op:'>', val:90}]},
      {name:'low',      tone:'good', rules: ALWAYS},
    ],
    fields: ['owner', 'mitigation'],
    advice: {
      severe: 'Mitigate, transfer or stop the risk. Name an owner.',
      moderate: 'Plan a response. Set a trigger to review it.',
      low: 'Accept the risk. Review it on a regular schedule.',
    },
    flag: (item, zone) => zone === 'severe' && !item.fields.some(f => f.key === 'owner')
      ? 'severe risk with no owner' : null,
    sortItems: (a, b) => (b.x + b.y) - (a.x + a.y),
    verdict(st){
      if(!st.placed) return {line: 'No risks are placed. Drag risks onto the grid.', fig: ''};
      const sev = st.byZone.get('severe') || [];
      const fig = sev.length + ' of ' + st.placed;
      return {line: fig + ' risk' + (st.placed === 1 ? '' : 's') + (sev.length === 1 ? ' is' : ' are') +
        ' in severe' + (sev.length ? '. Worst: “' + sev[0].label + '”.' : '.'), fig};
    },
  },
  skills: {
    axes: {x:{label:'Coverage', low:'one person', high:'whole team'},
           y:{label:'Criticality', low:'nice-to-have', high:'critical'}},
    grid: null, cellNames: [],
    ruleZones: [
      {name:'bus factor', tone:'bad',  rules:[{expr:'x', op:'<', val:35}, {expr:'y', op:'>', val:60}]},
      {name:'thin',       tone:'warn', rules:[{expr:'x', op:'<', val:50}]},
      {name:'covered',    tone:'good', rules: ALWAYS},
    ],
    fields: ['owner', 'backup'],
    advice: {
      'bus factor': 'Critical skill, one person. Pair, document and rotate before that person leaves.',
      'thin': 'Coverage is shallow. Schedule shadowing before it matters.',
      'covered': 'Coverage is broad. Make sure hiring and rotation keep it broad.',
    },
    flag: (item, zone) => zone === 'bus factor' && !item.fields.some(f => f.key === 'backup')
      ? 'no backup named. Choose who learns this next.' : null,
    verdict(st){
      if(!st.placed) return {line: 'No skills are placed. Drag skills onto the map.', fig: ''};
      const bf = (st.byZone.get('bus factor') || []).length;
      const fig = bf + ' of ' + st.placed;
      return {line: fig + ' skill' + (st.placed === 1 ? '' : 's') + (bf === 1 ? ' is' : ' are') +
        ' a bus-factor risk' + (st.flagged.length ? '. ' + st.flagged.length + (st.flagged.length === 1 ? ' has' : ' have') + ' no backup named.' : '.'),
        fig};
    },
  },
  rag: {
    axes: {x:{label:'Evidence for the status', low:'opinion', high:'data'},
           y:{label:'Trajectory', low:'worsening', high:'improving'}},
    grid: null, cellNames: [],
    ruleZones: [
      {name:'watermelon watch', tone:'bad',  rules:[{expr:'x', op:'<', val:50}, {expr:'y', op:'<', val:50}]},
      {name:'verify',           tone:'warn', rules:[{expr:'x', op:'<', val:50}]},
      {name:'trust the colour', tone:'good', rules: ALWAYS},
    ],
    fields: ['reported'],
    advice: {
      'watermelon watch': 'Weak evidence and a worsening trajectory. The reported status can hide a problem. Ask for the underlying number.',
      'verify': 'The status can be right, but the evidence is weak. Agree what evidence would confirm it.',
      'trust the colour': 'Strong evidence and a stable or improving trajectory. Accept the reported status.',
    },
    flag: (item, zone) => zone === 'watermelon watch' &&
      item.fields.some(f => f.key === 'reported' && /green/i.test(f.val))
      ? 'reported green. Challenge it this week.' : null,
    verdict(st){
      if(!st.placed) return {line: 'No workstreams are placed. Drag workstreams onto the map.', fig: ''};
      const wm = (st.byZone.get('watermelon watch') || []).length;
      const fig = wm + ' of ' + st.placed;
      return {line: fig + ' workstream' + (st.placed === 1 ? '' : 's') + (wm === 1 ? ' is' : ' are') +
        ' in watermelon watch' + (st.flagged.length ? '. ' + st.flagged.length + ' reported green.' : '.'),
        fig};
    },
  },
};
export const PRESET_NAMES = Object.keys(PRESETS);

const EVAL = {x: p => p[0], y: p => p[1], 'x+y': p => p[0] + p[1], 'x-y': p => p[0] - p[1]};

export function ruleHolds(rule, x, y){
  const v = EVAL[rule.expr]([x, y]);
  return rule.op === '<' ? v < rule.val : v > rule.val;
}

export function resolve(model){
  const def = model.preset ? PRESETS[model.preset] : null;
  const warnings = [];
  const x = model.axes.x || (def ? def.axes.x : {label:'X', low:'low', high:'high'});
  const y = model.axes.y || (def ? def.axes.y : {label:'Y', low:'low', high:'high'});
  if(!def && !model.axes.x) warnings.push('no x: axis label. The tool uses "X".');
  if(!def && !model.axes.y) warnings.push('no y: axis label. The tool uses "Y".');
  if(def && def.axisHint && !model.axes.x && !model.axes.y) warnings.push(def.axisHint);

  const grid = model.grid || (def ? def.grid : null);

  /* cell names: preset applies only to its own (un-overridden) grid; user lines merge per-cell */
  const cells = new Map();
  if(def && def.grid && !model.grid)
    for(const c of def.cellNames) cells.set(c.col + ',' + c.row, {name: c.name, srcLine: null});
  for(const c of model.cellNames){
    if(!grid){ warnings.push('line ' + (c.srcLine + 1) + ': zone ' + c.col + ',' + c.row +
      ' has no grid. Add zones: grid NxM.'); continue; }
    if(c.col < 1 || c.col > grid.cols || c.row < 1 || c.row > grid.rows){
      warnings.push('line ' + (c.srcLine + 1) + ': zone ' + c.col + ',' + c.row +
        ' is outside the ' + grid.cols + 'x' + grid.rows + ' grid'); continue; }
    cells.set(c.col + ',' + c.row, {name: c.name, srcLine: c.srcLine});
  }

  /* rule zones: any user rule zone replaces the preset's set wholesale */
  const presetTone = name => {
    const z = def && def.ruleZones.find(z => z.name === name);
    return z ? z.tone : 'accent';
  };
  const rz = model.ruleZones.length
    ? model.ruleZones.map(z => ({name: z.name, rules: z.rules, tone: presetTone(z.name), srcLine: z.srcLine}))
    : (def ? def.ruleZones.map(z => ({...z, srcLine: null})) : []);
  const seen = new Set();
  for(const z of rz){
    if(seen.has(z.name)) warnings.push('zone "' + z.name + '" is declared twice. The tool uses the first.');
    seen.add(z.name);
  }

  const zones = [];
  for(const z of rz) zones.push({id: 'r:' + z.name, kind: 'rule', name: z.name,
    tone: z.tone || 'accent', rules: z.rules, srcLine: z.srcLine ?? null});
  if(grid)
    for(let r = grid.rows; r >= 1; r--) for(let c = 1; c <= grid.cols; c++){
      const nm = cells.get(c + ',' + r);
      zones.push({id: 'c:' + c + ',' + r, kind: 'cell', col: c, row: r,
        name: nm ? nm.name : c + ',' + r, anonymous: !nm,
        tone: nm ? 'accent' : 'none', srcLine: nm ? nm.srcLine : null});
    }
  zones.push({id: 'unzoned', kind: 'unzoned', name: 'unzoned', tone: 'none', srcLine: null});
  return {preset: model.preset, def, x, y, grid, zones, warnings};
}

export function zoneFor(resolved, x, y){
  for(const z of resolved.zones){
    if(z.kind === 'rule' && z.rules.every(r => ruleHolds(r, x, y))) return z;
    if(z.kind === 'cell'){
      const {cols, rows} = resolved.grid;
      const c = Math.min(Math.floor(x / (100 / cols)), cols - 1) + 1;
      const r = Math.min(Math.floor(y / (100 / rows)), rows - 1) + 1;
      if(c === z.col && r === z.row) return z;
    }
    if(z.kind === 'unzoned') return z;
  }
}

/* Sutherland–Hodgman: clip pts against half-plane f(p) >= 0 */
function clipHalfPlane(pts, f){
  const out = [];
  for(let i = 0; i < pts.length; i++){
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const fa = f(a), fb = f(b);
    if(fa >= 0) out.push(a);
    if((fa >= 0) !== (fb >= 0)){
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export function zonePolygon(resolved, zone){
  if(zone.kind === 'cell'){
    const {cols, rows} = resolved.grid;
    const w = 100 / cols, h = 100 / rows;
    const x0 = (zone.col - 1) * w, y0 = (zone.row - 1) * h;
    return [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
  }
  if(zone.kind !== 'rule') return null;
  let pts = [[0, 0], [100, 0], [100, 100], [0, 100]];
  for(const r of zone.rules){
    const f = r.op === '<' ? p => r.val - EVAL[r.expr](p) : p => EVAL[r.expr](p) - r.val;
    pts = clipHalfPlane(pts, f);
    if(pts.length < 3) return null;
  }
  return pts;
}

export function centroid(pts){
  let a = 0, cx = 0, cy = 0;
  for(let i = 0; i < pts.length; i++){
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    const f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if(Math.abs(a) < 1e-9) return pts[0];
  return [cx / (3 * a), cy / (3 * a)];
}

/* paint order: cells first (base layer), then rule zones lowest-precedence-first,
   so overpainting with OPAQUE fills makes the topmost paint = the winning zone */
export function paintOrder(resolved){
  const cells = resolved.zones.filter(z => z.kind === 'cell');
  const rules = resolved.zones.filter(z => z.kind === 'rule').slice().reverse();
  return [...cells, ...rules]
    .map(z => ({zone: z, pts: zonePolygon(resolved, z)}))
    .filter(e => e.pts && e.pts.length >= 3);
}

/* Internal zone geometry is deliberately broader than what a person should see:
   a lower-priority rule can run beneath an earlier rule without changing the
   decision. A visible hairline is therefore emitted only where two adjacent
   samples resolve to different winning zones. */
export function effectiveBoundaries(resolved){
  const raw = [];
  for(const {pts} of paintOrder(resolved)) for(let i = 0; i < pts.length; i++){
    const from = pts[i], to = pts[(i + 1) % pts.length];
    const frame = (from[0] === to[0] && (from[0] === 0 || from[0] === 100)) ||
      (from[1] === to[1] && (from[1] === 0 || from[1] === 100));
    if(!frame) raw.push({from, to});
  }
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const intersection = (a, b, c, d) => {
    const ab = [b[0] - a[0], b[1] - a[1]], cd = [d[0] - c[0], d[1] - c[1]];
    const den = cross(ab, cd);
    if(Math.abs(den) < 1e-8) return null;
    const ac = [c[0] - a[0], c[1] - a[1]], t = cross(ac, cd) / den, u = cross(ac, ab) / den;
    return t > 1e-7 && t < 1 - 1e-7 && u >= -1e-7 && u <= 1 + 1e-7
      ? [a[0] + ab[0] * t, a[1] + ab[1] * t] : null;
  };
  const key = p => Math.round(p[0] * 1e6) + ',' + Math.round(p[1] * 1e6);
  const out = [], seen = new Set();
  for(const edge of raw){
    const cuts = [edge.from, edge.to];
    for(const other of raw){
      const at = intersection(edge.from, edge.to, other.from, other.to);
      if(at) cuts.push(at);
    }
    const dx = edge.to[0] - edge.from[0], dy = edge.to[1] - edge.from[1], length = Math.hypot(dx, dy);
    cuts.sort((a, b) => ((a[0] - edge.from[0]) * dx + (a[1] - edge.from[1]) * dy) -
      ((b[0] - edge.from[0]) * dx + (b[1] - edge.from[1]) * dy));
    for(let i = 0; i < cuts.length - 1; i++){
      const from = cuts[i], to = cuts[i + 1];
      if(Math.hypot(to[0] - from[0], to[1] - from[1]) < 1e-7) continue;
      const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], sample = .04;
      const nx = -dy / length * sample, ny = dx / length * sample;
      const left = [mid[0] + nx, mid[1] + ny], right = [mid[0] - nx, mid[1] - ny];
      if(left.some(v => v <= 0 || v >= 100) || right.some(v => v <= 0 || v >= 100)) continue;
      if(zoneFor(resolved, left[0], left[1]).id === zoneFor(resolved, right[0], right[1]).id) continue;
      const signature = [key(from), key(to)].sort().join('|');
      if(!seen.has(signature)){ seen.add(signature); out.push({from, to}); }
    }
  }
  return out;
}

/* label anchor per zone: mean of the lattice samples the zone actually wins,
   snapped to the nearest winning sample if the mean falls in another zone */
export function labelAnchors(resolved, step = 4){
  const samples = new Map();
  for(let x = step / 2; x < 100; x += step) for(let y = step / 2; y < 100; y += step){
    const z = zoneFor(resolved, x, y);
    if(z.kind === 'unzoned') continue;
    if(!samples.has(z.id)) samples.set(z.id, []);
    samples.get(z.id).push([x, y]);
  }
  const out = new Map();
  for(const [id, pts] of samples){
    let ax = 0, ay = 0;
    for(const [x, y] of pts){ ax += x; ay += y; }
    ax /= pts.length; ay /= pts.length;
    if(zoneFor(resolved, ax, ay).id !== id){
      let best = pts[0], bd = Infinity;
      for(const p of pts){
        const d = (p[0] - ax) ** 2 + (p[1] - ay) ** 2;
        if(d < bd){ bd = d; best = p; }
      }
      [ax, ay] = best;
    }
    out.set(id, [ax, ay]);
  }
  return out;
}
