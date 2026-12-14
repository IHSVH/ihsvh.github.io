// Read-along reader for The Dialogues of Joshua and Deutera.
// Engine adapted from the Neverending Story app; text in data/<slug>.js,
// optional audio + per-word start times in data/<slug>.timing.js:
//   window.TIMING = { audio: "audio/<slug>.mp3", starts: [seconds per word, in reading order] }

if(navigator.standalone){
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]'); if(!a || a.target === '_blank') return;
    const u = new URL(a.getAttribute('href'), location.href); if(u.origin !== location.origin) return;
    e.preventDefault(); location.href = u.href;
  }, true);
}
const $ = id => document.getElementById(id);
const TOC = window.TOC || [];
const SLUG = new URLSearchParams(location.search).get('d') || (TOC[0] && TOC[0].slug);
const audio = $('audio'), textEl = $('text'), seek = $('seek'), playBtn = $('playBtn');
const curTime = $('curTime'), durTime = $('durTime'), speedEl = $('speed'), player = $('player');
const resumeBtn = $('resumeBtn'), progressStrip = $('progressStrip'), progressFill = $('progressFill');
const tocOverlay = $('tocOverlay'), tocList = $('tocList'), mini = $('mini'), miniTime = $('miniTime');
try { localStorage.setItem('dlg-last', SLUG); } catch(e){}

function loadScript(src){ return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); }); }

// ---- contents ----
function buildToc(list, current){
  let book = null;
  TOC.forEach(c => {
    if(c.book && c.book !== book){
      book = c.book;
      const h = document.createElement('li'); h.className = 'bk';
      h.innerHTML = 'Book ' + c.book + ' · ' + c.bookName + (c.bookSub ? '<i>' + c.bookSub + '</i>' : '');
      list.appendChild(h);
    } else if(!c.book && book){ book = null; const h = document.createElement('li'); h.className = 'bk'; list.appendChild(h); }
    const li = document.createElement('li'), a = document.createElement('a');
    if(c.pending){ a.className = 'pending'; a.innerHTML = '<span class="r">' + (c.num || '') + '</span><span class="t">' + c.title + '</span>'; li.appendChild(a); list.appendChild(li); return; }
    a.href = 'read.html?d=' + c.slug;
    if(c.slug === current) a.classList.add('active');
    let done = false, prog = 0; try { done = localStorage.getItem('dlg-done-' + c.slug) === '1'; prog = parseFloat(localStorage.getItem('dlg-progress-' + c.slug)) || 0; } catch(e){}
    a.innerHTML = '<span class="r">' + (c.num || '') + '</span><span class="t">' + c.title + '</span>' + (done ? '<span class="done">Heard</span>' : (prog > 10 ? '<span class="done">' + Math.floor(prog/60) + ':' + String(Math.floor(prog%60)).padStart(2,'0') + '</span>' : ''));
    li.appendChild(a); list.appendChild(li);
  });
}
tocList.classList.add('toc');
buildToc(tocList, SLUG);
function openToc(){ tocOverlay.classList.add('open'); const a = tocList.querySelector('a.active'); if(a) a.scrollIntoView({block:'center'}); }
$('tocBtn').addEventListener('click', openToc);
$('barCenter').addEventListener('click', openToc);
$('closeToc').addEventListener('click', () => tocOverlay.classList.remove('open'));
tocOverlay.addEventListener('click', e => { if(e.target === tocOverlay) tocOverlay.classList.remove('open'); });

