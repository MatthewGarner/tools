/* The off switch on /privacy/. assets/visits.js reads the same key. */
const KEY = 'mg:visits', asked = navigator.globalPrivacyControl === true;
const box = document.querySelector('[data-visits]'), button = box.querySelector('button'), status = box.querySelector('[role=status]');
const off = () => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } };
function show(){
  status.textContent = asked ? 'Your browser asks sites not to track you, so your visits here are not counted.'
    : off() ? 'Your visits here are not counted.' : 'Your visits here are counted.';
  button.textContent = off() ? 'Count my visits' : 'Don’t count my visits';
  button.hidden = asked;
}
button.addEventListener('click', () => {
  try { if(off()) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); }
  catch { status.textContent = 'This browser is blocking storage, so the choice could not be saved.'; return; }
  show();
});
show();
