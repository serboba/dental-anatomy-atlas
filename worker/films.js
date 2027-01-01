// Runs for /films/* and /voice/* only (wrangler.jsonc → assets.run_worker_first); every other address is served as a plain file.
// Why: Workers static assets ignore Range requests, and Safari (every iPhone) needs them to play video and sound.
// https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests
export default {
  async fetch(request, env) {
    const range = request.headers.get('Range');
    // If-Range would need its validator compared; the whole file is always a correct answer
    if (!range || request.method !== 'GET' || request.headers.has('If-Range')) return whole(await env.ASSETS.fetch(request));

    const file = await env.ASSETS.fetch(new Request(request.url));
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (file.status !== 200 || !m || (!m[1] && !m[2])) return whole(file); // missing file, several ranges, or nonsense

    const bytes = await file.arrayBuffer();
    const size = bytes.byteLength;
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])); // "-500" = the last 500 bytes
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    const headers = new Headers(file.headers);
    headers.set('Accept-Ranges', 'bytes');
    headers.delete('Content-Length');
    if (m[1] && m[2] && Number(m[2]) < start) return whole(new Response(bytes, { headers })); // invalid: ignore it
    if (start >= size) {
      headers.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  },
};

function whole(res) {
  if (res.status !== 200) return res;
  const out = new Response(res.body, res);
  out.headers.set('Accept-Ranges', 'bytes');
  return out;
}