// ---- render: sections > turns > paragraphs > words ----
const flatWords = [], turns = [], heads = [];
function render(D){
  document.title = (D.num ? D.num + '. ' : '') + D.title + ' — The Dialogues';
  $('barTop').textContent = D.book ? 'Book ' + D.book.num + ' · ' + D.book.name : D.title;
  $('barSub').textContent = D.book ? (D.num + '. ' + D.title) : 'The Dialogues of Joshua and Deutera';
  // the book heading appears (and is spoken) only at the first dialogue of each book
  const firstOfBook = D.book && (TOC.find(c => c.book === D.book.num) || {}).slug === SLUG;
  $('hBook').innerHTML = firstOfBook ? D.book.name + (D.book.sub ? '<i class="bsub">' + D.book.sub + '</i>' : '') : '';
  $('hNum').textContent = D.num || '';
  $('hTitle').textContent = D.title;
  $('hSource').textContent = D.source ? 'Source: ' + D.source : '';
  D.sections.forEach(S => {
    const sec = document.createElement('section'); sec.className = 'sec';
    const h = document.createElement('h2');
    h.innerHTML = (S.n ? '<span class="n">§' + S.n + '</span>' : '') + '<span>' + S.title + '</span>';
    sec.appendChild(h); heads.push({ el: h, first: flatWords.length, start: null });
    S.lines.forEach(L => {
      const t = document.createElement('div'); t.className = 'line ' + (L.sp === 'D' ? 'd' : 'j');
      const who = document.createElement('span'); who.className = 'who'; who.textContent = L.sp === 'D' ? 'Deutera' : 'Joshua';
      t.appendChild(who);
      L.paras.forEach(P => {
        const p = document.createElement('p');
        P.forEach(w => {
          const sp = document.createElement('span'); sp.className = 'word'; sp.textContent = w;
          p.appendChild(sp); p.appendChild(document.createTextNode(' '));
          flatWords.push({ start: null, el: sp, seg: t });
        });
        t.appendChild(p);
      });
      turns.push(t); sec.appendChild(t);
    });
    textEl.appendChild(sec);
  });
  const i = TOC.findIndex(c => c.slug === SLUG), nx = TOC.slice(i + 1).find(c => !c.pending), next = $('next');
  if(nx){ next.href = 'read.html?d=' + nx.slug; next.innerHTML = 'Next' + (nx.num ? ' · ' + nx.num : '') + '<b>' + nx.title + '</b>'; }
  else { next.href = 'index.html'; next.innerHTML = 'The end<b>Return to the beginning</b>'; }
}

