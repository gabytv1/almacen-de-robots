import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularEstrellas } from '../src/motor/calculadora.js';
import { cajasDelCaso } from '../src/motor/casos.js';
import { generarReferencia } from '../src/motor/referencia.js';
import { describirOrden, ejecutar, estadoInicial, quedoOrdenado } from '../src/motor/simulador.js';
import { PEDIDOS_SEMILLA } from '../src/api/datos.js';

test('la referencia ordena las cajas de los 6 pedidos con los 3 algoritmos', () => {
  for (const p of PEDIDOS_SEMILLA) {
    const referencia = generarReferencia(p.algoritmo, p.cajas);
    const permitidas = p.funciones_permitidas.filter((f) => f !== 'cantidad');
    const r = ejecutar(p.cajas, referencia, permitidas);
    assert.equal(r.error, null, p.cliente);
    assert.ok(quedoOrdenado(p.cajas, r), p.cliente);
  }
});

test('Don Julio: la referencia usa 16 órdenes y la batería es 24 (igual que el backend)', () => {
  const don = PEDIDOS_SEMILLA[1];
  const referencia = generarReferencia(don.algoritmo, don.cajas);
  assert.equal(referencia.length, 16);
  assert.equal(Math.ceil(referencia.length * 1.5), 24);
}); 

test('estrellas: 3 si es igual o menor, 2 hasta un 25 %, 1 dentro de la batería, 0 si se pasa', () => {
  assert.equal(calcularEstrellas(16, 16, 24, 0), 3);
  assert.equal(calcularEstrellas(12, 16, 24, 0), 3);
  assert.equal(calcularEstrellas(20, 16, 24, 0), 2);
  assert.equal(calcularEstrellas(21, 16, 24, 0), 1);
  assert.equal(calcularEstrellas(24, 16, 24, 0), 1);
  assert.equal(calcularEstrellas(25, 16, 24, 0), 0);
});

test('la tercera pista limita las estrellas a 2', () => {
  assert.equal(calcularEstrellas(16, 16, 24, 3), 2);
  assert.equal(calcularEstrellas(16, 16, 24, 2), 3);
});

test('el simulador detecta índices fuera de rango y posiciones vacías', () => {
  assert.match(ejecutar([1, 2], [{ op: 'comparar', i: 0, j: 2 }]).error!, /Orden 1: error de índice/);
  assert.match(ejecutar([1, 2], [{ op: 'mover', origen: 0, destino: 1 }]).error!, /el destino ya tiene una caja/);
  assert.match(ejecutar([1, 2], [{ op: 'devolver', k: 0, i: 0 }]).error!, /índice|no hay caja/);
  assert.match(ejecutar([1, 2], [{ op: 'guardar', i: 0, k: 0 }, { op: 'guardar', i: 1, k: 0 }]).error!, /ya está ocupado/);
});

test('un error no cuenta la orden fallida y se informa su posición', () => {
  const r = ejecutar([2, 1], [{ op: 'comparar', i: 0, j: 1 }, { op: 'intercambiar', i: 0, j: 5 }]);
  assert.equal(r.total, 1);
  assert.equal(r.orden_error, 2);
});

test('con la repisa auxiliar ocupada las cajas no quedan ordenadas', () => {
  const r = ejecutar([2, 1], [{ op: 'guardar', i: 0, k: 0 }]);
  assert.equal(quedoOrdenado([2, 1], r), false);
});

test('los casos de prueba se arman igual que en el backend', () => {
  const cajas = [5, 2, 8, 1, 4];
  assert.deepEqual(cajasDelCaso('vacio', cajas), []);
  assert.deepEqual(cajasDelCaso('unico', cajas), [5]);
  assert.deepEqual(cajasDelCaso('repetidos', cajas), [3, 1, 3, 2, 1]);
  assert.deepEqual(cajasDelCaso('ordenado', cajas), [1, 2, 4, 5, 8]);
  assert.deepEqual(cajasDelCaso('inverso', cajas), [8, 5, 4, 2, 1]);
});

test('describirOrden explica lo que hace el robot', () => {
  const e = estadoInicial([5, 2]);
  assert.equal(describirOrden({ op: 'comparar', i: 0, j: 1 }, e), 'Comparo 5 y 2');
  assert.equal(describirOrden({ op: 'intercambiar', i: 0, j: 1 }, e), 'Cambio 5 con 2');
});
