import type { PedidoDetalle, RespuestaCalificacion } from '../tipos.js';
import { abrirModal, estrella, h, icono } from '../ui.js';

// Elkin Salazar: ventana de resultado al calificar (estrellas, batería sobrante y progreso).
export function mostrarResultado(
  pedido: PedidoDetalle,
  nota: RespuestaCalificacion,
  ir: (ruta: string) => void,
  alCerrar: () => void,
): { cerrar(): void } {
  const { intento, casos, progreso } = nota;
  const entregado = intento.resultado === 'entregado';
  const fallidos = casos.filter((c) => !c.paso).length;
  const siguiente = progreso.siguiente_pedido;

  const titulos: Record<number, [string, string]> = {
    3: ['¡Buen trabajo, colega!', 'Pedido entregado sin gastar un movimiento de más.'],
    2: ['¡Muy bien, colega!', 'Pedido entregado. Todavía se puede ahorrar algo de batería.'],
    1: ['Pedido entregado', 'Funciona, pero gastaste mucha batería. ¿Puedes hacerlo con menos órdenes?'],
  };
  const [titulo, detalle] = entregado
    ? titulos[intento.estrellas] ?? titulos[1]
    : ['Casi lo logras', `Tu código falló en ${fallidos} ${fallidos === 1 ? 'caso' : 'casos'} de prueba. Revisa la pestaña Pruebas y los tips.`];

  const estrellasEl = h('div', { class: 'resultado-estrellas', role: 'img', 'aria-label': `${intento.estrellas} de 3 estrellas` });
  for (let n = 1; n <= 3; n++) estrellasEl.appendChild(estrella(n <= intento.estrellas, n === 2 ? 46 : 38));

  let modal: { cerrar(): void };
  const cerrarYIr = (ruta: string) => () => {
    modal.cerrar();
    ir(ruta);
  };

  const contenido = h(
    'div',
    { class: 'resultado' },
    h('button', { class: 'modal-x', type: 'button', 'aria-label': 'Cerrar', onclick: () => modal.cerrar() }, icono('cerrar', 18)),
    h('p', { class: 'sobretitulo centrado' }, `Pedido #${String(pedido.numero).padStart(2, '0')} · ${entregado ? 'Entrega completada' : 'Entrega incompleta'}`),
    estrellasEl,
    h('h2', { class: 'resultado-titulo' }, titulo),
    h('p', { class: 'subtitulo centrado' }, detalle),
    h(
      'div',
      { class: 'resultado-datos' },
      dato(intento.bateria_usada, 'Órdenes usadas'),
      dato(`${intento.bateria_sobrante}`, `Batería sobrante`, `/${pedido.bateria}`),
      dato(`${casos.filter((c) => c.paso).length}`, 'Pruebas pasadas', `/${casos.length}`),
    ),
    h('p', { class: 'resultado-linea' }, icono('velocidad', 15), `Referencia: ${intento.referencia_ordenes} órdenes`),
    h('p', { class: 'resultado-linea' }, icono('bombilla', 15), `Pistas usadas: ${intento.pistas_usadas}/3`),
    entregado
      ? h('p', { class: 'resultado-linea ok' }, icono('circuloCheck', 15), `Progreso guardado · ${progreso.estrellas_totales} de ${progreso.estrellas_maximas} estrellas`)
      : h('p', { class: 'resultado-linea mal' }, icono('alerta', 15), `Intento #${intento.numero} guardado, sin estrellas`),
    entregado && siguiente && siguiente !== pedido.numero ? h('p', { class: 'resultado-linea' }, icono('candado', 15), `Pedido #${String(siguiente).padStart(2, '0')} disponible`) : null,
    entregado
      ? h('button', { class: 'boton primario ancho', type: 'button', onclick: cerrarYIr(`/carrera/${pedido.id}`) }, 'Correr carrera', icono('flecha', 16))
      : h('button', { class: 'boton primario ancho', type: 'button', onclick: () => modal.cerrar() }, 'Seguir intentando', icono('flecha', 16)),
    h(
      'div',
      { class: 'resultado-botones' },
      h('button', { class: 'boton', type: 'button', onclick: cerrarYIr(`/intentos/${pedido.id}`) }, 'Ver mis intentos'),
      h('button', { class: 'boton', type: 'button', onclick: cerrarYIr('/pedidos') }, 'Volver a pedidos'),
    ),
  );

  modal = abrirModal(contenido, alCerrar);
  return modal;
}

function dato(valor: string | number, etiqueta: string, sufijo = ''): HTMLElement {
  return h('div', { class: 'dato' }, h('strong', null, valor, sufijo ? h('small', null, sufijo) : null), h('span', null, etiqueta));
}
