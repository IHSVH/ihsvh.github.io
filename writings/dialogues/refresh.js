// Fresh on open: reload when a newer version is published; pull down at the top to reload.
(function(){
  const STAMP = document.documentElement.dataset.v || '';
  const playing = () => { const a = document.querySelector('audio'); return a && !a.paused; };
  async function check(){
    if(playing()) return;
    try {
      const r = await fetch('version.json?t=' + Date.now(), {cache:'no-store'});
      const v = (await r.json()).v;
      if(v && STAMP && v !== STAMP) go(v);
    } catch(e){}
  }
  function go(v){ const u = new URL(location.href); u.searchParams.set('r', v || Date.now()); location.replace(u.toString()); }
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') check(); });
  window.addEventListener('pageshow', e => { if(e.persisted) check(); });
  check();
  // pull to refresh (home-screen app only: Safari has its own)
  if(!(navigator.standalone || matchMedia('(display-mode: standalone)').matches)) return;
  const ind = document.createElement('div'); ind.id = 'ptr'; ind.textContent = '↓'; document.body.appendChild(ind);
  let y0 = null, dy = 0;
  addEventListener('touchstart', e => { if(scrollY <= 0 && e.touches.length === 1 && !e.target.closest('input,#player,#tocOverlay')) { y0 = e.touches[0].clientY; dy = 0; } }, {passive:true});
  addEventListener('touchmove', e => { if(y0 === null) return; dy = e.touches[0].clientY - y0; if(dy < 0 || scrollY > 0){ y0 = null; ind.style.opacity = 0; return; }
    const p = Math.min(dy / 90, 1); ind.style.opacity = p; ind.style.transform = 'translate(-50%,' + Math.min(dy * .5, 50) + 'px) rotate(' + (p >= 1 ? 180 : 0) + 'deg)'; }, {passive:true});
  addEventListener('touchend', () => { if(y0 !== null && dy >= 90){ ind.textContent = '↻'; go(); } else { ind.style.opacity = 0; ind.style.transform = 'translate(-50%,0)'; } y0 = null; });
})();
