import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiReal, ApiSimulada } from '../src/api/index.js';
import { ErrorApi, type Orden } from '../src/tipos.js';
import { cajasDelCaso } from '../src/motor/casos.js';
import { ejecutarCodigo } from '../src/juego/ejecutor.js';
import { generarReferencia } from '../src/motor/referencia.js';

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

// Corre el código del jugador en los 5 casos especiales, como hace el taller
async function casosDe(api: ApiSimulada, pedidoId: number, codigo: string) {
  const { pedido } = await api.obtenerPedido(pedidoId);
  const permitidas = pedido.funciones_permitidas;
  return pedido.casos
    .filter((c) => c.tipo !== 'principal')
    .map((c) => ({
      caso_id: c.id,
      ordenes: ejecutarCodigo({ codigo, cajas: cajasDelCaso(c.tipo, pedido.cajas), permitidas, bateria: Infinity }).ordenes,
    }));
}

async function entregar(api: ApiSimulada, pedidoId: number, codigo: string) {
  const { pedido } = await api.obtenerPedido(pedidoId);
  const corrida = ejecutarCodigo({ codigo, cajas: pedido.cajas, permitidas: pedido.funciones_permitidas, bateria: pedido.bateria });
  const { intento } = await api.crearIntento(pedidoId, { codigo, ordenes: corrida.ordenes });
  const nota = await api.calificar(intento.id, await casosDe(api, pedidoId, codigo));
  return { intento, nota };
}

async function esperaError(promesa: Promise<unknown>, estado: number, texto?: RegExp) {
  await assert.rejects(promesa, (e: unknown) => {
    assert.ok(e instanceof ErrorApi);
    assert.equal(e.estado, estado);
    if (texto) assert.match(e.message, texto);
    return true;
  });
}

test('sin ingresar, la API responde 401', async () => {
  await esperaError(new ApiSimulada().listarPedidos(), 401);
});

test('ingresar crea al jugador y la clave de docente se valida', async () => {
  const api = new ApiSimulada();
  const r = await api.ingresar('ana_dev');
  assert.equal(r.creado, true);
  assert.equal(r.rol, 'jugador');
  assert.equal((await api.ingresar('ana_dev')).creado, false);
  await esperaError(api.ingresar('profe_lp', 'mala'), 403, /clave/);
  assert.equal((await api.ingresar('profe_lp', 'docente2026')).rol, 'docente');
  await esperaError(api.ingresar('ab'), 422);
});

test('al empezar solo está disponible el pedido 1 y el resto bloqueado', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { pedidos, estrellas_maximas } = await api.listarPedidos();
  assert.equal(pedidos.length, 6);
  assert.equal(estrellas_maximas, 18);
  assert.deepEqual(pedidos.map((p) => p.estado), ['disponible', 'bloqueado', 'bloqueado', 'bloqueado', 'bloqueado', 'bloqueado']);
  await esperaError(api.obtenerPedido(2), 403, /bloqueado/);
});

test('entregar el pedido 1 da estrellas, guarda el progreso y desbloquea el siguiente', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { intento, nota } = await entregar(api, 1, BURBUJA);
  assert.equal(intento.resultado, 'pendiente');
  assert.equal(nota.intento.resultado, 'entregado');
  assert.equal(nota.intento.estrellas, 3);
  assert.equal(nota.casos.length, 6);
  assert.ok(nota.casos.every((c) => c.paso));
  assert.equal(nota.progreso.niveles_superados, 1);
  assert.equal(nota.progreso.siguiente_pedido, 2);
  assert.deepEqual(nota.progreso.algoritmos_desbloqueados, ['burbuja']);
  const { pedidos } = await api.listarPedidos();
  assert.equal(pedidos[1].estado, 'disponible');
});

test('un intento no se puede calificar dos veces', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { intento } = await entregar(api, 1, BURBUJA);
  await esperaError(api.calificar(intento.id, await casosDe(api, 1, BURBUJA)), 409, /no se puede calificar/);
});

test('si falta algún caso especial, la calificación responde 422', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { pedido } = await api.obtenerPedido(1);
  const corrida = ejecutarCodigo({ codigo: BURBUJA, cajas: pedido.cajas, permitidas: pedido.funciones_permitidas, bateria: pedido.bateria });
  const { intento } = await api.crearIntento(1, { codigo: BURBUJA, ordenes: corrida.ordenes });
  await esperaError(api.calificar(intento.id, []), 422, /Faltan casos/);
});

