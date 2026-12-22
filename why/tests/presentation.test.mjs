import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {renderDeliveryLens as renderMap} from '../render-delivery-lens.js';
import {renderCausalField as renderOst} from '../render-causal-field.js';

const measure = text => String(text || '').length * 7;
const colors = {card:'#fff',border:'#ddd',ink:'#222',muted:'#667',accent:'#08c',accentInk:'#067',bg:'#f7f8f6',
  err:'#b33',status:{done:'#1D7A3E',doing:'#0C7FAE',risk:'#9A6A00',blocked:'#B3403A'},
  statusInk:{done:'#1C753C',doing:'#0B709A',risk:'#8E6200',blocked:'#B3403A'}};
const ctx = {measure, colors, today:'2026-08-04'};

const DOC = `title: Dense discovery review
outcome: First outcome
  Short need
    Short fix [testing]
  Deeper need
    Nested need
      Deepest fix [delivering]
        ? critical belief [testing]
outcome: Second outcome
  Need two
    Fix two [delivering]
outcome: Third outcome
  Need three
outcome: A fourth outcome with a deliberately long label that must remain inside measured map bounds
  Need four
    Fix four [testing]`;

test('dense native Causal Tree retains source identity and one canonical edit target per label', () => {
  const model = parse(DOC);
  const svg = renderOst(model, project(model), {...ctx, edit:true});
  for(const outcome of model.outcomes) assert.ok(svg.includes('data-causal-node="' + outcome.srcLine + '"'));
  const first = model.outcomes[3];
  const targets = svg.match(new RegExp('data-edit="label" data-line="' + first.srcLine + '"', 'g')) || [];
  assert.equal(targets.length, 1);
});

test('dense Delivery Lens grows vertically and retains every readiness source row', () => {
  const dense = parse(DOC);
  const short = parse('outcome: O\n  N\n    S [delivering]');
  const denseSvg = renderMap(dense, project(dense), ctx);
  const shortSvg = renderMap(short, project(short), ctx);
  const width = svg => +(svg.match(/width="([\d.]+)"/) || [0,0])[1];
  const height = svg => +(svg.match(/height="([\d.]+)"/) || [0,0])[1];
  assert.ok(height(denseSvg) > height(shortSvg));
  assert.equal(width(denseSvg), width(shortSvg), 'a ledger has one stable reading width');
  const included = [...project(dense).now, ...project(dense).next, ...project(dense).later, ...project(dense).noWhy];
  for(const item of included) assert.ok(denseSvg.includes('data-readiness-node="' + item.node.srcLine + '"'));
});

