// Servidor estático mínimo para probar el frontend sin instalar nada más.
// Uso: npm start   (abre http://localhost:5173)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(fileURLToPath(new URL('.', import.meta.url)));
const puerto = Number(process.env.PORT ?? 5173);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const servidor = createServer(async (peticion, respuesta) => {
  try {
    const url = new URL(peticion.url ?? '/', 'http://localhost');
    let ruta = decodeURIComponent(url.pathname);
    if (ruta === '/') ruta = '/index.html';

    // Solo se sirven index.html, src/ (CSS) y dist/ (código compilado)
    const permitido = ruta === '/index.html' || ruta.startsWith('/dist/') || ruta.startsWith('/src/');
    const archivo = join(raiz, normalize(ruta));
    if (!permitido || !archivo.startsWith(raiz)) {
      respuesta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      respuesta.end('No encontrado');
      return;
    }

    const contenido = await readFile(archivo);
    respuesta.writeHead(200, {
      'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    respuesta.end(contenido);
  } catch {
    respuesta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    respuesta.end('No encontrado. ¿Ya ejecutaste "npm run build"?');
  }
});

servidor.listen(puerto, () => {
  console.log(`El almacén de robots: http://localhost:${puerto}`);
});
