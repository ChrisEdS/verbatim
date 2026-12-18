import fs from 'node:fs';
import http, { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { geminiCliMiddleware } from './geminiCliPlugin';
import { llmProxyMiddleware } from './llmProxyPlugin';

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function serveStatic(webRoot: string, req: IncomingMessage, res: ServerResponse) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0] || '/');
  const safeRoot = path.resolve(webRoot);
  let filePath = path.resolve(safeRoot, urlPath === '/' ? 'index.html' : `.${urlPath}`);
  if (!filePath.startsWith(safeRoot)) {
    res.statusCode = 403;
    res.end();
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(safeRoot, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
}

function runStack(middlewares: Middleware[], req: IncomingMessage, res: ServerResponse) {
  let index = 0;
  const next = () => {
    const current = middlewares[index];
    index += 1;
    if (current) current(req, res, next);
  };
  next();
}

export function startDesktopServer(port: number, host: string, webRoot: string) {
  const gemini = geminiCliMiddleware();
  const llm = llmProxyMiddleware();
  const server = http.createServer((req, res) => {
    const url = req.url?.split('?')[0] || '';
    if (req.method === 'GET' && url === '/api/health') {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === 'GET' && url === '/api/version') {
      sendJson(res, 200, {
        version: process.env.VERBATIM_VERSION || '0.0.0',
        name: 'Verbatim',
        desktop: true
      });
      return;
    }
    runStack(
      [
        gemini,
        llm,
        (_req, innerRes, _next) => serveStatic(webRoot, _req, innerRes)
      ],
      req,
      res
    );
  });

  return new Promise<http.Server>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

if (process.env.VERBATIM_SERVER_ENTRY === '1') {
  const port = Number(process.env.PORT || 4318);
  const host = process.env.HOSTNAME || '127.0.0.1';
  const webRoot =
    process.env.VERBATIM_WEB_ROOT || path.join(path.dirname(process.argv[1] || ''), 'web');
  void startDesktopServer(port, host, webRoot).then(() => {
    console.log(`Verbatim desktop server http://${host}:${port}`);
  });
}
