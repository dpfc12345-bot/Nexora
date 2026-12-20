const http = require('node:http');

// Replit's Expo web preview must use the same origin for HttpOnly cookies.
// This is a development proxy only; it can never target the company LLM/API.
function createPreviewApiProxy({ port = 4100 } = {}) {
  return (req, res, next) => {
    if (req.url !== '/api' && !req.url?.startsWith('/api/')) return next();

    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: req.url.slice(4) || '/',
        method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${port}` },
      },
      (response) => {
        res.writeHead(response.statusCode || 502, response.headers);
        response.pipe(res);
      },
    );
    upstream.setTimeout(60_000, () => upstream.destroy(new Error('Preview API timed out')));
    upstream.on('error', () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        error: { code: 'PREVIEW_API_UNAVAILABLE', message: 'The preview API is unavailable. Start the NEXORA Preview workflow and try again.' },
      }));
    });
    req.on('aborted', () => upstream.destroy());
    res.on('close', () => {
      if (!res.writableEnded) upstream.destroy();
    });
    req.pipe(upstream);
  };
}

module.exports = { createPreviewApiProxy };
