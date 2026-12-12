// César Balladares: Web Worker donde corre el código del jugador.
// Así un ciclo infinito o un error no congelan ni rompen la página.
import { ejecutarCodigo, type ParametrosEjecucion } from './ejecutor.js';

const ctx = self as unknown as {
  postMessage(mensaje: unknown): void;
  onmessage: ((evento: MessageEvent<ParametrosEjecucion>) => void) | null;
};

// El código del jugador no necesita internet: se desactiva dentro del worker
for (const nombre of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']) {
  try {
    (self as unknown as Record<string, unknown>)[nombre] = undefined;
  } catch {
    // si el navegador no deja cambiarlo, no pasa nada
  }
}

ctx.onmessage = (evento) => {
  ctx.postMessage(ejecutarCodigo(evento.data));
};
