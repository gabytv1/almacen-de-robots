import test from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarCodigo, lineaDeSintaxis, traducirError } from '../src/juego/ejecutor.js';
import { ejecutar, quedoOrdenado } from '../src/motor/simulador.js';

const BASICAS = ['cantidad', 'comparar', 'intercambiar'];

const BURBUJA = `function ordenar(robot) {
  const n = robot.cantidad();
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      if (robot.comparar(j, j + 1) > 0) {
        robot.intercambiar(j, j + 1);
      }
    }
  }
}`;

const base = { cajas: [5, 2, 8, 1, 4], permitidas: BASICAS, bateria: 24 };

test('la burbuja eficiente usa 16 órdenes y deja las cajas ordenadas', () => {
  const r = ejecutarCodigo({ ...base, codigo: BURBUJA });
  assert.equal(r.error, null);
  assert.equal(r.sinBateria, false);
  assert.equal(r.ordenes.length, 16);
  const sim = ejecutar(base.cajas, r.ordenes, BASICAS);
  assert.ok(quedoOrdenado(base.cajas, sim));
});

test('cada orden guarda la línea del código que la generó', () => {
  const r = ejecutarCodigo({ ...base, codigo: BURBUJA });
  assert.equal(r.lineas.length, r.ordenes.length);
  assert.equal(r.lineas[0], 5); // robot.comparar
  assert.equal(r.lineas[1], 6); // robot.intercambiar
});

test('si se acaba la batería, el robot se detiene y se guarda la orden que no alcanzó', () => {
  const r = ejecutarCodigo({ ...base, bateria: 10, codigo: BURBUJA });
  assert.equal(r.sinBateria, true);
  assert.equal(r.ordenes.length, 11);
  assert.equal(r.error, null);
});

test('un ciclo que llama al robot sin parar también se corta con la batería', () => {
  const r = ejecutarCodigo({ ...base, codigo: 'function ordenar(robot) { while (true) { robot.comparar(0, 1); } }' });
  assert.equal(r.sinBateria, true);
  assert.equal(r.ordenes.length, 25);
});

test('error de índice: se guarda la orden y se señala la línea', () => {
  const codigo = 'function ordenar(robot) {\n  const n = robot.cantidad();\n  robot.comparar(0, n);\n}';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'robot');
  assert.match(r.error!.mensaje, /Orden 1: error de índice/);
  assert.equal(r.error!.linea, 3);
  assert.equal(r.ordenes.length, 1);
});

test('una función que el pedido no permite da error', () => {
  const codigo = 'function ordenar(robot) {\n  robot.guardar(0, 0);\n}';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'robot');
  assert.match(r.error!.mensaje, /robot\.guardar no está disponible/);
  assert.equal(r.error!.linea, 2);
});

test('error de sintaxis: indica la línea del problema', () => {
  const codigo = 'function ordenar(robot) {\n  const n = robot.cantidad();\n  for (let i = 0; i < n; i++ {\n  }\n}';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'sintaxis');
  assert.equal(r.error!.linea, 3);
  assert.equal(lineaDeSintaxis(codigo), 3);
});

test('si falta cerrar una llave, el error se reporta al final del código', () => {
  const codigo = 'function ordenar(robot) {\n  robot.comparar(0, 1);\n';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'sintaxis');
  assert.equal(r.error!.linea, 2);
});

test('error de ejecución del propio código: señala la línea', () => {
  const codigo = 'function ordenar(robot) {\n  const n = robot.cantidad();\n  robot.compar(0, 1);\n}';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'ejecucion');
  assert.match(r.error!.mensaje, /no es una función/);
  assert.equal(r.error!.linea, 3);
});

test('un hueco sin completar muestra el error en su línea', () => {
  const codigo = 'function ordenar(robot) {\n  const n = robot.cantidad();\n  for (let j = 0; j < [A]; j++) {\n  }\n}';
  const r = ejecutarCodigo({ ...base, codigo });
  assert.equal(r.error?.tipo, 'ejecucion');
  assert.match(r.error!.mensaje, /A no está definido/);
  assert.equal(r.error!.linea, 3);
});

test('si no existe ordenar(robot) lo dice', () => {
  const r = ejecutarCodigo({ ...base, codigo: 'const x = 1;' });
  assert.match(r.error!.mensaje, /debe definir la función ordenar/);
});

test('las posiciones que no son enteros se mandan como vacías para que el servidor las rechace', () => {
  const r = ejecutarCodigo({ ...base, codigo: 'function ordenar(robot) { robot.comparar(0.5, 1); }' });
  assert.equal(r.error?.tipo, 'robot');
  assert.equal(JSON.parse(JSON.stringify(r.ordenes[0])).i, undefined);
});

test('merge sort con repisa auxiliar corre con las funciones permitidas', () => {
  const codigo = `function ordenar(robot) {
  robot.guardar(0, 0);
  robot.compararAux(0, 1);
  robot.devolver(0, 0);
}`;
  const r = ejecutarCodigo({ codigo, cajas: [3, 6], permitidas: ['cantidad', 'comparar', 'intercambiar', 'mover', 'guardar', 'devolver', 'compararAux'], bateria: 30 });
  assert.equal(r.error, null);
  assert.equal(r.ordenes.length, 3);
});

test('traducirError cambia los mensajes más comunes a español', () => {
  assert.match(traducirError('x is not defined'), /x no está definido/);
  assert.match(traducirError("Unexpected token '}'"), /símbolo inesperado/);
});
