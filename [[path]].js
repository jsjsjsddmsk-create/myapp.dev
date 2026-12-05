import { buildSnapshot, analyze } from '../../src/engine.js';
import JSZip from 'jszip';

const rate = new Map();
const MAX_BODY = 4 * 1024 * 1024;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
function limited(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const now = Date.now();
  const entry = rate.get(ip) || { start: now, count: 0 };
  if (now - entry.start > 60000) { entry.start = now; entry.count = 0; }
  entry.count++;
  rate.set(ip, entry);
  return entry.count > 25;
}
async function bodyJson(request) {
  const declared = Number(request.headers.get('content-length') || 0);
  if (declared > MAX_BODY) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
  try { return JSON.parse(raw || '{}'); }
  catch { throw Object.assign(new Error('Invalid JSON request.'), { status: 400 }); }
}
function targetUrl(value) {
  if (typeof value !== 'string') throw Object.assign(new Error('Enter a valid website URL.'), { status: 400 });
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    return url.href;
  } catch { throw Object.assign(new Error('Invalid website URL.'), { status: 400 }); }
}

export async function onRequest({ request }) {
  const url = new URL(request.url);
  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json({ ok: true, service: 'MARAWAN DUMP', platform: 'Cloudflare Pages Functions', engines: ['Cheerio', 'Acorn', 'PostCSS', 'Prettier', 'Lua parser', 'JSZip'] });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    if (limited(request)) return json({ error: 'Rate limit reached. Wait one minute and retry.' }, 429);
    const body = await bodyJson(request);

    if (url.pathname === '/api/analyze') {
      return json(await analyze(body));
    }
    if (url.pathname === '/api/scan' || url.pathname === '/api/export') {
      const target = targetUrl(body.url);
      const snap = await buildSnapshot(target);
      if (!snap.pages.length) return json({ error: url.pathname.endsWith('/scan') ? 'No public HTML page could be retrieved.' : 'Snapshot failed: no public HTML page was retrieved.', details: snap.errors }, 502);
      if (url.pathname.endsWith('/scan')) {
        const main = snap.pages[0];
        const htmlAnalysis = await analyze({ source: main.html, type: 'html' });
        return json({ ok: true, target: main.url, title: main.title,
          pages: snap.pages.map(p => ({ url: p.url, title: p.title, path: p.localPath })),
          assets: snap.assetCount, bytes: snap.totalBytes, files: snap.files.size,
          errors: snap.errors, findings: htmlAnalysis.findings,
          notes: ['Only publicly accessible front-end resources are included.', 'Server-side code, databases, authenticated content and runtime-only data are not downloadable.'] });
      }
      const zip = new JSZip();
      for (const [name, data] of snap.files) zip.file(name, data);
      zip.file('MARAWAN-REPORT.json', JSON.stringify({ tool: 'MARAWAN DUMP', target: snap.pages[0].url,
        createdAt: new Date().toISOString(), pages: snap.pages.map(p => ({ url: p.url, path: p.localPath, title: p.title })),
        assetCount: snap.assetCount, totalBytes: snap.totalBytes, errors: snap.errors,
        limitations: ['Public client-side snapshot only.', 'No private server-side source, database, login-only content or runtime-generated state.'] }, null, 2));
      const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      return new Response(bytes, { status: 200, headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="deobf-by-marawan.zip"',
        'Cache-Control': 'no-store'
      }});
    }
    return json({ error: 'API route not found.' }, 404);
  } catch (error) {
    return json({ error: error?.name === 'AbortError' ? 'Remote request timed out.' : (error?.message || 'Internal server error.') }, error?.status || 500);
  }
}