// ---- highlighting ----
let activeSeg = null, lastIdx = -1;
function setActiveSeg(s){ if(s === activeSeg) return; if(activeSeg) activeSeg.classList.remove('active'); activeSeg = s || null; if(activeSeg) activeSeg.classList.add('active'); }
function fmt(sec){ if(!isFinite(sec)) return '0:00'; const m = Math.floor(sec/60), s = Math.floor(sec%60); return m + ':' + String(s).padStart(2,'0'); }
function binarySearchWord(t){ let lo=0, hi=flatWords.length-1, ans=-1;
  while(lo<=hi){ const mid=(lo+hi)>>1; if(flatWords[mid].start<=t){ ans=mid; lo=mid+1; } else hi=mid-1; } return ans; }
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
let programmaticScroll = false, programmaticScrollTimer = null;
function scrollIntoReading(el, behavior){
  programmaticScroll = true;
  const r = el.getBoundingClientRect(), target = window.scrollY + r.top - window.innerHeight * 0.33;
  window.scrollTo({ top: target, behavior: reduceMotion ? 'auto' : (behavior || 'smooth') });
  clearTimeout(programmaticScrollTimer); programmaticScrollTimer = setTimeout(() => { programmaticScroll = false; }, 700);
}
let autoFollowSuspended = false, resumeHideTimer = null;
function headAt(t){ for(let k = heads.length - 1; k >= 0; k--){ const H = heads[k]; if(H.start === null || H.start > t) continue; const fw = flatWords[H.first]; return (fw && t < fw.start) ? k : -1; } return -1; }
let introSec = null;
function setIntro(hk, t){
  const sec = hk >= 0 ? heads[hk].el.parentElement : null;
  if(introSec && introSec !== sec){ introSec.classList.remove('intro'); }
  introSec = sec; if(!sec) return;
  const H = heads[hk], fw = flatWords[H.first], p = fw ? Math.min(1, Math.max(0, (t - H.start) / Math.max(0.5, fw.start - H.start))) : 1;
  sec.classList.add('intro'); sec.style.setProperty('--p', p.toFixed(3));
}
function updateHighlight(){
  const hk = headAt(now());
  setIntro(hk, now());
  if(hk >= 0){
    if(activeHead !== hk){ activeHead = hk; setActiveSeg(heads[hk].el); if(!autoFollowSuspended) scrollIntoReading(hk === 0 && heads[0].start === 0 ? $('hTitle') : heads[hk].el); }
    return;
  }
  activeHead = -1;
  if(activeSeg && activeSeg.tagName === 'H2' && lastIdx >= 0){ setActiveSeg(flatWords[lastIdx].seg); if(!autoFollowSuspended) scrollIntoReading(flatWords[lastIdx].seg); }
  const idx = binarySearchWord(now());
  if(idx < 0) return;
  if(idx < lastIdx - 2){ syncSpokenState(false); return; }
  if(idx <= lastIdx){ if(!flatWords[lastIdx].el.classList.contains('current')) syncSpokenState(false); return; }
  for(let i = Math.max(lastIdx, 0); i < idx; i++){ flatWords[i].el.classList.remove('current'); flatWords[i].el.classList.add('spoken'); }
  flatWords[idx].el.classList.remove('spoken'); flatWords[idx].el.classList.add('current');
  const turnChanged = flatWords[idx].seg !== activeSeg;
  setActiveSeg(flatWords[idx].seg);
  if(!autoFollowSuspended && (turnChanged || wordHl)) scrollIntoReading(wordHl ? flatWords[idx].el : flatWords[idx].seg);
  lastIdx = idx;
}
let rafId = 0;
function tick(){ rafId = 0; if(audio.paused) return; updateHighlight(); rafId = requestAnimationFrame(tick); }
function startTick(){ if(!rafId) rafId = requestAnimationFrame(tick); }
audio.addEventListener('play', startTick); audio.addEventListener('playing', startTick);
let activeHead = -1;
function syncSpokenState(scrollBehavior){
  const idx = binarySearchWord(now());
  flatWords.forEach((w,i) => { w.el.classList.remove('current','spoken'); if(i<idx) w.el.classList.add('spoken'); if(i===idx) w.el.classList.add('current'); });
  setActiveSeg(idx>=0 ? flatWords[idx].seg : null);
  lastIdx = idx; autoFollowSuspended = false; hideResumeBtn();
  activeHead = -1; const hk = headAt(now()); setIntro(hk, now());
  if(hk >= 0){ activeHead = hk; setActiveSeg(heads[hk].el); }
  const tgt = hk >= 0 ? (hk === 0 && heads[0].start === 0 ? $('hTitle') : heads[hk].el) : (idx >= 0 ? flatWords[idx].seg : null);
  if(scrollBehavior && tgt) scrollIntoReading(tgt, scrollBehavior === true ? 'smooth' : scrollBehavior);
}
function showResumeBtn(){ resumeBtn.classList.add('show'); clearTimeout(resumeHideTimer); resumeHideTimer = setTimeout(() => resumeBtn.classList.remove('show'), 4000); }
function hideResumeBtn(){ resumeBtn.classList.remove('show'); clearTimeout(resumeHideTimer); }
window.addEventListener('scroll', () => { if(programmaticScroll || lastIdx < 0 || audio.paused) return; autoFollowSuspended = true; showResumeBtn(); }, {passive:true});
resumeBtn.addEventListener('click', () => { autoFollowSuspended = false; hideResumeBtn(); if(lastIdx >= 0) scrollIntoReading(flatWords[lastIdx].seg); });

