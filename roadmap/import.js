/* Stage 0 (red): the converter as it stands on main, behind the new contract. Replaced by the real one. */
import {parse} from './parse.js';
import {markdownToRoadmapDsl} from './markdown.js';

export function importRoadmap(text){
  const dsl = markdownToRoadmapDsl(String(text ?? ''));
  return {dsl, count: parse(dsl).items.length, report: []};
}

export function formatImportReport(result){
  return {summary: '', lines: result.report.map(e => e.text)};
}
