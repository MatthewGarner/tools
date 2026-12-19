import {readFileSync,writeFileSync} from 'node:fs';
import {change,check,markdown,readDocument,render} from '@tools-lab/atlas';

const {meta,figures}=await readDocument(readFileSync('strategy.md','utf8'));
const index=figures.findIndex(f=>f.id==='waitlist');
if(index<0)throw Error('Missing waitlist decision');

const revised=change(figures[index],'decision.refill.owner','Front desk');
const {diagnostics}=check(revised);
if(diagnostics.length)throw Error(diagnostics.map(d=>d.message).join('\n'));
const {svg}=render(revised,{width:820});

figures[index]=revised;
writeFileSync('review.md',markdown({...meta,figures}));
writeFileSync('decision.svg',svg);