// ---- player visibility ----
let collapseTimer = null;
function setCollapsed(on){ player.classList.toggle('collapsed', on); progressStrip.classList.toggle('show', on); resumeBtn.classList.toggle('low', on); mini.classList.toggle('show', on); if(on) $('sizePop').classList.remove('open'); }
mini.addEventListener('click', () => expandPlayer());
function scheduleCollapse(){ clearTimeout(collapseTimer); collapseTimer = setTimeout(() => { if(!audio.paused) setCollapsed(true); }, 3500); }
function expandPlayer(){ setCollapsed(false); scheduleCollapse(); }
player.addEventListener('touchstart', () => scheduleCollapse(), {passive:true});
player.addEventListener('mousemove', () => scheduleCollapse());
document.addEventListener('click', e => {
  if(e.target.closest('#player, #tocOverlay, #resumeBtn, #mini, header, .bar, a, button, select')) return;
  if(hasAudio && e.target.classList.contains('word')) return;
  if(player.classList.contains('collapsed')) expandPlayer(); else { clearTimeout(collapseTimer); setCollapsed(true); }
});

// ---- line-by-line movement (keyboard + buttons) ----
function turnStart(t){ const w = flatWords.find(x => x.seg === t); return w ? w.start : null; }
function stepTurn(dir){
  if(!hasAudio) return;
  const cur = activeSeg ? turns.indexOf(activeSeg) : -1;
  let i = cur + dir;
  if(dir < 0 && cur >= 0 && now() - turnStart(turns[cur]) > 1.5) i = cur;
  i = Math.max(0, Math.min(turns.length - 1, i));
  const s = turnStart(turns[i]); if(s == null) return;
  seekTo(s); syncSpokenState(true); userNavigated();
}
$('prevLine').addEventListener('click', () => stepTurn(-1));
$('nextLine').addEventListener('click', () => stepTurn(1));
document.addEventListener('keydown', e => {
  if(e.target.closest('select, input')) return;
  if(e.code === 'Space' && !e.target.closest('button')){ e.preventDefault(); if(!hasAudio) return; if(audio.paused) startPlay(); else audio.pause(); }
  else if(e.code === 'ArrowRight'){ e.preventDefault(); stepTurn(1); }
  else if(e.code === 'ArrowLeft'){ e.preventDefault(); stepTurn(-1); }
});

