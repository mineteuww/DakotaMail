/**
 * DakotaMail — serverless proxy for the DuckMail API.
 * Vercel: /api/*  →  https://api.duckmail.sbs/*
 * Exists to avoid browser CORS issues and to keep a single same-origin surface.
 */

var BASE = 'https://api.duckmail.sbs';

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  try {
    var seg = req.query && req.query.path;
    var rel = (Array.isArray(seg) ? seg.join('/') : String(seg || '')).replace(/^\/+/, '');

    if (!rel) {
      res.status(400).json({ error: 'BadRequest', message: 'Missing API path' });
      return;
    }

    var qs = '';
    var rawUrl = req.url || '';
    var qIndex = rawUrl.indexOf('?');
    if (qIndex >= 0) qs = rawUrl.slice(qIndex + 1);

    var target = BASE + '/' + rel + (qs ? '?' + qs : '');

    var headers = { 'Accept': 'application/json' };
    if (req.headers.authorization) headers['Authorization'] = req.headers.authorization;
    if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];

    var init = { method: req.method || 'GET', headers: headers, redirect: 'manual' };

    if (init.method !== 'GET' && init.method !== 'HEAD') {
      if (req.body !== undefined && req.body !== null && req.body !== '') {
        init.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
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
