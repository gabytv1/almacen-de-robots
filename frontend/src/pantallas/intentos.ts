import type { Contexto } from '../main.js';
import type { HistorialIntentos, IntentoResumen, ResultadoIntento } from '../tipos.js';
import { abrirModal, agregar, dos, estrellas, h, icono } from '../ui.js';

// César Balladares: reporte de intentos (lectura). Compara los intentos de un pedido con la
// referencia: movimientos, batería usada y estrellas.

const RESULTADO: Record<ResultadoIntento, [string, string, string]> = {
  entregado: ['Entregado', 'ok', 'circuloCheck'],
  incorrecto: ['Incorrecto', 'mal', 'alerta'],
  error: ['Error', 'mal', 'alerta'],
  sin_bateria: ['Sin batería', 'mal', 'rayo'],
  pendiente: ['Sin calificar', 'neutro', 'caja'],
};

export async function pantallaIntentos(ctx: Contexto, [idTexto]: string[]): Promise<void> {
  const { api, raiz } = ctx;
  const esDocente = api.usuarioActual()!.rol === 'docente';
  const { pedidos } = await api.listarPedidos();
  const accesibles = pedidos.filter((p) => p.estado !== 'bloqueado' || esDocente);
  const historiales = new Map<number, HistorialIntentos>();
  await Promise.all(accesibles.map(async (p) => historiales.set(p.id, await api.listarIntentos(p.id))));

  const conIntentos = accesibles.filter((p) => (historiales.get(p.id)?.intentos.length ?? 0) > 0);
  const elegido = idTexto ? Number(idTexto) : (conIntentos[conIntentos.length - 1] ?? accesibles[0])?.id;
  const pedido = pedidos.find((p) => p.id === elegido) ?? accesibles[0];
  const historial = historiales.get(pedido.id) ?? (await api.listarIntentos(pedido.id));
  const { intentos, resumen } = historial;

  const selector = h(
    'select',
    { id: 'pedido', onchange: (e: Event) => ctx.ir(`/intentos/${(e.target as HTMLSelectElement).value}`) },
    ...accesibles.map((p) => h('option', { value: p.id, selected: p.id === pedido.id }, `#${dos(p.numero)} · ${p.cliente}`)),
  );

  agregar(raiz, [
    h(
      'header',
      { class: 'encabezado' },
      h('div', null, h('p', { class: 'sobretitulo' }, 'Cada intento es un aprendizaje'), h('h1', { class: 'titulo' }, 'Mis intentos', h('span', { class: 'punto' }, '.')), h('p', { class: 'subtitulo' }, 'Compara tus soluciones y descubre dónde ahorrar energía.')),
      h('div', { class: 'campo en-linea' }, h('label', { for: 'pedido' }, 'Pedido'), selector),
    ),
    intentos.length === 0 ? vacio(pedido.id) : h('div', { class: 'pantalla-intentos' }, tabla(intentos, ctx), grafica(intentos, resumen)),
    intentos.length > 0 ? pie(resumen, pedido.id, intentos.some((i) => i.resultado === 'entregado')) : null,
  ]);

  function vacio(id: number): HTMLElement {
    return h('div', { class: 'tarjeta vacio' }, h('p', { class: 'vacio-titulo' }, 'Todavía no tienes intentos en este pedido'), h('p', { class: 'subtitulo' }, 'Cuando ejecutes tu código en el taller, cada intento aparecerá aquí.'), h('a', { class: 'boton primario', href: `#/taller/${id}` }, 'Ir al taller', icono('flecha', 16)));
  }
}