// ---- transport, progress, resume ----
let seekDragging = false, hasAudio = false;
audio.addEventListener('timeupdate', () => {
  updateHighlight();
  if(!seekDragging){ seek.value = Math.floor(now()*10); curTime.textContent = fmt(now()); }
  miniTime.textContent = fmt(now());
  if(dur()) progressFill.style.width = (now() / dur() * 100) + '%';
});
const PROGRESS_KEY = 'dlg-progress-' + SLUG, DONE_KEY = 'dlg-done-' + SLUG;
let resumeTarget = null, progressArmed = false, resumeTries = 0;
// Seeking: iOS will not reliably seek a decrypted (blob / worker-served) source, so a seek never asks the player to seek.
// The decrypted mp3 is indexed by frame; a seek starts a new source at the frame that holds the target time,
// and the reader's clock is that frame's time plus the player's own position.
const FD = 1152/44100, DELAY = 1105/44100;
let MP3 = null, FR = [], K0 = 0, fullURL = null, sliceURL = null, base = 0, totalDur = 0, pendingSeek = null;
function now(){ return base + (audio.currentTime || 0); }
function dur(){ return totalDur || audio.duration || 0; }
function indexMp3(u8){
  let p = 0;
  if(u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) p = 10 + ((u8[6]&127)<<21 | (u8[7]&127)<<14 | (u8[8]&127)<<7 | (u8[9]&127));
  const BR = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320], SR = [44100,48000,32000];
  const out = [];
  while(p + 4 <= u8.length){
    if(u8[p] !== 0xFF || (u8[p+1] & 0xE0) !== 0xE0){ p++; continue; }
    const br = BR[u8[p+2] >> 4], sr = SR[(u8[p+2] >> 2) & 3], pad = (u8[p+2] >> 1) & 1;
    if(!br || !sr){ p++; continue; }
    out.push(p); p += Math.floor(144000 * br / sr) + pad;
  }
  // a leading Info/Xing frame carries no audio
  const f0 = out[0], tag = String.fromCharCode(...u8.slice(f0 + 36, f0 + 40)), tag2 = String.fromCharCode(...u8.slice(f0 + 21, f0 + 25));
  K0 = (tag === 'Info' || tag === 'Xing' || tag2 === 'Info' || tag2 === 'Xing') ? 1 : 0;
  return out;
}
function setSource(url, b){
  const wasPlaying = !audio.paused;
  base = b; audio.src = url; audio.load();
  audio.defaultPlaybackRate = audio.playbackRate = parseFloat(speedEl.value);
  if(wasPlaying){ const p = audio.play(); if(p && p.catch) p.catch(() => setBuf(false)); }
}
function seekTo(t){
  t = Math.max(0, Math.min(t, dur() ? dur() - 0.3 : t));
  seek.value = Math.floor(t*10); curTime.textContent = fmt(t);
  if(!MP3){ pendingSeek = t; return; }
  if(t < 0.3){ if(sliceURL){ URL.revokeObjectURL(sliceURL); sliceURL = null; } setSource(fullURL, 0); return; }
  const k = Math.min(FR.length - 1, K0 + Math.floor((t + DELAY) / FD));
  const prev = sliceURL; sliceURL = URL.createObjectURL(new Blob([MP3.subarray(FR[k])], {type:'audio/mpeg'}));
  setSource(sliceURL, (k - K0) * FD - DELAY);
  if(prev) setTimeout(() => URL.revokeObjectURL(prev), 3000);
}
// buffering indicator on the play button and the collapsed pill
function setBuf(on){ playBtn.classList.toggle('buffering', on); const m = $('mini'); if(m) m.classList.toggle('buffering', on); }
function startPlay(){ if(audio.readyState < 3) setBuf(true); const p = audio.play(); if(p && p.catch) p.catch(() => setBuf(false)); }
audio.addEventListener('waiting', () => setBuf(true));
audio.addEventListener('seeking', () => { if(!audio.paused) setBuf(true); });
['playing','seeked','canplaythrough','pause','ended','error'].forEach(ev => audio.addEventListener(ev, () => { if(ev === 'pause' || ev === 'error' || !audio.seeking) setBuf(false); }));
try { const saved = parseFloat(localStorage.getItem(PROGRESS_KEY)); if(!isNaN(saved) && saved > 3) resumeTarget = saved; } catch(e){}
if(resumeTarget === null) progressArmed = true; else curTime.textContent = fmt(resumeTarget);
function saveProgress(force){
  if(!hasAudio || (!progressArmed && !force)) return;
  const t = now(); if(!isFinite(t)) return;
  try { const prev = parseFloat(localStorage.getItem(PROGRESS_KEY)); if(!force && t < 5 && prev >= 10) return; localStorage.setItem(PROGRESS_KEY, String(t)); } catch(e){}
}
function settleResume(){ resumeTarget = null; progressArmed = true; }
function applyResume(){
  if(resumeTarget === null || !MP3) return;
  if(resumeTarget < dur() - 2) seekTo(resumeTarget);
  syncSpokenState('auto'); settleResume();
}
function userNavigated(){ settleResume(); saveProgress(true); }
audio.addEventListener('loadedmetadata', () => { seek.max = Math.floor(dur()*10); durTime.textContent = fmt(dur()); audio.playbackRate = parseFloat(speedEl.value); });
audio.addEventListener('loadeddata', () => { syncSpokenState(false); saveProgress(); });
let lastSaveAt = 0;
audio.addEventListener('timeupdate', () => { const now = Date.now(); if(now - lastSaveAt > 3000){ lastSaveAt = now; saveProgress(); } });
audio.addEventListener('ended', () => { try { localStorage.setItem(DONE_KEY, '1'); } catch(e){} saveProgress(true); });
audio.addEventListener('pause', () => saveProgress());
document.addEventListener('visibilitychange', () => { if(document.hidden) saveProgress(); });
window.addEventListener('pagehide', () => saveProgress());
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
audio.addEventListener('play', () => { playBtn.classList.add('playing'); playBtn.innerHTML = PAUSE; playBtn.setAttribute('aria-label','Pause'); scheduleCollapse(); });
audio.addEventListener('pause', () => { playBtn.classList.remove('playing'); playBtn.innerHTML = PLAY; playBtn.setAttribute('aria-label','Play'); clearTimeout(collapseTimer); setCollapsed(false); });
playBtn.addEventListener('click', () => { if(!hasAudio) return; if(audio.paused) startPlay(); else audio.pause(); });
seek.addEventListener('mousedown', () => seekDragging = true);
seek.addEventListener('touchstart', () => seekDragging = true, {passive:true});
seek.addEventListener('input', () => { curTime.textContent = fmt(seek.value/10); });
seek.addEventListener('change', () => { seekTo(seek.value/10); seekDragging = false; syncSpokenState(true); userNavigated(); });
try { const r = parseFloat(localStorage.getItem('dlg-speed')); if(r) speedEl.value = String(r); } catch(e){}
speedEl.addEventListener('change', () => { audio.playbackRate = parseFloat(speedEl.value); try { localStorage.setItem('dlg-speed', speedEl.value); } catch(e){} });

