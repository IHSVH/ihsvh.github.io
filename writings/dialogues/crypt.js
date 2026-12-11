// Private copy: text and audio are AES-GCM ciphertext. The key is derived from the
// passphrase once per device (PBKDF2) and kept in this device's storage.
const DLG_KEY_STORE = 'dlg-key';
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function importKey(raw){ return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']); }
async function decryptBuf(key, buf){ const u = new Uint8Array(buf); return crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(0,12)}, key, u.slice(12)); }
async function keyFromPass(pass){
  const meta = await (await fetch('key.json', {cache:'no-cache'})).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.trim().toLowerCase().replace(/\s+/g,' ')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt:b64(meta.salt), iterations:meta.iter}, base, 256);
  const key = await importKey(bits);
  await decryptBuf(key, b64(meta.check));   // throws if the passphrase is wrong
  return {key, raw: btoa(String.fromCharCode(...new Uint8Array(bits)))};
}
async function decryptText(key, url){ const buf = await (await fetch(url)).arrayBuffer(); return new TextDecoder().decode(await decryptBuf(key, buf)); }
// Resolves with the key, asking for the passphrase only if this device has none.
function getKey(){
  return new Promise(async resolve => {
    let stored = null; try { stored = localStorage.getItem(DLG_KEY_STORE); } catch(e){}
    if(stored){ try { const k = await importKey(b64(stored));
        const meta = await (await fetch('key.json', {cache:'no-cache'})).json();
        await decryptBuf(k, b64(meta.check));   // a key from an older passphrase fails here
        return resolve(k);
      } catch(e){ try { localStorage.removeItem(DLG_KEY_STORE); } catch(_){} } }
    const gate = document.getElementById('gate'); gate.classList.add('open');
    setTimeout(() => { const pw = document.getElementById('pw'); if(pw) pw.focus(); }, 50);
    document.getElementById('gateForm').addEventListener('submit', async e => {
      e.preventDefault(); const msg = document.getElementById('gateMsg'); msg.textContent = 'Opening…';
      try { const k = await keyFromPass(document.getElementById('pw').value);
        try { localStorage.setItem(DLG_KEY_STORE, k.raw); } catch(_){}
        gate.classList.remove('open'); resolve(k.key);
      } catch(err){ msg.textContent = 'That passphrase doesn’t open these dialogues.'; }
    });
  });
}
const GATE_HTML = '<div id="gate"><form id="gateForm" autocomplete="on"><div class="gt">The Dialogues</div><label for="pw">Passphrase</label><input id="pw" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false"><button type="submit">Open</button><div id="gateMsg"></div></form></div>';
document.body.insertAdjacentHTML('beforeend', GATE_HTML);