test('un código que falla en un caso límite queda incorrecto, sin estrellas, y muestra el tip', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  // Revisa la posición n (se sale del arreglo cuando hay una sola caja)
  const fragil = BURBUJA.replace('const n = robot.cantidad();', 'const n = robot.cantidad();\n  robot.comparar(0, 1);');
  const { nota } = await entregar(api, 1, fragil);
  assert.equal(nota.intento.resultado, 'incorrecto');
  assert.equal(nota.intento.estrellas, 0);
  const fallido = nota.casos.find((c) => !c.paso)!;
  const tip = await api.obtenerTip(1, fallido.caso_id);
  assert.ok(tip.tip.length > 0);
  const ok = nota.casos.find((c) => c.paso)!;
  await esperaError(api.obtenerTip(1, ok.caso_id), 403, /último intento falla/);
  const { pedidos } = await api.listarPedidos();
  assert.equal(pedidos[1].estado, 'bloqueado');
});

test('un intento con error de índice se guarda como error y no se califica', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const codigo = 'function ordenar(robot) {\n  robot.comparar(0, 9);\n}';
  const corrida = ejecutarCodigo({ codigo, cajas: [4, 2, 5, 1, 3], permitidas: ['cantidad', 'comparar', 'intercambiar'], bateria: 24 });
  const { intento } = await api.crearIntento(1, { codigo, ordenes: corrida.ordenes, error: corrida.error?.mensaje });
  assert.equal(intento.resultado, 'error');
  assert.match(intento.mensaje_error!, /Orden 1: error de índice/);
  await esperaError(api.calificar(intento.id, []), 409);
});

test('si el robot se queda sin batería el intento queda como sin_bateria y guarda lo ejecutado', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { pedido } = await api.obtenerPedido(1);
  const bucle = 'function ordenar(robot) { while (true) { robot.comparar(0, 1); } }';
  const corrida = ejecutarCodigo({ codigo: bucle, cajas: pedido.cajas, permitidas: pedido.funciones_permitidas, bateria: pedido.bateria });
  const { intento } = await api.crearIntento(1, { codigo: bucle, ordenes: corrida.ordenes });
  assert.equal(intento.resultado, 'sin_bateria');
  assert.equal(intento.bateria_usada, pedido.bateria);
});

test('el error que detecta el navegador (por ejemplo de sintaxis) se guarda como error', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const { intento } = await api.crearIntento(1, { codigo: 'function ordenar(robot) {', ordenes: [], error: 'Error de sintaxis' });
  assert.equal(intento.resultado, 'error');
  assert.equal(intento.mensaje_error, 'Error de sintaxis');
});

test('las órdenes con datos que no son enteros se rechazan con 422', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  await esperaError(api.crearIntento(1, { codigo: 'x', ordenes: [{ op: 'comparar', i: 0.5, j: 1 }] }), 422);
  await esperaError(api.crearIntento(1, { codigo: 'x', ordenes: [{ op: 'saltar' } as unknown as Orden] }), 422);
});

test('las pistas salen una por una y la tercera pide confirmación y limita a 2 estrellas', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  assert.equal((await api.pedirPista(1)).pista.orden, 1);
  assert.equal((await api.pedirPista(1)).pistas_usadas, 2);
  await assert.rejects(api.pedirPista(1), (e: unknown) => e instanceof ErrorApi && e.estado === 409 && e.datos.requiere_confirmacion === true);
  const tercera = await api.pedirPista(1, true);
  assert.equal(tercera.maximo_estrellas, 2);
  await esperaError(api.pedirPista(1, true), 409, /3 pistas/);
  assert.equal((await api.listarPistas(1)).pistas.length, 3);

  const { nota } = await entregar(api, 1, BURBUJA);
  assert.equal(nota.intento.estrellas, 2);
  assert.equal(nota.intento.pistas_usadas, 3);
});

test('el reporte de intentos resume los intentos del jugador', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const lento = BURBUJA.replace('j < n - 1 - i', 'j < n - 1');
  await entregar(api, 1, lento);
  await entregar(api, 1, BURBUJA);
  const h = await api.listarIntentos(1);
  assert.equal(h.intentos.length, 2);
  assert.deepEqual(h.intentos.map((i) => i.numero), [1, 2]);
  assert.equal(h.resumen.total_intentos, 2);
  assert.equal(h.resumen.referencia_ordenes, 16);
  assert.equal(h.resumen.mejor_intento, 2);
  assert.ok(h.resumen.bateria_ahorrada > 0);
  assert.match((await api.verIntento(h.intentos[0].id)).intento.codigo, /function ordenar/);
});

test('el ranking ordena por estrellas, luego batería y devuelve tu posición', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  await entregar(api, 1, BURBUJA);
  const r = await api.ranking('global');
  assert.equal(r.ranking[0].jugador, 'mari_dev');
  for (let i = 1; i < r.ranking.length; i++) {
    const a = r.ranking[i - 1];
    const b = r.ranking[i];
    assert.ok(a.estrellas > b.estrellas || (a.estrellas === b.estrellas && a.bateria_usada <= b.bateria_usada));
  }
  assert.equal(r.ranking.find((f) => f.tu)?.jugador, 'ana_dev');
  assert.equal(r.tu_posicion, r.ranking.findIndex((f) => f.tu) + 1);

  const p = await api.ranking('pedido', 1);
  assert.equal(p.pedido, 1);
  assert.equal(p.ranking.length, 6);
  assert.equal(p.ranking[0].estrellas, 3);
  await esperaError(api.ranking('pedido'), 422);
});

