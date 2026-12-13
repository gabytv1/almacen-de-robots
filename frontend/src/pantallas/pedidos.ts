import type { Contexto } from '../main.js';
import type { Algoritmo, PedidoResumen } from '../tipos.js';
import { ALGORITMO, ETAPA, agregar, dos, estrellas, h, icono } from '../ui.js';

// Fátima Torres: consultar los pedidos (lectura). Muestra la ruta de aprendizaje por algoritmo
// con el estado de cada pedido: completado, disponible o bloqueado.

const SUBTITULO: Record<Algoritmo, string> = {
  burbuja: 'Compara e intercambia',
  insercion: 'Encuentra su lugar',
  merge: 'Divide y combina',
};

function animo(total: number, maximo: number): string {
  const parte = maximo === 0 ? 0 : total / maximo;
  if (total === 0) return 'Empieza por el primer pedido.';
  if (parte >= 1) return 'Almacén perfecto. ¡Felicidades!';
  if (parte >= 0.6) return 'Casi lo logras. Sigue así.';
  return 'Vas por buen camino. Sigue así.';
}

export async function pantallaPedidos(ctx: Contexto): Promise<void> {
  const { api, raiz } = ctx;
  const sesion = api.usuarioActual()!;
  const esDocente = sesion.rol === 'docente';
  const datos = await api.listarPedidos();
  const algoritmos: Algoritmo[] = ['burbuja', 'insercion', 'merge'];

  const porNumero = new Map(datos.pedidos.map((p) => [p.numero, p]));
  const anterior = (p: PedidoResumen) => datos.pedidos.find((x) => x.numero === p.numero - 1);

  const tarjeta = (p: PedidoResumen): HTMLElement => {
    const bloqueado = p.estado === 'bloqueado';
    const abrible = !bloqueado || esDocente;
    const etiquetaEstado =
      p.estado === 'completado'
        ? h('span', { class: 'estado ok' }, icono('circuloCheck', 14), 'Completado')
        : p.estado === 'disponible'
          ? h('span', { class: 'estado libre' }, h('span', { class: 'punto-estado' }), 'Disponible')
          : h('span', { class: 'estado cerrado' }, icono('candado', 14), 'Bloqueado');

    const pie =
      bloqueado && !esDocente
        ? h('span', { class: 'pedido-pie-texto' }, icono('candado', 13), `Completa el pedido de ${anterior(p)?.cliente ?? 'antes'}`)
        : h('span', { class: 'pedido-cta' }, p.estado === 'completado' ? 'Volver al pedido' : bloqueado ? 'Ver como docente' : 'Abrir pedido', icono('flecha', 14));

    const contenido = [
      h('div', { class: 'pedido-cabecera' }, h('span', { class: 'mono' }, `PEDIDO #${dos(p.numero)}`), h('span', { class: 'pildora' }, ETAPA[p.etapa]), etiquetaEstado),
      h('div', { class: 'pedido-cliente' }, h('span', { class: 'pedido-icono' }, icono(p.algoritmo === 'merge' && p.etapa === 'experto' ? 'ruta' : 'caja', 20)), h('div', null, h('strong', null, p.cliente), h('small', null, p.oficio))),
      h('p', { class: 'pedido-historia' }, bloqueado && !esDocente ? p.historia : `“${p.historia}”`),
      h('div', { class: 'pedido-pie' }, estrellas(p.estrellas, 3, 18), pie),
    ];

    return abrible
      ? h('a', { class: `pedido ${p.estado}`, href: `#/taller/${p.id}`, 'aria-label': `Pedido ${p.numero}, ${p.cliente}, ${p.estado}` }, ...contenido)
      : h('div', { class: `pedido ${p.estado}`, 'aria-disabled': 'true' }, ...contenido);
  };

  const columnas = algoritmos.map((alg, n) => {
    const lista = datos.pedidos.filter((p) => p.algoritmo === alg);
    const hechos = lista.filter((p) => p.estado === 'completado').length;
    const todoBloqueado = lista.length > 0 && lista.every((p) => p.estado === 'bloqueado');
    return h(
      'section',
      { class: 'columna' },
      h(
        'header',
        { class: 'columna-cabecera' },
        h('span', { class: `numero-alg ${hechos > 0 || !todoBloqueado ? 'activo' : ''}` }, dos(n + 1)),
        h('div', null, h('strong', null, ALGORITMO[alg]), h('small', null, SUBTITULO[alg])),
        todoBloqueado ? h('span', { class: 'chip-candado', title: 'Bloqueado' }, icono('candado', 14)) : h('span', { class: 'chip-hechos' }, icono('check', 13), `${hechos} de ${lista.length}`),
      ),
      ...lista.map(tarjeta),
    );
  });

  agregar(raiz, [
    h(
      'header',
      { class: 'encabezado' },
      h('div', null, h('p', { class: 'sobretitulo' }, 'Tu turno en el almacén'), h('h1', { class: 'titulo' }, 'Pedidos del día', h('span', { class: 'punto' }, '.')), h('p', { class: 'subtitulo' }, `Hola, ${sesion.nombre}. Hay cajas por ordenar y algo nuevo por aprender.`)),
      h('div', { class: 'encabezado-lado' }, h('span', { class: 'mono suave' }, 'TABLERO DE OPERACIONES'), h('span', { class: 'estado libre' }, h('span', { class: 'punto-estado' }), `${porNumero.size} pedidos · 3 algoritmos`)),
    ),
    h(
      'section',
      { class: 'tarjeta progreso' },
      h('div', { class: 'progreso-robot' }, icono('caja', 34)),
      h('div', { class: 'progreso-texto' }, h('p', { class: 'sobretitulo' }, 'Cada pedido cuenta'), h('h2', null, 'El orden empieza contigo.'), h('p', { class: 'subtitulo' }, 'Resuelve retos, cuida tu batería y consigue todas las estrellas.')),
      h(
        'div',
        { class: 'progreso-barra' },
        h('div', { class: 'progreso-numero' }, estrellas(1, 1, 22), h('strong', null, datos.estrellas_totales), ` de ${datos.estrellas_maximas} estrellas`),
        h('div', { class: 'barra-llena', role: 'progressbar', 'aria-valuenow': datos.estrellas_totales, 'aria-valuemin': 0, 'aria-valuemax': datos.estrellas_maximas }, h('span', { style: `width:${(datos.estrellas_totales / Math.max(datos.estrellas_maximas, 1)) * 100}%` })),
        h('small', null, animo(datos.estrellas_totales, datos.estrellas_maximas)),
      ),
    ),
    h('div', { class: 'seccion-titulo' }, h('h2', null, 'Tu ruta de aprendizaje', h('span', { class: 'mono suave' }, ` 01 – ${dos(datos.pedidos.length)}`)), h('span', { class: 'suave' }, icono('ruta', 14), ' Un pedido a la vez, un algoritmo más.')),
    esDocente ? h('p', { class: 'aviso info' }, 'Modo docente: puedes abrir cualquier pedido y ', h('a', { href: '#/registrar' }, 'registrar uno nuevo'), '.') : null,
    h('div', { class: 'ruta' }, ...columnas),
  ]);
}
