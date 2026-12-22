// Lives inside the figure shadow root. The figure's three type roles and
// palette travel with Markdown. No host preferences enter the calculation.
export const comparisonStyle=`
article.study{border:0;border-top:1px solid var(--rule);padding:16px 0 0;height:auto}
.study.custom{padding:clamp(10px,2.4cqw,24px)}
.study button{font-size:15px;text-align:left;text-decoration:none;color:var(--accent)}
.study button:hover{text-decoration:underline}
.study button:disabled{opacity:.6;cursor:default}
.study>small,.study>.context,.study>.band,.study>.scale{display:none}
.study .summary{padding:0;scroll-margin-top:24px}
.study .actions-line[hidden]{display:none}
.study .split{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(280px,1fr);gap:clamp(18px,4cqw,54px)}
.study .rail{border-left:1px solid var(--rule);padding-left:clamp(18px,3.2cqw,44px)}
.study .rail,.study .split>*{min-width:0}
.study .spread,.study .actions-line{display:flex;gap:0 18px;align-items:center;flex-wrap:wrap}
.study .focus form>.actions-line{gap:10px 20px;margin-block:12px}
.study .focus form>.actions-line[hidden]{display:none}
.study .spread{justify-content:space-between}
.study .line-title,.study .outcome-label,.study .choice,.study .insight,.study .route strong,.study .rail h3,.study .focus h3{
 font:400 clamp(25px,3.6cqw,38px)/1.08 var(--calculation-display);letter-spacing:-.014em
}
.study .rail h3,.study .focus h3,.study .insight{font-size:clamp(23px,3cqw,30px);margin:0}
.study .quiet,.study .change,.study .route span{font:400 14px/1.46 var(--calculation-body);color:color-mix(in srgb,var(--ink) 80%,var(--paper))}
.study .badge{font-weight:650;color:var(--accent)}
.study .badge:before{content:'●';margin-right:6px;font-size:12px}
.study .option-list{position:relative;margin-top:8px;padding-left:clamp(28px,7cqw,84px)}
.study .branches{position:absolute;inset:0 auto 0 0;height:100%;width:clamp(23px,5.8cqw,70px);overflow:visible;pointer-events:none}
.study .option-line{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 12px;padding:13px 0;border-bottom:1px solid var(--rule)}
.study .option-line .quiet{grid-column:1/-1}
.study .option-line .outcome-label{min-height:44px;color:inherit;line-height:1.14}
.study .option-line.best{color:var(--accent)}
.study .option-line.best .outcome-label{font-weight:600}
.study .stat,.study .rail input,.study .focus form>div>label>input{font:500 clamp(20px,2.6cqw,31px)/1.18 var(--calculation-number);font-variant-numeric:tabular-nums}
.study .amount,.study .amount.change{font:500 clamp(20px,2.6cqw,31px)/1.18 var(--calculation-number);color:inherit;font-variant-numeric:tabular-nums;text-align:right;max-width:18ch}
.study .best .amount.change,.study .best .amount{font-weight:700}
.study .insight{margin:15px 0 6px}
.study .option-line button:disabled{opacity:1}
.study .option-line button:enabled:after{content:' ›';font:400 16px var(--calculation-body);vertical-align:middle}
.study .structure[hidden]{display:none!important}
.study .route[hidden]{display:none}
.study .rail .spread:not(:has(h3)){display:grid;grid-template-columns:minmax(0,1fr) clamp(68px,10cqw,124px);gap:6px}
.study .rail .spread input[type=number]{width:100%}
.study .quiet:empty{display:none}
.study .variable label{overflow-wrap:anywhere}
.study .variable input[type=range]{margin-block:0 -4px}
.study .utility>.structure:empty{display:none}
.study .route{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(225px,100%),1fr));border-block:1px solid var(--rule);margin-top:18px}
.study .route button{padding:12px 16px;border-inline-start:1px solid var(--rule);display:flex;flex-direction:column;justify-content:center;gap:4px;align-items:flex-start}
.study .route button:first-child{border:0;padding-inline-start:0}
.study .route strong{font-size:clamp(22px,2.6cqw,27px)}
.study .route button[aria-expanded=true]{background:var(--tint)}
.study .route strong:after{content:' →'}
.study .rail label{display:block;font-weight:550;font-size:16px}
.study .rail .variable{margin-top:8px;padding-block:4px}
.study .variable+.variable{border-top:1px solid var(--rule)}
.study .rail input,.study .focus form>div>label>input{box-sizing:border-box;color:var(--accent);background:transparent;border:0;min-height:44px;accent-color:var(--accent);min-width:0}
/* Safari draws its arrows over the last digit. */
.study input[type=number]{appearance:textfield;-moz-appearance:textfield}
.study input[type=number]::-webkit-inner-spin-button{display:none}
.study .rail input[type=number],.study .focus form>div>label>input[type=number]{width:6.5em;max-width:100%;border-bottom:1px dotted currentColor;font-size:20px;text-align:right}
.study .rail input[type=range]{display:block;width:100%;margin:0}
.study select{font:400 16px var(--calculation-body);max-width:100%;color:inherit;background:var(--paper);min-height:44px;border:1px solid var(--rule);border-radius:0;padding:4px}
.study .rail select{width:100%}
.study .action{background:var(--accent);color:var(--paper);padding-inline:16px;border-radius:3px}
.study .focus:not([hidden]){border-bottom:1px solid var(--rule);padding:16px 0 20px;scroll-margin-top:70px}
.study .focus p{margin:6px 0;max-width:72ch}
.study .focus section+section{border-top:1px solid var(--rule);padding-top:14px;margin-top:14px}
.study .proof{font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:70ch}
.study .alert:empty{display:none}
.study .alert{color:var(--accent);font-weight:600;padding-block:12px}
.study .delta{margin-top:12px;border-top:1px solid var(--rule);padding-top:12px}
.study .delta .stat,.study .focus .stat{font-size:17px}
.study .utility{gap:2px 20px;padding:6px 0}
.study .utility .structure{margin-right:auto}
.study .workbench{border-top:1px solid var(--rule);margin:10px 0}
.study .workbench summary{font-size:16px}
.study .workbench>.ref{display:inline-block;margin:6px 10px 8px 0;vertical-align:top;max-width:100%;box-sizing:border-box}
.study .workbench>.ref button{margin-inline-end:14px}
.study .status-line{border-top:1px solid var(--rule);padding-top:10px}
.study .quantity,.study .route strong>.quantity{font:inherit;font-family:var(--calculation-number);font-variant-numeric:tabular-nums;color:inherit}
.study .insight .quantity,.study .route strong>.quantity{font-size:.84em;font-weight:550}
.study .choice{margin:0}
@container(max-width:750px){
 .study .split{grid-template-columns:minmax(0,1fr);gap:16px}
 .study .rail{padding:14px 0 0;border:0;border-top:1px solid var(--rule)}
 .study .route{grid-template-columns:minmax(0,1fr)}
 .study .route button{border:0;border-top:1px solid var(--rule);padding-inline:0}
 .study .option-line{padding-block:8px;column-gap:8px}
 .study .amount{max-width:12ch}
 .study .route button[aria-expanded=true]{padding-left:10px}
}
@container(max-width:360px){
 .study .amount,.study .amount.change{font-size:18px;max-width:10ch}
 .study .outcome-label{font-size:23px}
 .study .option-line.long{grid-template-columns:minmax(0,1fr)}
 .study .long .amount{text-align:left;max-width:none}
}
@media(prefers-reduced-motion:no-preference){
 .study .option-line{transition:color .16s ease}
 .study .branches path{transition:stroke .16s ease,stroke-width .16s ease}
}
`;
