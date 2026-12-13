import type { Contexto } from '../main.js';
import { AlmacenCanvas } from '../juego/almacenCanvas.js';
import { describirOrden } from '../motor/simulador.js';
import { ErrorApi, type Orden, type RespuestaCarrera } from '../tipos.js';
import { dos, h, icono } from '../ui.js';

const MS_POR_TURNO = 480;

// Elkin Salazar: carrera contra el robot de referencia (lectura). Dos robots en paralelo,
// una orden por turno, con la misma entrega.
export async function pantallaCarrera(ctx: Contexto, [idTexto]: string[]): Promise<() => void> {
  const { api, raiz } = ctx;
  const pedidoId = Number(idTexto);

  let carrera: RespuestaCarrera;
  try {
    carrera = await api.carrera(pedidoId);
  } catch (e) {
    if (e instanceof ErrorApi && e.estado === 403) {
      raiz.appendChild(
        h(
          'div',
          { class: 'tarjeta vacio' },
          h('p', { class: 'sobretitulo' }, 'Carrera de robots'),
          h('p', { class: 'vacio-titulo' }, 'Primero entrega este pedido'),
          h('p', { class: 'subtitulo' }, e.message),
          h('a', { class: 'boton primario', href: `#/taller/${pedidoId}` }, 'Ir al taller', icono('flecha', 16)),
        ),
      );
      return () => undefined;
    }
    throw e;
  }

  const { pedido } = await api.obtenerPedido(pedidoId);
  const usaAuxiliar = pedido.funciones_permitidas.includes('guardar');
  const total = carrera.turnos;
  const yo = carrera.jugador.ordenes;
  const ref = carrera.referencia.ordenes;

  let turno = 0;
  let corriendo = false;
  let pausa = false;
  let generacion = 0;

  const robots = [
    { clase: 'tuyo', titulo: 'Tu robot', ordenes: yo, paleta: 'ambar' as const },
    { clase: 'referencia', titulo: 'Robot de referencia', ordenes: ref, paleta: 'azul' as const },
  ].map((r) => {
    const canvas = h('canvas', { class: 'almacen-canvas', role: 'img', 'aria-label': r.titulo });
    const almacen = new AlmacenCanvas(canvas, carrera.cajas, { paleta: r.paleta, conAuxiliar: usaAuxiliar });
    const bateriaTexto = h('strong');
    const relleno = h('span');
    const accion = h('span', { class: 'carrera-accion' }, 'Listo para correr');
    const contadorOrdenes = h('span', { class: 'mono' });
    const tarjeta = h(
      'article',
      { class: `tarjeta robot-carrera ${r.clase}` },
      h('header', { class: 'robot-carrera-cabecera' }, h('span', null, icono('rayo', 16), r.titulo)),
      h('div', { class: 'robot-carrera-cuerpo' }, h('div', { class: 'bateria-fila' }, h('span', null, icono('rayo', 14), 'Batería'), h('span', null, bateriaTexto, ` / ${pedido.bateria}`)), h('div', { class: 'barra-llena fina' }, relleno), h('div', { class: 'lienzo' }, canvas)),
      h('footer', { class: 'robot-carrera-pie' }, accion, contadorOrdenes),
    );
    return { ...r, canvas, almacen, bateriaTexto, relleno, accion, contadorOrdenes, tarjeta, hechas: 0 };
  });

  const contadorTurno = h('strong');
  const banner = h('div', { class: 'aviso info', role: 'status' }, icono('alerta', 16), 'Cada comparación o intercambio consume un turno y un segmento de batería.');
  const btnIniciar = h('button', { class: 'boton primario', type: 'button', onclick: () => void correr() }, icono('jugar', 16), 'Iniciar');
  const btnPausa = h('button', { class: 'boton', type: 'button', onclick: () => (pausa = true) }, icono('pausa', 16), 'Pausa');
  const btnRepetir = h('button', { class: 'boton', type: 'button', onclick: repetir }, icono('reiniciar', 16), 'Repetir');

  function pintar(): void {
    contadorTurno.textContent = String(turno);
    for (const r of robots) {
      r.bateriaTexto.textContent = String(Math.max(pedido.bateria - r.hechas, 0));
      r.relleno.style.width = `${(Math.max(pedido.bateria - r.hechas, 0) / pedido.bateria) * 100}%`;
      r.contadorOrdenes.textContent = `${r.hechas} ${r.hechas === 1 ? 'orden' : 'órdenes'}`;
    }
    btnIniciar.disabled = corriendo || turno >= total;
    btnPausa.disabled = !corriendo;
  }

  async function correr(): Promise<void> {
    if (corriendo || turno >= total) return;
    corriendo = true;
    pausa = false;
    const mia = generacion;
    banner.className = 'aviso info';
    pintar();

    while (turno < total && !pausa && mia === generacion) {
      const t = turno;
      await Promise.all(
        robots.map(async (r) => {
          const orden: Orden | undefined = r.ordenes[t];
          if (!orden) return;
          r.accion.textContent = describirOrden(orden, r.almacen.cajasEnRepisa);
          await r.almacen.animar(orden, MS_POR_TURNO);
          if (mia === generacion) r.hechas = t + 1;
        }),
      );
      if (mia !== generacion) return;
      turno++;
      for (const r of robots) {
        if (r.hechas >= r.ordenes.length && r.hechas > 0) {
          r.almacen.marcarListas(true);
          r.almacen.decir('¡Listo!');
          r.accion.textContent = 'Entrega terminada';
        }
      }
      pintar();
    }

    corriendo = false;
    if (turno >= total) terminar();
    pintar();
  }

  function terminar(): void {
    const { ganador, mensaje } = carrera.resultado;
    banner.className = `aviso ${ganador === 'jugador' ? 'ok' : ganador === 'empate' ? 'info' : 'error'}`;
    banner.textContent = '';
    banner.append(icono(ganador === 'jugador' ? 'copa' : 'alerta', 16), h('strong', null, ganador === 'jugador' ? `¡${mensaje}!` : mensaje), ganador === 'referencia' ? ' Prueba a guardar órdenes: menos comparaciones o intercambios significan menos turnos.' : '');
  }

  function repetir(): void {
    generacion++;
    corriendo = false;
    pausa = false;
    turno = 0;
    for (const r of robots) {
      r.hechas = 0;
      r.almacen.reiniciar(carrera.cajas);
      r.accion.textContent = 'Listo para correr';
    }
    banner.className = 'aviso info';
    banner.textContent = '';
    banner.append(icono('alerta', 16), 'Cada comparación o intercambio consume un turno y un segmento de batería.');
    pintar();
  }

  raiz.append(
    h(
      'header',
      { class: 'encabezado' },
      h('div', null, h('p', { class: 'sobretitulo' }, `Pedido #${dos(carrera.pedido.numero)} · una orden por turno`), h('h1', { class: 'titulo' }, 'Carrera de robots', h('span', { class: 'punto' }, '.')), h('p', { class: 'subtitulo' }, 'La misma entrega. Dos maneras de llegar.')),
      h('div', { class: 'turno' }, 'Turno ', contadorTurno, h('small', null, ` de ${total}`)),
    ),
    h('div', { class: 'carrera-grid' }, ...robots.map((r) => r.tarjeta)),
    h('div', { class: 'carrera-controles' }, h('div', { class: 'controles-botones' }, btnIniciar, btnPausa, btnRepetir), h('a', { class: 'boton', href: `#/taller/${pedidoId}` }, 'Mejorar mi código', icono('flecha', 16))),
    banner,
  );
  pintar();

  return () => {
    generacion++;
    corriendo = false;
  };
}
