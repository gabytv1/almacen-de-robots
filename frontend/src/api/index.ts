import type { Api } from './cliente.js';
import { ApiReal } from './real.js';
import { ApiSimulada } from './simulada.js';

export type { Api } from './cliente.js';
export { ApiReal } from './real.js';
export { ApiSimulada } from './simulada.js';

// Sin parámetros usa los datos de ejemplo del navegador.
// Con ?api=http://127.0.0.1:8000 habla con el backend de Laravel.
export function crearApi(busqueda: string = typeof location === 'undefined' ? '' : location.search): Api {
  const url = new URLSearchParams(busqueda).get('api');
  if (url) return new ApiReal(url);

  let almacenamiento: Storage | null = null;
  try {
    almacenamiento = typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    almacenamiento = null; // el navegador no deja usar localStorage
  }
  return new ApiSimulada(almacenamiento);
}
