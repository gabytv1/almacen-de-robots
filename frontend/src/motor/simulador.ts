import type { Orden, Op } from '../tipos.js';

// Mismas reglas que SimuladorAlmacen.php del backend: cada orden gasta 1 de batería.
export const ORDENES: Op[] = ['comparar', 'intercambiar', 'mover', 'guardar', 'devolver', 'compararAux'];

export type Repisa = (number | null)[];
export type TipoOrden = 'comparacion' | 'intercambio' | 'movimiento';

export interface EstadoAlmacen {
  principal: Repisa;
  auxiliar: Repisa;
}

export interface ResultadoSimulacion extends EstadoAlmacen {
  comparaciones: number;
  intercambios: number;
  movimientos: number;
  total: number;
  error: string | null;
  orden_error: number | null;
}

export function estadoInicial(cajas: number[]): EstadoAlmacen {
  const principal: Repisa = [...cajas];
  return { principal, auxiliar: new Array<number | null>(principal.length).fill(null) };
}

function existe(repisa: Repisa, posicion: unknown): posicion is number {
  return Number.isInteger(posicion) && (posicion as number) >= 0 && (posicion as number) < repisa.length;
}

export interface ResultadoOrden {
  error: string | null;
  tipo: TipoOrden | null;
}

// Aplica una orden sobre el estado (lo modifica). Devuelve el error o el tipo de orden.
export function aplicarOrden(orden: Orden, estado: EstadoAlmacen, permitidas: string[] | null = null): ResultadoOrden {
  const p = estado.principal;
  const a = estado.auxiliar;
  const fallo = (error: string): ResultadoOrden => ({ error, tipo: null });
  const indice = 'error de índice, esa posición no existe.';
  const op = orden?.op;

  if (!op || !ORDENES.includes(op)) return fallo('orden desconocida.');
  if (permitidas !== null && !permitidas.includes(op)) return fallo(`robot.${op} no está disponible en este pedido.`);

  switch (op) {
    case 'comparar': {
      const { i, j } = orden;
      if (!existe(p, i) || !existe(p, j)) return fallo(indice);
      if (p[i] === null || p[j] === null) return fallo('no hay caja en esa posición.');
      return { error: null, tipo: 'comparacion' };
    }
    case 'intercambiar': {
      const { i, j } = orden;
      if (!existe(p, i) || !existe(p, j)) return fallo(indice);
      if (p[i] === null || p[j] === null) return fallo('no hay caja en esa posición.');
      [p[i], p[j]] = [p[j], p[i]];
      return { error: null, tipo: 'intercambio' };
    }
    case 'mover': {
      const { origen, destino } = orden;
      if (!existe(p, origen) || !existe(p, destino)) return fallo(indice);
      if (p[origen] === null) return fallo('no hay caja en el origen.');
      if (p[destino] !== null) return fallo('el destino ya tiene una caja.');
      [p[destino], p[origen]] = [p[origen], null];
      return { error: null, tipo: 'movimiento' };
    }
    case 'guardar': {
      const { i, k } = orden;
      if (!existe(p, i) || !existe(a, k)) return fallo(indice);
      if (p[i] === null) return fallo('no hay caja en esa posición.');
      if (a[k] !== null) return fallo('ese lugar de la repisa auxiliar ya está ocupado.');
      [a[k], p[i]] = [p[i], null];
      return { error: null, tipo: 'movimiento' };
    }
    case 'devolver': {
      const { k, i } = orden;
      if (!existe(a, k) || !existe(p, i)) return fallo(indice);
      if (a[k] === null) return fallo('no hay caja en la repisa auxiliar.');
      if (p[i] !== null) return fallo('el destino ya tiene una caja.');
      [p[i], a[k]] = [a[k], null];
      return { error: null, tipo: 'movimiento' };
    }
    case 'compararAux': {
      const { k, j } = orden;
      if (!existe(a, k) || !existe(p, j)) return fallo(indice);
      if (a[k] === null || p[j] === null) return fallo('no hay caja en esa posición.');
      return { error: null, tipo: 'comparacion' };
    }
  }
}

// Repite todas las órdenes sobre las cajas iniciales, igual que lo hace el servidor.
export function ejecutar(cajas: number[], ordenes: Orden[], permitidas: string[] | null = null): ResultadoSimulacion {
  const estado = estadoInicial(cajas);
  let comparaciones = 0;
  let intercambios = 0;
  let movimientos = 0;
  let ejecutadas = 0;
  let error: string | null = null;
  let ordenError: number | null = null;

  for (let pos = 0; pos < ordenes.length; pos++) {
    const r = aplicarOrden(ordenes[pos], estado, permitidas);
    if (r.error !== null) {
      error = `Orden ${pos + 1}: ${r.error}`;
      ordenError = pos + 1;
      break;
    }
    ejecutadas++;
    if (r.tipo === 'comparacion') comparaciones++;
    else if (r.tipo === 'intercambio') intercambios++;
    else movimientos++;
  }

  return { ...estado, comparaciones, intercambios, movimientos, total: ejecutadas, error, orden_error: ordenError };
}

// Las cajas quedaron de menor a mayor, sin cajas perdidas y con la repisa auxiliar vacía
export function quedoOrdenado(cajasIniciales: number[], estado: ResultadoSimulacion): boolean {
  if (estado.error !== null) return false;
  const esperado = [...cajasIniciales].sort((x, y) => x - y);
  const igual = estado.principal.length === esperado.length && estado.principal.every((c, n) => c === esperado[n]);
  return igual && estado.auxiliar.every((c) => c === null);
}

// Texto corto de una orden para mostrar bajo el robot ("Comparo 5 y 4")
export function describirOrden(orden: Orden, estado: EstadoAlmacen): string {
  const p = estado.principal;
  const a = estado.auxiliar;
  switch (orden.op) {
    case 'comparar':
      return `Comparo ${p[orden.i!]} y ${p[orden.j!]}`;
    case 'intercambiar':
      return `Cambio ${p[orden.i!]} con ${p[orden.j!]}`;
    case 'mover':
      return `Muevo ${p[orden.origen!]} a la posición ${orden.destino}`;
    case 'guardar':
      return `Guardo ${p[orden.i!]} en la repisa auxiliar`;
    case 'devolver':
      return `Devuelvo ${a[orden.k!]} a la posición ${orden.i}`;
    case 'compararAux':
      return `Comparo ${a[orden.k!]} (auxiliar) con ${p[orden.j!]}`;
  }
}
