/* Production origins share one Tools Lab destination; previews stay local. */
const host=location.hostname;
const away=host==='energy.matthewgarner.me'||host==='thinking-lab-experiments.matthewg12.chatgpt.site';
const preview=!away&&host!=='tools.matthewgarner.me';
const energyPreview=preview&&document.documentElement.dataset.mgSection==='energy';
function route(selector,href){
  for(const link of document.querySelectorAll(selector))link.href=href;
}
route('[data-suite-link="explore"]',away?'https://tools.matthewgarner.me/':energyPreview?'/explore/':'/');
if(preview){
  route('.collections a[href="https://energy.matthewgarner.me/"]','/energy/');
  route('[data-suite-link="catalogue"]','/explore/');
}