function tabla(intentos: IntentoResumen[], ctx: Contexto): HTMLElement {
  const fila = (i: IntentoResumen) => {
    const [texto, clase, ic] = RESULTADO[i.resultado];
    return h(
      'tr',
      null,
      h('td', null, h('button', { class: 'enlace-boton negrita', type: 'button', onclick: () => void verCodigo(i, ctx), title: 'Ver el código de este intento' }, `#${i.numero}`, icono('flecha', 13))),
      h('td', null, h('span', { class: `resultado-etiqueta ${clase}`, title: i.mensaje_error ?? '' }, icono(ic, 15), texto), i.mensaje_error ? h('small', { class: 'mensaje-fila' }, i.mensaje_error) : null),
      h('td', { class: 'num' }, i.comparaciones),
      h('td', { class: 'num' }, i.intercambios),
      h('td', { class: 'num' }, `${i.bateria_usada} / ${i.bateria_total}`),
      h('td', null, estrellas(i.estrellas, 3, 16)),
      h('td', { class: 'num' }, `${i.pistas_usadas}/3`),
    );
  };
  return h(
    'div',
    { class: 'tarjeta tabla-caja' },
    h(
      'table',
      { class: 'tabla' },
      h('thead', null, h('tr', null, ...['Intento', 'Resultado', 'Comparaciones', 'Intercambios', 'Batería usada', 'Estrellas', 'Pistas'].map((t, n) => h('th', { scope: 'col', class: [2, 3, 4, 6].includes(n) ? 'num' : '' }, t)))),
      h('tbody', null, ...intentos.map(fila)),
    ),
  );
}

function grafica(intentos: IntentoResumen[], resumen: HistorialIntentos['resumen']): HTMLElement {
  const total = Math.max(resumen.bateria_total, ...intentos.map((i) => i.bateria_usada), 1);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return h(
    'div',
    { class: 'tarjeta grafica' },
    h('header', { class: 'grafica-titulo' }, h('span', null, icono('rayo', 16), 'Batería usada por intento'), h('span', { class: 'mono suave' }, 'MENOS ES MEJOR')),
    h('p', { class: 'grafica-leyenda' }, h('span', { class: 'grafica-muestra' }), `Línea punteada: referencia con ${resumen.referencia_ordenes} órdenes`),
    h(
      'div',
      { class: 'grafica-filas' },
      ...intentos.map((i) =>
        h(
          'div',
          { class: 'grafica-fila' },
          h('span', { class: 'grafica-nombre' }, `Intento ${i.numero}`),
          h('div', { class: 'grafica-pista' }, h('span', { class: `grafica-barra ${i.resultado === 'entregado' ? '' : 'apagada'}`, style: `width:${pct(i.bateria_usada)}` }), h('span', { class: 'grafica-marca', style: `left:${pct(resumen.referencia_ordenes)}` })),
          h('span', { class: 'grafica-valor' }, i.bateria_usada),
        ),
      ),
    ),
  );
}

function pie(resumen: HistorialIntentos['resumen'], id: number, hayEntregado: boolean): HTMLElement {
  return h(
    'footer',
    { class: 'pie-pantalla' },
    h(
      'p',
      { class: 'suave' },
      `${resumen.total_intentos} ${resumen.total_intentos === 1 ? 'intento' : 'intentos'}`,
      resumen.mejor_intento ? ` · mejor intento: #${resumen.mejor_intento}` : '',
      resumen.bateria_ahorrada > 0 ? ` · ahorraste ${resumen.bateria_ahorrada} de batería frente a tu intento más costoso` : '',
      '. Toca el número de un intento para ver su código.',
    ),
    h('div', { class: 'pie-botones' }, h('a', { class: 'boton', href: `#/taller/${id}` }, 'Ir al taller'), hayEntregado ? h('a', { class: 'boton', href: `#/carrera/${id}` }, 'Correr carrera', icono('flecha', 16)) : null),
  );
}

async function verCodigo(i: IntentoResumen, ctx: Contexto): Promise<void> {
  const { intento } = await ctx.api.verIntento(i.id);
  const lineas = intento.codigo.split('\n');
  abrirModal(
    h(
      'div',
      { class: 'codigo-modal' },
      h('p', { class: 'sobretitulo' }, `Intento #${intento.numero} · ${RESULTADO[intento.resultado][0]}`),
      h('h2', null, 'Código de este intento'),
      h('pre', { class: 'codigo' }, ...lineas.map((l, n) => h('code', { class: 'linea' }, h('span', { class: 'n' }, n + 1), l || ' '))),
      intento.mensaje_error ? h('p', { class: 'aviso error' }, intento.mensaje_error) : null,
    ),
  );
}
