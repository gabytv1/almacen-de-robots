import type { ParametrosEjecucion, ResultadoEjecucion } from './ejecutor.js';

export const LIMITE_MS = 3000;

// César Balladares: corre el código del jugador en un Web Worker nuevo y espera el resultado.
// Si tarda más del límite (por ejemplo, un while(true)), se detiene el worker.
export function ejecutarEnWorker(parametros: ParametrosEjecucion, limiteMs = LIMITE_MS): Promise<ResultadoEjecucion> {
  return new Promise((resolver) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    let terminado = false;

    const terminar = (resultado: ResultadoEjecucion) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(temporizador);
      worker.terminate();
      resolver(resultado);
    };

    const conError = (mensaje: string, tipo: 'ejecucion' | 'tiempo'): ResultadoEjecucion => ({
      ordenes: [],
      lineas: [],
      sinBateria: false,
      error: { tipo, mensaje, linea: null },
    });

    const temporizador = setTimeout(
      () => terminar(conError('Tiempo límite: tu código tardó demasiado (¿hay un ciclo que nunca termina?).', 'tiempo')),
      limiteMs,
    );

    worker.onmessage = (evento: MessageEvent<ResultadoEjecucion>) => terminar(evento.data);
    worker.onerror = (evento: ErrorEvent) => terminar(conError(evento.message || 'El worker falló al ejecutar tu código.', 'ejecucion'));

    // Infinity no sobrevive al envío entre hilos de forma segura en todos los navegadores
    worker.postMessage({ ...parametros, bateria: Number.isFinite(parametros.bateria) ? parametros.bateria : 1e9 });
  });
}
