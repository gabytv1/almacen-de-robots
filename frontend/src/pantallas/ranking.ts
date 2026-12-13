import type { Contexto } from '../main.js';
import type { FilaRanking } from '../tipos.js';
import { dos, estrella, h, icono } from '../ui.js';

// Elkin Salazar: ranking global y por pedido (lectura).
// Orden: más estrellas y, en empate, menos batería usada; en empate total gana quien lo logró primero.
export async function pantallaRanking(ctx: Contexto): Promise<void> {
  const { api, raiz } = ctx;
  const { pedidos } = await api.listarPedidos();
  let alcance: 'global' | 'pedido' = 'global';
  let pedidoId = pedidos[0].id;

  const cuerpo = h('div', { class: 'ranking-cuerpo' });
  const pestanaGlobal = h('button', { type: 'button', role: 'tab', class: 'pestana activa', onclick: () => elegir('global') }, 'Global');
  const pestanaPedido = h('button', { type: 'button', role: 'tab', class: 'pestana', onclick: () => elegir('pedido') }, 'Por pedido');

  const selector = h(
    'select',
    {
      id: 'ranking-pedido',
      'aria-label': 'Pedido',
      onchange: (e: Event) => {
        pedidoId = Number((e.target as HTMLSelectElement).value);
        void pintar();
      },
    },
    ...pedidos.map((p) => h('option', { value: p.id }, `#${dos(p.numero)} · ${p.cliente}`)),
  );
  const filtro = h('div', { class: 'campo en-linea', hidden: true }, h('label', { for: 'ranking-pedido' }, 'Pedido'), selector);

  function elegir(nuevo: 'global' | 'pedido'): void {
    alcance = nuevo;
    pestanaGlobal.classList.toggle('activa', nuevo === 'global');
    pestanaPedido.classList.toggle('activa', nuevo === 'pedido');
    pestanaGlobal.setAttribute('aria-selected', String(nuevo === 'global'));
    pestanaPedido.setAttribute('aria-selected', String(nuevo === 'pedido'));
    filtro.hidden = nuevo !== 'pedido';
    void pintar();
  }

  async function pintar(): Promise<void> {
    const r = await api.ranking(alcance, alcance === 'pedido' ? pedidoId : undefined);
    cuerpo.textContent = '';
    if (r.ranking.length === 0) {
      cuerpo.appendChild(h('div', { class: 'tarjeta vacio' }, h('p', { class: 'vacio-titulo' }, 'Todavía nadie entregó este pedido'), h('p', { class: 'subtitulo' }, 'Sé el primero en conseguir estrellas.')));
      return;
    }
    if (r.ranking.length >= 3) cuerpo.appendChild(podio(r.ranking));
    cuerpo.appendChild(tabla(r.ranking, alcance));
    cuerpo.appendChild(h('p', { class: 'nota' }, 'Orden: más estrellas y, en empate, menos batería usada. En empate total gana quien lo logró primero. ', r.tu_posicion ? `Vas en el puesto ${r.tu_posicion}.` : 'Aún no apareces en esta lista.'));
  }

  raiz.append(
    h('header', { class: 'encabezado' }, h('div', null, h('p', { class: 'sobretitulo' }, 'El equipo del almacén'), h('h1', { class: 'titulo' }, 'Ranking', h('span', { class: 'punto' }, '.')), h('p', { class: 'subtitulo' }, 'Más estrellas. Menos batería. Mejor código.')), h('span', { class: 'suave' }, api.modo === 'simulada' ? 'Clasificación de ejemplo' : 'Clasificación del backend')),
    h('div', { class: 'pestanas linea', role: 'tablist' }, pestanaGlobal, pestanaPedido, filtro),
    cuerpo,
  );
  await pintar();
}

function podio(filas: FilaRanking[]): HTMLElement {
  const lugar = (f: FilaRanking, clase: string) =>
    h(
      'div',
      { class: `podio-item ${clase} ${f.tu ? 'tu' : ''}` },
      h('p', { class: 'podio-puesto' }, icono('copa', 16), f.posicion),
      h('strong', null, f.jugador, f.tu ? ' (tú)' : ''),
      h('p', { class: 'podio-estrellas' }, estrella(true, 14), `${f.estrellas} estrellas`),
      h('small', null, `${f.bateria_usada} de batería usada`),
    );
  return h('div', { class: 'podio' }, lugar(filas[1], 'segundo'), lugar(filas[0], 'primero'), lugar(filas[2], 'tercero'));
}

function tabla(filas: FilaRanking[], alcance: 'global' | 'pedido'): HTMLElement {
  const titulos = ['Posición', 'Jugador', 'Estrellas', ...(alcance === 'global' ? ['Pedidos'] : []), 'Batería usada'];
  return h(
    'div',
    { class: 'tarjeta tabla-caja' },
    h(
      'table',
      { class: 'tabla ranking' },
      h('thead', null, h('tr', null, ...titulos.map((t) => h('th', { scope: 'col' }, t)))),
      h(
        'tbody',
        null,
        ...filas.map((f) =>
          h(
            'tr',
            { class: f.tu ? 'tu' : '' },
            h('td', { class: 'mono' }, dos(f.posicion)),
            h('td', null, h('strong', null, f.jugador, f.tu ? ' (tú)' : '')),
            h('td', null, h('span', { class: 'estrellas-fila' }, estrella(true, 15), f.estrellas)),
            alcance === 'global' ? h('td', { class: 'num' }, f.pedidos ?? 0) : null,
            h('td', { class: 'num' }, f.bateria_usada),
          ),
        ),
      ),
    ),
  );
}
