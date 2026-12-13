// Serves decrypted audio from the device cache with byte-range support, so iOS can seek.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if(!url.pathname.includes('/__audio/')) return;
  e.respondWith((async () => {
    const c = await caches.open('dlg-audio');
    const hit = await c.match(url.pathname);
    if(!hit) return new Response('', {status: 404});
    const buf = await hit.arrayBuffer(), size = buf.byteLength;
    const range = e.request.headers.get('range');
    const base = {'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store'};
    if(range){
      const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
      let start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : size - 1;
      if(!m[1] && m[2]){ start = Math.max(0, size - +m[2]); end = size - 1; }
      end = Math.min(end, size - 1);
      if(start >= size || start > end) return new Response('', {status: 416, headers: {'Content-Range': 'bytes */' + size}});
      return new Response(buf.slice(start, end + 1), {status: 206, headers: {...base, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1)}});
    }
    return new Response(buf, {status: 200, headers: {...base, 'Content-Length': String(size)}});
  })());
});
