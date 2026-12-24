import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate} from '../engine.js';
import {render, treeVerdictParts} from '../render.js';

const ctx = (extra = {}) => ({
  colors: {card:'#fff', border:'#ddd', ink:'#222', muted:'#667', accent:'#08c',
    bg:'#f7f8f6', err:'#b33', brandText:'#D62015'},
  measure: t => t.length * 7,
  ...extra,
});
const BID = 'title: Bid decision\nRoot\n  Bid: -150k\n    Outcome\n      Win (p=0.3-0.45): 2M to 5M\n      Lose (p=rest): 0\n  No bid: 0';

test('well-formed svg, no NaN, verdict present', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx());
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.ok(!svg.includes('NaN'));
  assert.ok(!svg.includes('VERDICT'));                // the page shows no label above the verdict, so neither does the export
  assert.ok(svg.includes('Choose Bid'));              // the recommended option leads the display line
  assert.ok(svg.includes('% of runs'));
});

/* ---- Swiss 6b: the display verdict + its one key figure ---- */

test('treeVerdictParts: the line names the recommended option and ends with its EV figure', () => {
  const m = parse(BID);
  const {line, fig} = treeVerdictParts(m, evaluate(m));
  assert.match(fig, /^£[\d.]+[kM]?$/, 'figure is the EV money string, got ' + fig);
  assert.equal(line, 'Choose Bid: expected value ' + fig);
  assert.ok(line.endsWith(fig), 'the figure is the last token — a wrap can never split it');
  assert.equal(line.indexOf(fig), line.lastIndexOf(fig), 'the figure appears exactly once');
});

test('treeVerdictParts: no verdict without a decision root', () => {
  const chanceOnly = parse('Weather\n  Sunny (p=0.7): 10\n  Rain (p=rest): -5');
  assert.deepEqual(treeVerdictParts(chanceOnly, evaluate(chanceOnly)), {line: '', fig: ''});
});

test('6b: exactly one brand tspan (the key figure), and the EV is not printed twice', () => {
  const m = parse(BID);
  const r = evaluate(m);
  const svg = render(m, r, ctx());
  const {fig} = treeVerdictParts(m, r);
  assert.equal((svg.match(/<tspan class="vfig" fill="#594278"/g) || []).length, 1, 'one highlighted figure in the verdict');
  assert.ok(svg.includes(">" + fig + "</tspan>"), 'the brand run IS the figure');
  assert.ok(!svg.includes('EV ' + fig), 'the evidence line drops EV — the display line carries it');
  assert.ok(svg.includes('P10 ') && svg.includes('P90 '), 'evidence line still supports the verdict');
});

test('6b: the verdict band height is content-driven — a long option pushes the tree down', () => {
  const short = parse(BID);
  const longLabel = parse(BID.replace('Bid: -150k',
    'Bid for the Acme framework contract with the incumbent supplier alongside us and a partner ' +
    'consortium covering the northern region: -150k'));
  const hOf = svg => +svg.match(/height="(\d+)"/)[1];
  const yOfFirstNode = svg => +svg.match(/<rect x="[\d.]+" y="([\d.]+)" width="14"/)[1];
  const a = render(short, evaluate(short), ctx()), b = render(longLabel, evaluate(longLabel), ctx());
  assert.ok(hOf(b) > hOf(a), 'a wrapped verdict makes the artefact taller');
  assert.ok(yOfFirstNode(b) > yOfFirstNode(a), 'and pushes the tree below it — never a collision');
});

test('policy path uses scheme accent; rejected branches stay readable and explicitly labelled', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx());
  assert.ok(svg.includes('#594278') && !svg.includes('#1F4FD8'), 'no palette: the policy path takes the house accent (light)');
  const ocean = render(parse('palette: ocean\n' + BID), evaluate(parse(BID)), ctx());
  assert.ok(ocean.includes('#1F4FD8'), 'palette: ocean keeps the ocean scheme accent on the policy path (light)');
  assert.ok(svg.includes('data-policy-state="alternative"'));
  assert.ok(svg.includes(' expected · alternative<'), 'said in words, not by colour alone');
  assert.ok(!svg.includes('opacity="0.42"'), 'alternatives are never globally faded');
});