// word mark off by default: the turn wash carries the reading; the word mark is opt-in
const hlBtn = $('hlBtn');
let wordHl = false;
try { wordHl = localStorage.getItem('dlg-wordhl') === '1'; } catch(e){}
function applyWordHl(on){ document.body.classList.toggle('wordhl', on); hlBtn.setAttribute('aria-checked', on ? 'true' : 'false'); try { localStorage.setItem('dlg-wordhl', on ? '1' : '0'); } catch(e){} }
applyWordHl(wordHl);
hlBtn.addEventListener('click', e => { e.stopPropagation(); wordHl = !wordHl; applyWordHl(wordHl); scheduleCollapse(); });

const darkBtn = $('darkBtn');
const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function isDark(){ const t = document.documentElement.getAttribute('data-theme'); return t ? t === 'dark' : !!(darkMq && darkMq.matches); }
function syncTheme(){
  darkBtn.setAttribute('aria-checked', isDark() ? 'true' : 'false');
  const m = document.querySelector('meta[name=theme-color]'); if(m) m.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bar').trim());
}
syncTheme();
if(darkMq && darkMq.addEventListener) darkMq.addEventListener('change', syncTheme);
darkBtn.addEventListener('click', e => { e.stopPropagation(); const t = isDark() ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('dlg-theme', t); } catch(err){} syncTheme(); scheduleCollapse(); });

const SIZES = [1.1, 1.2, 1.32, 1.46, 1.62], SIZE_DEFAULT = 2;
let sizeIdx = SIZE_DEFAULT;
try { const v = parseInt(localStorage.getItem('dlg-size'), 10); if(v >= 0 && v < SIZES.length) sizeIdx = v; } catch(e){}
const sizeDots = $('sizeDots');
SIZES.forEach(() => sizeDots.appendChild(document.createElement('i')));
function applySize(keepPlace){
  textEl.style.setProperty('--fs', SIZES[sizeIdx] + 'rem');
  [...sizeDots.children].forEach((d, i) => d.classList.toggle('on', i === sizeIdx));
  $('sizeDown').disabled = sizeIdx === 0; $('sizeUp').disabled = sizeIdx === SIZES.length - 1;
  try { localStorage.setItem('dlg-size', String(sizeIdx)); } catch(e){}
  if(keepPlace && activeSeg) scrollIntoReading(activeSeg, 'auto');
}
applySize(false);
$('sizeBtn').addEventListener('click', e => { e.stopPropagation(); $('sizePop').classList.toggle('open'); scheduleCollapse(); });
$('sizeDown').addEventListener('click', e => { e.stopPropagation(); if(sizeIdx > 0){ sizeIdx--; applySize(true); } scheduleCollapse(); });
$('sizeUp').addEventListener('click', e => { e.stopPropagation(); if(sizeIdx < SIZES.length - 1){ sizeIdx++; applySize(true); } scheduleCollapse(); });
document.addEventListener('click', e => { if(!e.target.closest('.sizeSlot')) $('sizePop').classList.remove('open'); });

