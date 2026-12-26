import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve, relative, isAbsolute, extname } from 'node:path';
import director from './director.js';

const root = dirname(fileURLToPath(import.meta.url));
const assets = resolve(root, 'assets');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const types = {
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'
};

function reply(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function serveFile(req, res, path, type) {
  try {
    if (!(await stat(path)).isFile()) return reply(res, 404, { error: 'Archivo inexistente' });
    const content = await readFile(path);
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': content.length });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    reply(res, 404, { error: 'Archivo inexistente' });
  }
}

// directorOptions permite probar con un proveedor simulado o sin clave.
export function createGameServer({ directorOptions = {}, assetsDirectory = assets } = {}) {
  const assetRoot = resolve(assetsDirectory);
  return http.createServer(async (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { return reply(res, 400, { error: 'Ruta inválida' }); }

    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/') {
      return serveFile(req, res, join(root, 'index.html'), 'text/html; charset=utf-8');
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/preview') {
      return serveFile(req, res, join(root, 'preview.html'), 'text/html; charset=utf-8');
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/assets/')) {
      const path = resolve(assetRoot, pathname.slice('/assets/'.length));
      const rel = relative(assetRoot, path);
      const type = types[extname(path).toLowerCase()];
      if (!rel || rel.startsWith('..') || isAbsolute(rel) || !type) return reply(res, 404, { error: 'Modelo inexistente' });
      return serveFile(req, res, path, type);
    }
    if (req.method !== 'POST' || pathname !== '/api/director') return reply(res, 404, { error: 'Ruta inexistente' });
    let raw = '';
    try {
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 4096) return reply(res, 413, { error: 'Solicitud demasiado grande' });
      }
      const input = director.normalizeDirectorInput(JSON.parse(raw));
      const result = await director.getDirectorDecision(input, directorOptions);
      reply(res, 200, result);
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError) return reply(res, 400, { error: 'Entrada inválida' });
      reply(res, 500, { error: 'No se pudo procesar la solicitud' });
    }
  });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT) || 3000;
  createGameServer().listen(port, '127.0.0.1', () => console.log('Juego disponible en http://localhost:' + port));
}