test('money formatting: currency symbol, minus before symbol', () => {
  const m = parse('currency: $\nRoot\n  A: -150k\n    Out\n      W (p=0.5): 1M\n      L (p=rest): 0\n  B: 0');
  const svg = render(m, evaluate(m), ctx());
  assert.ok(svg.includes('−$150k'));
  assert.ok(!svg.includes('$-'));
});

test('flip section renders', () => {
  const m = parse('Root\n  Bid: -150k\n    Outcome\n      Win (p=0.6): 2M\n      Lose (p=rest): 0\n  No bid: 0');
  const svg = render(m, evaluate(m), ctx());
  assert.ok(svg.includes('Flip points'));
  assert.ok(svg.includes('flips if p(Win) &lt; 0.08') || svg.includes('flips if p(Win) &lt; 0.07'));
});

test('escaping in labels', () => {
  const m = parse('Root\n  A & B <opt>: 10\n  C: 5');
  const svg = render(m, evaluate(m), ctx());
  assert.ok(svg.includes('A &amp; B &lt;opt&gt;'));
});

test('slide mode scales wider; chance-only tree has no verdict', () => {
  const m = parse(BID);
  const r = evaluate(m);
  const wOf = svg => +svg.match(/width="(\d+)"/)[1];
  assert.ok(wOf(render(m, r, ctx({slide: true}))) > wOf(render(m, r, ctx())));
  const chanceOnly = parse('Weather\n  Sunny (p=0.7): 10\n  Rain (p=rest): -5');
  const svg2 = render(chanceOnly, evaluate(chanceOnly), ctx());
  assert.ok(!svg2.includes('class="vfig"'), 'a tree with only a chance root has no verdict band');
});

test('edit-in-place targets: tspans carry kind, line and raw source', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx({edit: true}));
  assert.ok(svg.includes('data-edit="prob"') && svg.includes('data-raw="0.3-0.45"'));
  assert.ok(svg.includes('data-edit="value"') && svg.includes('data-raw="2M to 5M"'));
  assert.ok(svg.includes('data-edit="label"'));
});

test('native SVG export strips every live edit and keyboard-focus hook', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx({intent: 'native', edit: true}));
  for(const token of ['data-edit=', 'data-menu=', 'data-hit=', 'data-raw=', 'tabindex=', 'role="button"']){
    assert.ok(!svg.includes(token), 'native SVG must omit ' + token);
  }
});

test('presentation export strips every live edit and keyboard-focus hook', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx({intent: 'presentation', edit: true}));
  for(const token of ['data-edit=', 'data-menu=', 'data-hit=', 'data-raw=', 'tabindex=', 'role="button"']){
    assert.ok(!svg.includes(token), 'presentation SVG must omit ' + token);
  }
});

test('chance children are possible outcomes, never chosen outcomes', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx({intent: 'live-narrow', width: 390}));
  assert.equal((svg.match(/POSSIBLE OUTCOME/g) || []).length, 2);
  assert.ok(!svg.includes('CHOSEN OUTCOME'));
});

test('zero-effective-probability chance children are explicitly excluded', () => {
  const m = parse('Root\n  Risk\n    Certain (p=1): 10\n    Impossible (p=rest): 999\n  Safe: 0');
  const svg = render(m, evaluate(m), ctx({intent: 'live-narrow', width: 390}));
  assert.ok(svg.includes('EXCLUDED · ZERO PROBABILITY'));
  assert.equal((svg.match(/POSSIBLE OUTCOME/g) || []).length, 1);
});

test('hero evidence compares the recommendation with its closest EV competitor', () => {
  const m = parse('Root\n  Distant: 0\n  Closest: 90\n  Recommend: 100');
  const svg = render(m, evaluate(m), ctx());
  assert.ok(svg.includes('higher expected value than Closest in'));
  assert.ok(!svg.includes('higher expected value than Distant in'));
});

