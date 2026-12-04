const { getDefaultConfig } = require('expo/metro-config');
const { createPreviewApiProxy } = require('./scripts/preview-api-proxy.cjs');

const config = getDefaultConfig(__dirname);

if (process.env.REPLIT_DEV_DOMAIN) {
  const enhanceMiddleware = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const app = enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware;
    const proxy = createPreviewApiProxy();
    return (req, res, next) => proxy(req, res, () => app(req, res, next));
  };
}

module.exports = config;
