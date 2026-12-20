import {symbol,icon} from './art.js';
const $=selector=>document.querySelector(selector);
$('.wordmark').insertAdjacentHTML('afterbegin',symbol);
$('.mg-appearance').innerHTML=icon('theme',21);
$('#copy').onclick=async()=>{
 const block=$('pre code');
 try{
  await navigator.clipboard.writeText(block.textContent);
  $('#status').textContent='Markdown copied.';
 }catch{
  const range=document.createRange();range.selectNodeContents(block);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  $('#status').textContent='Copy the selected block.';
 }
};