test('card menus expose a dependable 44px SVG hit target', () => {
  const m = parse(BID);
  const svg = render(m, evaluate(m), ctx({edit: true}));
  assert.match(svg, /data-menu=""[\s\S]*data-hit=""[^>]*width="44"[^>]*height="44"[^>]*pointer-events="all"/);
});

/* B2: the priced-insistence walk's crossfade/hot-mark hooks. Doc has no
   title: line so srcLine matches the plan's canonical numbers directly —
   line 0 Root, line 1 Bid (root option), line 3 Win (the hot prob+value). */
const BID_NO_TITLE = 'Root\n  Bid: -150k\n    Outcome\n      Win (p=0.3-0.45): 2M to 5M\n      Lose (p=rest): 0\n  No bid: 0';

test('B2: ctx.hot marks the named prob/value tspans data-hot="" (edit + hot only)', () => {
  const m = parse(BID_NO_TITLE);
  const svg = render(m, evaluate(m), ctx({edit: true, hot: new Set(['prob:3', 'value:3'])}));
  assert.ok(svg.includes('data-hot=""'), 'bare data-hot="" attribute present');
  // both the Win probability tspan and the Win payoff tspan (line 3) are marked
  assert.equal((svg.match(/data-hot=""/g) || []).length, 2, 'both prob and value tspans on line 3 marked');
  assert.ok(/<line[^>]*stroke-dasharray/.test(svg), 'a dotted underline is drawn under the marked run(s)');
});

test('B2: root-child subtrees get data-opt="<srcLine>" (edit-gated crossfade addressing)', () => {
  const m = parse(BID_NO_TITLE);
  const svg = render(m, evaluate(m), ctx({edit: true}));
  assert.ok(svg.includes('data-opt="1"'), 'Bid (root option, line 1) addressable');
  assert.ok(svg.includes('data-opt="5"'), 'No bid (root option, line 5) addressable');
});

test('B2: MC readouts stamped data-mc="" and the verdict band wrapped data-verdict="" (edit-gated)', () => {
  const m = parse(BID_NO_TITLE);
  const svg = render(m, evaluate(m), ctx({edit: true}));
  assert.ok(svg.includes('data-mc=""'));
  assert.ok(svg.includes('data-verdict=""'));
});

test('B2: golden-safety — none of the edit-only marks appear when edit is falsy', () => {
  const m = parse(BID_NO_TITLE);
  const svg = render(m, evaluate(m), ctx({hot: new Set(['prob:3', 'value:3'])}));   // hot present, edit absent
  assert.ok(!svg.includes('data-hot'));
  assert.ok(!svg.includes('data-opt'));
  assert.ok(!svg.includes('data-mc'));
  assert.ok(!svg.includes('data-verdict'));
});

/* ---------- `verdict:` on the artefact (2026-07-31) ---------- */
test('verdict: off drops the whole band — line and the tool\'s evidence sentence', () => {
  const m = parse('verdict: off\n' + BID);
  const svg = render(m, evaluate(m), ctx());
  assert.ok(!svg.includes('class="vfig"'));
  assert.ok(!svg.includes('Choose Bid'));
  assert.ok(!svg.includes('% of runs'));       // the muted evidence goes with its line
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.ok(!svg.includes('NaN'));
});

test('verdict: <text> replaces the line AND the tool\'s evidence — a claim of yours is not propped up by a sentence of ours', () => {
  const m = parse('verdict: We bid, and we bid high\n' + BID);
  const svg = render(m, evaluate(m), ctx());
  assert.ok(!svg.includes('VERDICT'));
  assert.ok(svg.includes('We bid, and we bid high'));
  assert.ok(!svg.includes('Choose Bid'));
  assert.ok(!svg.includes('% of runs'));
});

test('verdict: an authored line still carries ONE brand figure, derived from its own text', () => {
  const m = parse('verdict: 3 of 5 outcomes lose money\n' + BID);
  const parts = treeVerdictParts(m, evaluate(m));
  assert.equal(parts.line, '3 of 5 outcomes lose money');
  assert.equal(parts.fig, '3');
});

