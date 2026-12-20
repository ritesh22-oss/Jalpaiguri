import { createRequire } from 'node:module';

// Load the esbuild CommonJS bundle (included by vercel.json) so Node 24 ESM on
// Vercel never tries to resolve extensionless TypeScript relative imports.
const require = createRequire(import.meta.url);
let app: any;

export default function handler(req: any, res: any) {
  try {
    app ||= require('../build/server.cjs').default;
  } catch (error: any) {
    console.error('[MYJPG backend startup]', error?.code || error?.name || 'STARTUP_ERROR', error?.message);
    const code = error?.code === 'MODULE_NOT_FOUND'
      ? (String(error?.message || '').includes('../build/server.cjs') ? 'BACKEND_BUNDLE_MISSING' : 'BACKEND_DEPENDENCY_MISSING')
      : error?.code === 'ERR_REQUIRE_ESM'
        ? 'BACKEND_REQUIRE_ESM'
        : 'BACKEND_STARTUP_FAILED';
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(JSON.stringify({ error: 'MYJPG backend is temporarily unavailable.', code, errorName: error?.name || 'Error' }));
  }
  return app(req, res);
}
