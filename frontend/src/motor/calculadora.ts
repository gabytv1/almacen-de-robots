import { REGLAS } from '../tipos.js';

// Estrellas según las órdenes (batería) que gastó el jugador frente a la referencia
// (igual que CalculadoraEstrellas.php).
//   3 estrellas: igual o mejor que la referencia
//   2 estrellas: hasta un 25 % más de órdenes que la referencia
//   1 estrella:  entregó sin quedarse sin batería
//   Con la tercera pista abierta, el máximo es de 2 estrellas.
export function calcularEstrellas(ordenes: number, referencia: number, bateria: number, pistasUsadas: number): number {
  if (ordenes > bateria) return 0;

  const margen = Math.ceil(referencia * REGLAS.margenDosEstrellas);
  let estrellas = ordenes <= referencia ? 3 : ordenes <= referencia + margen ? 2 : 1;

  if (pistasUsadas >= 3) estrellas = Math.min(estrellas, 2);
  return estrellas;
}