test('verdict: an authored line survives a tree with no decision root, where the tool has nothing to say', () => {
  const m = parse('verdict: Nothing to choose here yet\nOutcome\n  Win (p=0.5): 10\n  Lose (p=rest): 0');
  assert.equal(treeVerdictParts(m, evaluate(m)).line, 'Nothing to choose here yet');
});

const DENSE = `title: Long-range launch decision
Decision
  Commit to the comprehensive partner-led launch with a deliberately long descriptive name: -250k
    Commercial response
      Strong adoption across the first customer cohort (p=0.3): 2M to 4M
      Useful signal but material rework remains (p=0.4): 300k to 900k
      Weak demand and an expensive retreat (p=rest): -1M to -400k
  Run a carefully bounded pilot before making the full commitment: -80k
    Evidence gate
      Customer evidence
        Clear pull from the intended audience (p=0.55): 900k to 1.4M
        Ambiguous signal requiring another round (p=rest): -180k to 120k
  Hold the current course and revisit after the planning window: 0`;

test('dense native output carries the exhaustive decision register', () => {
  const m=parse(DENSE),svg=render(m,evaluate(m),ctx({intent:'native'}));
  assert.ok(svg.includes('OPTIONS REGISTER · FULL MODEL'));
  for(const label of ['PROBABILITY','PAYOFF','EXPECTED VALUE','POLICY STATUS']) assert.ok(svg.includes(label));
  assert.ok(svg.includes('Commit to the comprehensive') && svg.includes('partner-led launch'));
  assert.ok(!svg.includes('NaN'));
});

