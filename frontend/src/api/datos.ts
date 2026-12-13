import type { Algoritmo, Etapa } from '../tipos.js';

// Los 6 pedidos del juego (los mismos de database/seeders/PedidoSeeder.php del backend)

const BASICAS = ['cantidad', 'comparar', 'intercambiar'];
const CON_REPISA = ['cantidad', 'comparar', 'intercambiar', 'mover', 'guardar', 'devolver', 'compararAux'];

const BURBUJA =
  'function ordenar(robot) {\n  const n = robot.cantidad();\n  for (let i = 0; i < n - 1; i++) {\n    for (let j = 0; j < n - 1 - i; j++) {\n      if (robot.comparar(j, j + 1) > 0) {\n        robot.[C](j, j + 1);\n      }\n    }\n  }\n}';
const BURBUJA_HUECOS =
  'function ordenar(robot) {\n  const n = robot.cantidad();\n  for (let i = 0; i < n - 1; i++) {\n    for (let j = 0; j < [A]; j++) {\n      if (robot.[B](j, j + 1) > 0) {\n        robot.[C](j, j + 1);\n      }\n    }\n  }\n}';
const ESQUELETO = 'function ordenar(robot) {\n  const n = robot.cantidad();\n  // Escribe aquí tu solución\n}';

export interface PedidoSemilla {
  cliente: string;
  oficio: string;
  etapa: Etapa;
  algoritmo: Algoritmo;
  historia: string;
  mision: string;
  codigo_inicial: string;
  funciones_permitidas: string[];
  cajas: number[];
  bateria?: number;
  pistas: string[];
}

export const PEDIDOS_SEMILLA: PedidoSemilla[] = [
  {
    cliente: 'Doña Rosa',
    oficio: 'Panadería',
    etapa: 'aprendiz',
    algoritmo: 'burbuja',
    historia: 'Necesito mis bandejas en orden antes de las 7.',
    mision: 'Ordena las bandejas de menor a mayor usando la menor cantidad de órdenes.',
    codigo_inicial: BURBUJA,
    funciones_permitidas: BASICAS,
    cajas: [4, 2, 5, 1, 3],
    pistas: [
      'Compara cada caja con la que está a su derecha.',
      'Usa robot.comparar(j, j + 1) para saber si están al revés y robot.intercambiar(j, j + 1) para cambiarlas.',
      'robot.intercambiar(j, j + 1);',
    ],
  },
  {
    cliente: 'Don Julio',
    oficio: 'Ferretería',
    etapa: 'aprendiz',
    algoritmo: 'burbuja',
    historia: 'Se mezclaron las cajas de tornillos. Ponlas de menor a mayor.',
    mision: 'Ordena las cajas de menor a mayor usando la menor cantidad de órdenes.',
    codigo_inicial: BURBUJA_HUECOS,
    funciones_permitidas: BASICAS,
    cajas: [5, 2, 8, 1, 4],
    pistas: [
      'En cada vuelta, la caja más grande queda al final. No hace falta volver a revisarla.',
      'Usa robot.comparar para ver si dos cajas vecinas están al revés y robot.intercambiar para cambiarlas.',
      'for (let j = 0; j < n - 1 - i; j++) {',
    ],
  },
  {
    cliente: 'Marta',
    oficio: 'Librería',
    etapa: 'intermedio',
    algoritmo: 'insercion',
    historia: 'Llegaron libros nuevos y hay que acomodarlos uno por uno.',
    mision: 'Ordena los libros tomando uno por uno y llevándolo a su lugar.',
    codigo_inicial: ESQUELETO,
    funciones_permitidas: BASICAS,
    cajas: [6, 2, 9, 4, 1, 7],
    pistas: [
      'Toma una caja y hazla retroceder hasta que la de su izquierda no sea mayor.',
      'robot.comparar(j - 1, j) te dice si la izquierda es mayor. Si lo es, intercámbialas.',
      'while (j > 0 && robot.comparar(j - 1, j) > 0) {',
    ],
  },
  {
    cliente: 'Dr. Vera',
    oficio: 'Farmacia',
    etapa: 'intermedio',
    algoritmo: 'insercion',
    historia: 'Una dosis de organización.',
    mision: 'Ordena los frascos de menor a mayor sin mover los que ya están en su lugar.',
    codigo_inicial: ESQUELETO,
    funciones_permitidas: BASICAS,
    cajas: [8, 3, 5, 1, 9, 2],
    pistas: [
      'Ve tomando cada frasco y llévalo hacia la izquierda mientras sea menor que su vecino.',
      'Usa robot.comparar(j - 1, j) y robot.intercambiar(j - 1, j) dentro de un while.',
      'while (j > 0 && robot.comparar(j - 1, j) > 0) {',
    ],
  },
  {
    cliente: 'Lucía',
    oficio: 'Juguetería',
    etapa: 'intermedio',
    algoritmo: 'merge',
    historia: 'Divide, ordena y vuelve a juntar.',
    mision: 'Ordena las cajas de juguetes dividiéndolas en mitades y uniéndolas ya ordenadas.',
    codigo_inicial: ESQUELETO,
    funciones_permitidas: CON_REPISA,
    cajas: [3, 6, 2, 7],
    bateria: 30,
    pistas: [
      'Divide las cajas en dos mitades, ordena cada una y luego únelas.',
      'Guarda la mitad izquierda con robot.guardar(i, k) y compárala con robot.compararAux(k, j).',
      'robot.devolver(k, i);',
    ],
  },
  {
    cliente: 'Capitán Mora',
    oficio: 'Puerto',
    etapa: 'experto',
    algoritmo: 'merge',
    historia: 'El próximo barco está por llegar. Necesito estos contenedores ordenados.',
    mision:
      'Ordena los contenedores de menor a mayor. Divide las cajas, usa la repisa auxiliar y combina las mitades ordenadas.',
    codigo_inicial: 'function ordenar(robot) {\n\n}',
    funciones_permitidas: CON_REPISA,
    cajas: [5, 2, 8, 1, 4],
    pistas: [
      'Divide las cajas en mitades, ordena cada mitad y luego únelas.',
      'Guarda la mitad izquierda con robot.guardar y devuélvela al unir.',
      'if (inicio >= fin) return;',
    ],
  },
];

// Estrellas de cada pedido de otros jugadores (clasificación de ejemplo del ranking)
export const JUGADORES_EJEMPLO: { nombre: string; estrellas: number[] }[] = [
  { nombre: 'mari_dev', estrellas: [3, 3, 3, 3, 3, 3] },
  { nombre: 'kevin_p', estrellas: [3, 3, 3, 2, 2, 2] },
  { nombre: 'leo_s', estrellas: [3, 3, 2, 2, 2] },
  { nombre: 'dani_q', estrellas: [3, 2, 2, 2] },
  { nombre: 'andres_v', estrellas: [2, 2] },
];
