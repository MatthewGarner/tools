import {readFileSync,writeFileSync} from 'node:fs';
import {editMarkdown} from '@tools-lab/volvelle/agent';
import {load} from '@tools-lab/volvelle/v1';

const original=readFileSync('strategy.md','utf8');
const {markdown,figure,report}=editMarkdown(original,'waitlist',[
 ['decision.refill.owner','Front desk'],
 ['decision.refill.enough','At least 8 out of 10']
]);
if(report.diagnostics.length)throw Error(report.warnings.join('\n'));
const paths=await load('paths');
const {svg}=paths.render(figure,{width:820});
writeFileSync('review.md',markdown);
writeFileSync('decision.svg',svg);