test('edit chrome leaves geometry unchanged and register mirrors stay read-only', () => {
  const m=parse(DENSE),results=evaluate(m),plain=render(m,results,ctx({intent:'native'})),edited=render(m,results,ctx({intent:'native',edit:true}));
  const dims=svg=>svg.match(/^<svg[^>]*width="([\d.]+)" height="([\d.]+)"/).slice(1);
  assert.deepEqual(dims(edited),dims(plain));
  const mirrors=[...edited.matchAll(/<g data-register-row="[^"]+" data-mirror="">([\s\S]*?)<\/g>/g)].map(x=>x[1]);
  assert.ok(mirrors.length && mirrors.every(x=>!x.includes('data-edit=')));
});

test('every authored line has one canonical editable label in wide and narrow', () => {
  const m=parse(DENSE),results=evaluate(m),nodes=[];
  (function walk(node){if(!node.implicit)nodes.push(node);node.children.forEach(walk);})(m.root);
  for(const extra of [{intent:'live-wide'},{intent:'live-narrow',width:390}]){
    const svg=render(m,results,ctx({...extra,edit:true}));
    nodes.forEach(node=>assert.equal((svg.match(new RegExp('data-edit="label" data-line="'+node.srcLine+'"','g'))||[]).length,1,extra.intent+' line '+node.srcLine));
  }
});

test('phone remains a memo; Copy PNG is a complete, full-strength root decision comparison', () => {
  const m=parse(DENSE),results=evaluate(m),phone=render(m,results,ctx({intent:'live-narrow',width:390}));
  assert.match(phone,/width="390"/); assert.ok(phone.includes('data-memo-row')&&phone.includes('ON POLICY')); assert.ok(!phone.includes('data-tree-edge'));
  const slide=render(m,results,ctx({intent:'presentation'}));
  assert.match(slide,/^<svg[^>]*width="1920" height="1080"/);
  for(const label of ['Commit to the comprehensive', 'Run a carefully bounded pilot', 'Hold the current course']) assert.ok(slide.includes(label));
  for(const label of ['DECISION COMPARISON', 'MEAN EV', 'P10–P90', 'WIN RATE VS RECOMMENDATION',
    'CHANCE INPUTS', 'RECOMMENDED', 'COMPLETE ROOT COMPARISON · 3 OF 3 OPTIONS']) assert.ok(slide.includes(label), label);
  assert.equal((slide.match(/data-comparison-option=/g)||[]).length, 3);
  for(const label of ['MEAN EV', 'P10–P90', 'WIN RATE VS RECOMMENDATION'])
    assert.equal((slide.match(new RegExp(label,'g'))||[]).length,3,label+' appears once per root option');
  assert.ok(slide.includes('Commercial response › Strong adoption'), 'chance provenance is kept in-plane');
  assert.ok(!slide.includes('opacity='), 'alternatives remain full strength');
  assert.ok(!slide.includes('RECOMMENDED POLICY PATH'));
});

test('deep phone rows disclose their full ancestry after indentation is capped', () => {
  const source='Root decision\n  Expand\n    Market gate\n      Partner route\n        Evidence review\n          Strong signal: 100\n          Weak signal: -20\n  Stop: 0';
  const m=parse(source),phone=render(m,evaluate(m),ctx({intent:'live-narrow',width:390}));
  assert.ok(phone.includes('data-indent-capped=""'));
  assert.ok(phone.includes('data-ancestry="Root decision › Expand › Market gate › Partner route › Evidence review"'));
  assert.ok(phone.includes('Continues from · Root decision'));
});

test('coarse phone output offers only 44px card menus, not tiny inline field targets', () => {
  const m=parse(BID),phone=render(m,evaluate(m),ctx({intent:'live-narrow',width:390,edit:true,coarse:true,
    hot:new Set(['prob:4','value:4'])}));
  for(const kind of ['label','prob','value']) assert.ok(!phone.includes('data-edit="'+kind+'"'),kind+' is menu-only');
  assert.ok(!phone.includes('data-hot=""'));
  assert.equal((phone.match(/data-menu-only=""/g)||[]).length,(phone.match(/data-memo-row=/g)||[]).length);
  const menus=phone.match(/<g data-edit="cardmenu-[\s\S]*?<\/g>/g)||[];
  assert.ok(menus.length>0);
  assert.ok(menus.every(markup=>markup.includes('data-hit=""')&&markup.includes('width="44"')&&markup.includes('height="44"')));
});

test('coarse card menus carry exact source raws for prefilled field editing', () => {
  const m=parse(BID),phone=render(m,evaluate(m),ctx({intent:'live-narrow',width:390,edit:true,coarse:true}));
  const bidMenu=phone.match(/<g data-edit="cardmenu-decision" data-line="2"[^>]*>/)?.[0] || '';
  const winMenu=phone.match(/<g data-edit="cardmenu-leaf" data-line="4"[^>]*>/)?.[0] || '';
  assert.ok(bidMenu.includes('data-label-raw="Bid"')&&bidMenu.includes('data-value-raw="-150k"'));
  assert.ok(winMenu.includes('data-label-raw="Win"')&&winMenu.includes('data-prob-raw="0.3-0.45"')&&
    winMenu.includes('data-value-raw="2M to 5M"'));
});

test('phone alternatives use an explicit full-strength state instead of opacity', () => {
  const m=parse(BID),phone=render(m,evaluate(m),ctx({intent:'live-narrow',width:390}));
  assert.ok(phone.includes('data-policy-state="alternative"'));
  assert.ok(phone.includes('ALTERNATIVE PATH ·'));
  assert.ok(!phone.includes('opacity="0.42"'));
});

test('Decision comparison is truthfully partial when fixed-canvas capacity is exceeded and still includes the recommendation', () => {
  const options=Array.from({length:17},(_,i)=>'  Option '+String(i+1).padStart(2,'0')+': '+i).join('\n');
  const m=parse('title: Deliberately crowded comparison\nRoot\n'+options),slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('PARTIAL ROOT COMPARISON'));
  assert.ok(slide.includes('OF 17 OPTIONS'));
  assert.ok(slide.includes('Option 17') && slide.includes('RECOMMENDED'));
  assert.ok(slide.includes('The SVG export has all options and branches'));
});

test('Decision comparison qualifies its closest flip against the authored range', () => {
  const m=parse(BID),slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('CLOSEST DECISION FLIP'));
  assert.ok(slide.includes('OUTSIDE THE 90% RANGE'));
  assert.ok(slide.includes('Win'));
});