test('la carrera exige haber entregado y compara turno por turno con la referencia', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  await esperaError(api.carrera(1), 403, /Supera este pedido/);
  await entregar(api, 1, BURBUJA);
  const c = await api.carrera(1);
  assert.equal(c.referencia.total, 16);
  assert.equal(c.jugador.total, 16);
  assert.equal(c.resultado.ganador, 'empate');
  assert.equal(c.turnos, 16);
  assert.deepEqual(c.referencia.ordenes, generarReferencia('burbuja', [4, 2, 5, 1, 3]));

  await entregar(api, 1, BURBUJA.replace('j < n - 1 - i', 'j < n - 1'));
  const lento = await api.carrera(1, 2);
  assert.equal(lento.resultado.ganador, 'referencia');
  assert.match(lento.resultado.mensaje, /Ganó la referencia por \d+ turnos?/);
});

test('solo un docente registra pedidos y se validan las reglas', async () => {
  const api = new ApiSimulada();
  await api.ingresar('ana_dev');
  const nuevo = {
    cliente: 'Doña Inés', oficio: 'Papelería', historia: 'Ordena mis cuadernos.', mision: 'Ordena de menor a mayor.',
    etapa: 'aprendiz' as const, algoritmo: 'burbuja' as const, codigo_inicial: 'function ordenar(robot) {\n}',
    funciones_permitidas: ['cantidad', 'comparar', 'intercambiar'], cajas: [3, 1, 2], pistas: ['a', 'b', 'c'],
  };
  await esperaError(api.registrarPedido(nuevo), 403);

  await api.ingresar('profe_lp', 'docente2026');
  const faltaFuncion = { ...nuevo, algoritmo: 'merge' as const };
  await esperaError(api.registrarPedido(faltaFuncion), 422, /Faltan funciones/);
  await esperaError(api.registrarPedido({ ...nuevo, bateria: 2 }), 422, /batería/);
  await esperaError(api.registrarPedido({ ...nuevo, cliente: '' }), 422);

  const { pedido } = await api.registrarPedido(nuevo);
  assert.equal(pedido.numero, 7);
  assert.equal(pedido.bateria, Math.ceil(pedido.referencia_ordenes! * 1.5));
  assert.equal(pedido.casos.length, 6);
  assert.equal(Object.keys(pedido.pistas!).length, 3);
  assert.equal((await api.listarPedidos()).pedidos.length, 7);

  // El jugador no ve la referencia ni los tips
  await api.ingresar('ana_dev');
  assert.equal((await api.listarPedidos()).pedidos[6].estado, 'bloqueado');
});

test('los datos de ejemplo se guardan en el almacenamiento y se recuperan', async () => {
  const guardado = new Map<string, string>();
  const almacen = { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) };
  const uno = new ApiSimulada(almacen);
  await uno.ingresar('ana_dev');
  await entregar(uno, 1, BURBUJA);

  const dos = new ApiSimulada(almacen);
  dos.restaurar({ nombre: 'ana_dev', rol: 'jugador' });
  assert.equal((await dos.listarPedidos()).estrellas_totales, 3);
});

test('ApiReal manda el encabezado X-Usuario y las rutas del backend', async () => {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const falsa = async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    const cuerpo = url.endsWith('/ingresar') ? { usuario: { nombre: 'ana_dev', rol: 'jugador' }, creado: true } : { message: 'Si ves esta pista, podrás ganar máximo 2 estrellas.', requiere_confirmacion: true };
    return new Response(JSON.stringify(cuerpo), { status: url.endsWith('/ingresar') ? 201 : 409 });
  };
  const api = new ApiReal('http://127.0.0.1:8000/', falsa);
  await api.ingresar('ana_dev');
  await assert.rejects(api.pedirPista(3), (e: unknown) => e instanceof ErrorApi && e.estado === 409 && e.datos.requiere_confirmacion === true);
  await assert.rejects(api.carrera(2, 7));

  assert.equal(llamadas[0].url, 'http://127.0.0.1:8000/api/ingresar');
  assert.equal(llamadas[1].url, 'http://127.0.0.1:8000/api/pedidos/3/pistas/siguiente');
  assert.equal((llamadas[1].init.headers as Record<string, string>)['X-Usuario'], 'ana_dev');
  assert.equal(llamadas[2].url, 'http://127.0.0.1:8000/api/pedidos/2/carrera?intento=7');
});
