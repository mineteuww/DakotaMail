/**
 * DakotaMail — serverless proxy for the DuckMail API.
 * Vercel: /api/mail?path=<path>&<query>  →  https://api.duckmail.sbs/<path>?<query>
 *
 * Everything (target path, query string, body) is parsed from req.url /
 * the raw request stream, never from req.query, because catch-all query
 * params are not populated reliably on Vercel.
 */

var BASE = 'https://api.duckmail.sbs';

function decode(s) {
  try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return s; }
}

function splitUrl(req) {
  var raw = req.url || '/';
  var i = raw.indexOf('?');
  return {
    pathname: i >= 0 ? raw.slice(0, i) : raw,
    search: i >= 0 ? raw.slice(i + 1) : ''
  };
}

function pairs(search) {
  if (!search) return [];
  return search.split('&').filter(Boolean).map(function (kv) {
    var eq = kv.indexOf('=');
    return { key: eq >= 0 ? kv.slice(0, eq) : kv, value: eq >= 0 ? kv.slice(eq + 1) : '' };
  });
}

function readParam(search, name) {
  var list = pairs(search);
  for (var i = 0; i < list.length; i++) {
    if (decode(list[i].key) === name) return decode(list[i].value);
  }
  return '';
}

function stripParam(search, name) {
  return pairs(search)
    .filter(function (p) { return decode(p.key) !== name; })
    .map(function (p) { return p.key + (p.value !== '' ? '=' + p.value : ''); })
    .join('&');
}

function deriveFromPathname(pathname) {
  // "/api/mail/domains" -> "domains", "/api/domains" -> "domains",
  // "/api/mail" -> "" (missing path), "/domains" -> "domains"
  var rel = String(pathname || '').replace(/^\/+/, '');
  rel = rel.replace(/^api\//i, '');
  if (/^mail(\/|$)/i.test(rel)) rel = rel.replace(/^mail\/?/i, '');
  return rel;
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null && req.body !== '') {
    if (typeof req.body === 'string') return Promise.resolve(req.body);
    if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body.toString('utf8'));
    try { return Promise.resolve(JSON.stringify(req.body)); } catch (e) { return Promise.resolve(''); }
  }

  return new Promise(function (resolve) {
    var done = false;
    var chunks = [];
    function finish(value) {
      if (done) return;
      done = true;
      resolve(value);
    }
    var len = parseInt(req.headers['content-length'] || '0', 10) || 0;
    var chunked = !!req.headers['transfer-encoding'];
    if (!len && !chunked) { finish(undefined); return; }

    var timer = setTimeout(function () { finish(undefined); }, 1500);
    req.on('data', function (c) { chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); });
    req.on('end', function () {
      clearTimeout(timer);
      var text = Buffer.concat(chunks).toString('utf8');
      finish(text || undefined);
    });
    req.on('error', function () { clearTimeout(timer); finish(undefined); });
  });
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  try {
    var u = splitUrl(req);
    var rel = readParam(u.search, 'path') || deriveFromPathname(u.pathname);

    if (!rel) {
      res.status(400).json({
        error: 'BadRequest',
        message: 'Missing API path — call /api/mail?path=domains',
        debug: { url: req.url || '', query: req.query || null, method: req.method || '' }
      });
      return;
    }

    var qs = stripParam(u.search, 'path');
    var target = BASE + '/' + rel.replace(/^\/+/, '') + (qs ? '?' + qs : '');

    var headers = { 'Accept': 'application/json' };
    if (req.headers.authorization) headers['Authorization'] = req.headers.authorization;

    var method = (req.method || 'GET').toUpperCase();
    var init = { method: method, headers: headers, redirect: 'manual' };

    if (method !== 'GET' && method !== 'HEAD') {
      var body = await readBody(req);
      if (body !== undefined && body !== null && body !== '') {
        headers['Content-Type'] = req.headers['content-type'] || 'application/json';
        init.body = body;
      }
    }

    var upstream = await fetch(target, init);
    var contentType = upstream.headers.get('content-type') || 'application/json';

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', contentType);

    var disposition = upstream.headers.get('content-disposition');
    if (disposition) res.setHeader('Content-Disposition', disposition);

    if (!upstream.ok) {
      var errText = await upstream.text();
      res.status(upstream.status);
      res.send(errText || JSON.stringify({ error: 'UpstreamError', message: 'Upstream returned ' + upstream.status }));
      return;
    }

    if (contentType.indexOf('application/json') >= 0) {
      var jsonText = await upstream.text();
      res.status(upstream.status);
      res.send(jsonText || 'null');
      return;
    }

    var buffer = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    res.send(buffer);
  } catch (err) {
    res.status(502).json({
      error: 'ProxyError',
      message: err && err.message ? err.message : 'Could not reach DuckMail'
    });
  }
};