test('Decision comparison says when average values and the Monte Carlo pick differ', () => {
  const m=parse('Root\n  Risky\n    Hit (p=0.05-0.9): 1M\n    Miss (p=0.5): 0\n  Safe: 470k');
  const slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('SENSITIVITY AT AVERAGE VALUES'));
  assert.ok(slide.includes('At average values, Risky is ahead'));
  assert.ok(slide.includes('Across the full ranges, the model recommends Safe'));
  assert.ok(!slide.includes('CLOSEST DECISION FLIP'));
});

test('long authored verdict stays bounded and declares its slide truncation', () => {
  const verdict='A deliberately overlong authored conclusion '.repeat(70)+'ends here';
  const m=parse('verdict: '+verdict+'\nRoot\n  A: 10\n  B: 5');
  const slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('VERDICT SHORTENED'));
  assert.ok(slide.includes('The SVG export keeps the full verdict'));
  const ys=[...slide.matchAll(/\sy="(-?[\d.]+)"/g)].map(match=>+match[1]);
  assert.ok(ys.length && Math.min(...ys)>=0 && Math.max(...ys)<=1080,
    'all authored-verdict composition remains on the 1080 canvas');
  assert.equal((slide.match(/data-comparison-option=/g)||[]).length,2);
});

test('long option titles are visibly abbreviated and cards preserve metric/provenance separation', () => {
  const long='An exceptionally long option title whose important distinguishing suffix is ALPHA '.repeat(12);
  const m=parse('Root\n  '+long+': 10\n  Brief: 5'),slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('…'));
  assert.ok(slide.includes('OPTION TITLES SHORTENED'));
  const cards=[...slide.matchAll(/data-comparison-option="[^"]+"><rect[^>]*height="([\d.]+)"/g)].map(match=>+match[1]);
  assert.deepEqual(cards.length,2);
  assert.ok(cards.every(height=>height>=136));
  for(const card of slide.matchAll(/data-comparison-option="[^"]+"[\s\S]*?<text[^>]*y="([\d.]+)"[^>]*>MEAN EV<\/text>[\s\S]*?<text[^>]*y="([\d.]+)"[^>]*>[^<]*<\/text>[\s\S]*?<text[^>]*y="([\d.]+)"[^>]*>CHANCE INPUTS<\/text>/g)){
    assert.ok(+card[3]-(+card[2])>=12,'chance provenance clears the metric-value baseline');
  }
});

test('chance-only and leaf Copy PNGs give an explicit SVG export fallback', () => {
  for(const source of ['Weather\n  Sun (p=0.5): 10\n  Rain (p=rest): 0','Single: 10']){
    const m=parse(source),slide=render(m,evaluate(m),ctx({intent:'presentation'}));
    assert.ok(slide.includes('NO ROOT DECISION TO COMPARE'));
    assert.ok(slide.includes('Use the SVG export for the full model'));
    assert.ok(!slide.includes('COMPLETE ROOT COMPARISON · 0 OF 0 OPTIONS'));
  }
});

test('one-option root is not misrepresented as a comparison', () => {
  const m=parse('Root\n  Only option: 10'),slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('NO ROOT DECISION TO COMPARE'));
  assert.ok(slide.includes('only one root option'));
  assert.ok(slide.includes('There is no alternative to compare'));
  assert.ok(!slide.includes('COMPLETE ROOT COMPARISON · 1 OF 1 OPTIONS'));
});