textEl.addEventListener('click', e => {
  if(!hasAudio || !e.target.classList.contains('word')) return;
  const w = flatWords.find(x => x.el === e.target); if(!w || w.start == null) return;
  seekTo(w.start); syncSpokenState(false); userNavigated();
  if(audio.paused) startPlay();
});



// ---- boot (encrypted: data/<slug>.bin holds {dialogue, timing}; audio/<slug>.bin the mp3) ----
(async () => {
  const key = await getKey();
  let pack;
  try { pack = JSON.parse(await decryptText(key, 'data/' + SLUG + '.bin')); }
  catch(e){ textEl.innerHTML = '<p style="text-align:center;color:var(--ink-dim)">This dialogue could not be opened.</p>'; return; }
  render(pack.dialogue);
  const T = pack.timing;
  if(!(T && Array.isArray(T.starts) && T.starts.length === flatWords.length)){ player.classList.add('silent'); return; }
  T.starts.forEach((s, i) => flatWords[i].start = s);
  if(Array.isArray(T.heads) && T.heads.length === heads.length) T.heads.forEach((s, k) => heads[k].start = s);
  hasAudio = true; document.body.classList.add('has-audio');
  if(resumeTarget !== null) syncSpokenState('auto');
  const note = $('noAudio');
  async function loadAudio(){
    player.classList.add('silent'); note.textContent = 'Loading audio…'; note.onclick = null; setBuf(true);
    try {
      const res = await fetch('audio/' + SLUG + '.bin'); if(!res.ok) throw new Error(res.status);
      const total = +res.headers.get('content-length') || 0; let buf;
      if(res.body && total){ const rd = res.body.getReader(), parts = []; let got = 0;
        for(;;){ const {done, value} = await rd.read(); if(done) break; parts.push(value); got += value.length; note.textContent = 'Loading audio… ' + Math.floor(got/total*100) + '%'; }
        const out = new Uint8Array(got); let o = 0; for(const v of parts){ out.set(v, o); o += v.length; } buf = out.buffer;
      } else buf = await res.arrayBuffer();
      const plain = await decryptBuf(key, buf);
      audio.preload = 'auto';
      MP3 = new Uint8Array(plain); FR = indexMp3(MP3); totalDur = (FR.length - K0) * FD - DELAY;
      fullURL = URL.createObjectURL(new Blob([MP3], {type:'audio/mpeg'})); base = 0; audio.src = fullURL;
      seek.max = Math.floor(totalDur*10); durTime.textContent = fmt(totalDur);
      player.classList.remove('silent'); setBuf(false);
      if(resumeTarget !== null) applyResume(); else if(pendingSeek !== null) seekTo(pendingSeek);
    } catch(err){ setBuf(false); note.textContent = 'Audio didn’t load — tap to retry'; note.style.cursor = 'pointer'; note.onclick = e => { e.stopPropagation(); loadAudio(); }; }
  }
  loadAudio();
})();

// keep the screen awake while reading aloud
let wakeLock = null;
async function holdWake(){ try { if('wakeLock' in navigator && !audio.paused && document.visibilityState === 'visible' && !wakeLock){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch(e){} }
function dropWake(){ try { if(wakeLock){ wakeLock.release(); wakeLock = null; } } catch(e){} }
audio.addEventListener('play', holdWake); audio.addEventListener('playing', holdWake);
audio.addEventListener('pause', dropWake); audio.addEventListener('ended', dropWake);
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') holdWake(); });
