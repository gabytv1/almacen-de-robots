import type { Algoritmo, Orden } from '../tipos.js';

// Crea la lista de órdenes del robot de referencia (igual que GeneradorReferencia.php).
export function generarReferencia(algoritmo: Algoritmo, cajas: number[]): Orden[] {
  const a = [...cajas];
  switch (algoritmo) {
    case 'burbuja':
      return burbuja(a);
    case 'insercion':
      return insercion(a);
    case 'merge':
      return merge(a);
    default:
      throw new Error(`Algoritmo desconocido: ${String(algoritmo)}`);
  }
}

// Burbuja con el límite del ciclo interno en n - 1 - i (la versión eficiente)
function burbuja(a: number[]): Orden[] {
  const n = a.length;
  const ordenes: Orden[] = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      ordenes.push({ op: 'comparar', i: j, j: j + 1 });
      if (a[j] > a[j + 1]) {
        ordenes.push({ op: 'intercambiar', i: j, j: j + 1 });
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
      }
    }
  }
  return ordenes;
}

// Inserción: cada caja retrocede hasta que la de su izquierda no sea mayor
function insercion(a: number[]): Orden[] {
  const ordenes: Orden[] = [];
  for (let i = 1; i < a.length; i++) {
    let j = i;
    while (j > 0) {
      ordenes.push({ op: 'comparar', i: j - 1, j });
      if (a[j - 1] <= a[j]) break;
      ordenes.push({ op: 'intercambiar', i: j - 1, j });
      [a[j - 1], a[j]] = [a[j], a[j - 1]];
      j--;
    }
  }
  return ordenes;
}

// Merge sort usando la repisa auxiliar para guardar la mitad izquierda
function merge(a: number[]): Orden[] {
  const ordenes: Orden[] = [];
  mezclar(a, 0, a.length - 1, ordenes);
  return ordenes;
}

function mezclar(a: number[], inicio: number, fin: number, ordenes: Orden[]): void {
  if (inicio >= fin) return;

  const medio = Math.floor((inicio + fin) / 2);
  mezclar(a, inicio, medio, ordenes);
  mezclar(a, medio + 1, fin, ordenes);

  // 1) La mitad izquierda se guarda en la repisa auxiliar
  const aux: number[] = [];
  for (let i = inicio; i <= medio; i++) {
    const k = i - inicio;
    ordenes.push({ op: 'guardar', i, k });
    aux[k] = a[i];
  }

  // 2) En cada paso sale la menor entre la auxiliar y la mitad derecha
  let izq = 0;
  const totalIzq = medio - inicio + 1;
  let der = medio + 1;
  let destino = inicio;

  while (izq < totalIzq && der <= fin) {
    ordenes.push({ op: 'compararAux', k: izq, j: der });
    if (aux[izq] <= a[der]) {
      ordenes.push({ op: 'devolver', k: izq, i: destino });
      a[destino] = aux[izq];
      izq++;
    } else {
      ordenes.push({ op: 'mover', origen: der, destino });
      a[destino] = a[der];
      der++;
    }
    destino++;
  }

  // 3) Lo que sobre de la izquierda se devuelve, y lo de la derecha se corre si hace falta
  while (izq < totalIzq) {
    ordenes.push({ op: 'devolver', k: izq, i: destino });
    a[destino] = aux[izq];
    izq++;
    destino++;
  }
  while (der <= fin) {
    if (der !== destino) {
      ordenes.push({ op: 'mover', origen: der, destino });
      a[destino] = a[der];
    }
    der++;
    destino++;
  }
}