test('long sensitivity labels stay in separate bounded columns and disclose abbreviation', () => {
  const risky='Risky option with a very long distinguishing label '.repeat(7)+'RISKY-END';
  const safe='Safe option with a very long distinguishing label '.repeat(7)+'SAFE-END';
  const m=parse('Root\n  '+risky+'\n    Hit (p=0.05-0.9): 1M\n    Miss (p=0.5): 0\n  '+safe+': 470k');
  const slide=render(m,evaluate(m),ctx({intent:'presentation'}));
  assert.ok(slide.includes('SENSITIVITY LABELS SHORTENED'));
  const ribbons=[...slide.matchAll(/data-sensitivity-column="(left|right)"[^>]*>[\s\S]*?<text[^>]*x="([\d.]+)"[^>]*>([^<]+)<\/text>/g)];
  assert.equal(ribbons.length,2);
  assert.ok(ribbons.every(match=>match[3].includes('…')),'both long labels visibly abbreviate');
  assert.ok(ribbons.every(match=>!match[3].includes('RISKY-END')&&!match[3].includes('SAFE-END')),
    'unbounded suffixes never enter the fixed sensitivity columns');
});

test('probability labels round for reading while edit targets retain the exact source', () => {
  const m=parse('Root\n  Pilot\n    Works (p=0.631578947368421): 100\n    Fails (p=rest): 0\n  Stop: 0');
  const svg=render(m,evaluate(m),ctx({edit:true}));
  assert.match(svg,/>p=0\.632</);
  assert.match(svg,/data-raw="0\.631578947368421"/);
  assert.match(svg,/does not give the probability of/);
});

test('card text: every row has its own line, clear of the row above and of a dotted edit mark, and stays inside the card', () => {
  const m = parse(BID), r = evaluate(m), hot = new Set(m.root.children.flatMap(function walk(n){ return ['prob:' + n.srcLine, 'value:' + n.srcLine, ...n.children.flatMap(walk)]; }));
  const svg = render(m, r, ctx({edit: true, hot, intent: 'live-wide'}));
  const cards = svg.split('<g data-tree-node=').slice(1).map(card => card.split('data-menu')[0]);
  assert.ok(cards.length >= 5);
  for(const card of cards){
    const box = card.match(/<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)"/).slice(1).map(Number);
    const rows = [...card.matchAll(/<text[^>]*? x="[\d.]+" y="([\d.]+)" font-size="([\d.]+)"/g)].map(t => ({y: +t[1], size: +t[2]}));
    const marks = [...card.matchAll(/y1="([\d.]+)"[^>]*stroke-dasharray="1.5,2"/g)].map(t => +t[1]);
    rows.forEach((row, i) => {
      if(i) assert.ok(row.y - .75 * row.size >= rows[i - 1].y + 4, `row ${i} starts ${row.y - .75 * row.size - rows[i - 1].y}px under the baseline above`);
      for(const mark of marks) assert.ok(mark > row.y || mark < row.y - .75 * row.size, 'a dotted mark never crosses a row');
    });
    assert.ok(box[0] + box[1] - rows.at(-1).y >= 10, 'the last row keeps clear of the card edge');
  }
});

test('card text: a long figure keeps its label inside the card and still says which path is the alternative', () => {
  const m = parse('min: minutes\nChoose\n  Bus: 28.5\n  Cycle: 27'), r = evaluate(m);
  const measure = (t, f) => String(t).length * (+f.match(/(\d+)px/)[1]) * .56;
  const svg = render(m, r, ctx({measure}));
  const bus = svg.match(/>28.5 minutes<tspan[^>]*>([^<]*)</);
  assert.equal(bus?.[1], ' · alternative');
  assert.match(svg, />27 minutes<tspan[^>]*> expected</);
});

test('the title leads in ink when the verdict is off, and never touches the top of a narrow drawing', () => {
  const title = (source, extra) => { const m = parse(source); return render(m, evaluate(m), ctx(extra)).match(/<text x="[\d.]+" y="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*fill="([^"]+)">Bid decision</).slice(1); };
  const off = BID.replace('\n', '\nverdict: off\n');
  const ink = render(parse(BID), evaluate(parse(BID)), ctx()).match(/font-weight="650" fill="([^"]+)"/)[1];
  assert.equal(title(off)[2], ink);
  assert.notEqual(title(BID)[2], ink);
  for(const source of [BID, off]){
    const [y, size] = title(source, {intent: 'live-narrow', width: 360}).map(Number);
    assert.ok(y - size >= 8);
  }
});
