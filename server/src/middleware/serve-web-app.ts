import path from 'node:path';
import express, { Router } from 'express';

/**
 * Serves the built frontend from the API's own origin, so the refresh cookie is
 * first-party and the socket connects to the page's host with no extra config.
 */
export function serveWebApp(distDir: string): Router {
  const router = Router();
  const indexHtml = path.join(distDir, 'index.html');

  // Vite puts a content hash in every asset name, so a file never changes.
  router.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(distDir, { index: false }));

  // Client-side routes such as /boards/:id have no file; the SPA resolves them.
  // A missing API route or asset must stay a 404, not turn into HTML.
  router.get('/{*path}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
      next();
      return;
    }
    // no-cache: a new deploy must reach the browser, or it loads stale asset names.
    res.sendFile(indexHtml, { headers: { 'Cache-Control': 'no-cache' } });
  });

  return router;
}
