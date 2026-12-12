import type { TipoCaso } from '../tipos.js';

export const TIPOS_CASO: TipoCaso[] = ['principal', 'vacio', 'unico', 'repetidos', 'ordenado', 'inverso'];

// Casos de prueba de cada pedido (igual que GeneradorCasos.php).
// El navegador los arma a partir de las cajas del pedido para probar el código del jugador.
export function cajasDelCaso(tipo: TipoCaso, cajas: number[]): number[] {
  const ordenadas = [...cajas].sort((x, y) => x - y);
  switch (tipo) {
    case 'principal':
      return [...cajas];
    case 'vacio':
      return [];
    case 'unico':
      return cajas.length > 0 ? [cajas[0]] : [];
    case 'repetidos':
      return [3, 1, 3, 2, 1];
    case 'ordenado':
      return ordenadas;
    case 'inverso':
      return [...ordenadas].reverse();
  }
}

export const NOMBRE_CASO: Record<TipoCaso, string> = {
  principal: 'Caso principal',
  vacio: 'Sin cajas',
  unico: 'Una sola caja',
  repetidos: 'Cajas repetidas',
  ordenado: 'Ya ordenadas',
  inverso: 'Orden inverso',
};

// Tips de cada caso cuando el docente no escribe uno propio
export const TIPS_POR_DEFECTO: Record<TipoCaso, string> = {
  principal: 'Tu código no ordenó las cajas del pedido: revisa cómo comparas e intercambias.',
  vacio: 'Si no hay cajas, tu código no debería comparar ni mover nada.',
  unico: 'Tu bucle se sale del índice final: con una sola caja no hay nada que comparar.',
  repetidos: 'Revisa si usas < o <=: las cajas iguales no hace falta intercambiarlas.',
  ordenado: 'Si las cajas ya están en orden no hay que moverlas: revisa tu condición.',
  inverso: 'Con el orden inverso hay que mover todas las cajas: revisa que tus bucles lleguen hasta el final.',
};
