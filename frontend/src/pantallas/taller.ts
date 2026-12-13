import type { Contexto } from '../main.js';
import { EditorCodigo } from '../juego/editor.js';
import { AlmacenCanvas } from '../juego/almacenCanvas.js';
import { ejecutarEnWorker } from '../juego/clienteWorker.js';
import type { ResultadoEjecucion } from '../juego/ejecutor.js';
import { Reproductor } from '../juego/reproductor.js';
import { NOMBRE_CASO, cajasDelCaso } from '../motor/casos.js';
import { ErrorApi, type EnvioCaso, type IntentoResumen, type Orden, type ResultadoCaso } from '../tipos.js';
import { ALGORITMO, ETAPA, h, icono } from '../ui.js';
import { mostrarResultado } from './resultado.js';

// El taller junta las tres partes del juego:
//   César: editor, ejecución del código en un Web Worker con batería, errores con su línea y guardado del intento.
//   Fátima: misión, pistas y tips del pedido, y la animación del robot con Canvas.
//   Elkin: calificación con los casos de prueba y ventana de resultado.

const FUNCIONES: Record<string, [string, string]> = {
  cantidad: ['robot.cantidad()', 'Devuelve el número de cajas.'],
  comparar: ['robot.comparar(i, j)', 'Positivo si la caja i es mayor que la caja j.'],
  intercambiar: ['robot.intercambiar(i, j)', 'Intercambia las cajas en esas posiciones.'],
  mover: ['robot.mover(origen, destino)', 'Mueve una caja a otra posición vacía de la repisa principal.'],
  guardar: ['robot.guardar(i, k)', 'Lleva la caja i al lugar k de la repisa auxiliar.'],
  devolver: ['robot.devolver(k, i)', 'Regresa la caja k de la repisa auxiliar a la posición i (debe estar vacía).'],
  compararAux: ['robot.compararAux(k, j)', 'Positivo si la caja k de la auxiliar es mayor que la caja j de la principal.'],
};

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export async function pantallaTaller(ctx: Contexto, [idTexto]: string[]): Promise<() => void> {
  const { api, raiz } = ctx;
  const pedidoId = Number(idTexto);
  const { pedido } = await api.obtenerPedido(pedidoId);
  const pistasIniciales = await api.listarPistas(pedidoId);
  // El docente puede ver un pedido bloqueado, pero solo jugarlo cuando ya esté disponible (igual que el backend)
  const estadoPedido = (await api.listarPedidos()).pedidos.find((p) => p.id === pedidoId)?.estado;
  const soloVista = estadoPedido === 'bloqueado';
  const usaAuxiliar = pedido.funciones_permitidas.includes('guardar');

  // ---------- estado de la pantalla ----------
  let pistasAbiertas = pistasIniciales.pistas;
  const resultadosCaso = new Map<number, ResultadoCaso>();
  const tips = new Map<number, string>();
  let pestana: 'mision' | 'pruebas' | 'pistas' = 'mision';
  let confirmandoPista = false;
  let ocupado = false; // compilando o calificando
  let corrida: { resultado: ResultadoEjecucion; animadas: number; intento: Promise<IntentoResumen> } | null = null;
  let lineasPorOrden: (number | null)[] = [];
  let comparaciones = 0;
  let intercambios = 0;
  let usadas = 0;

  // ---------- piezas ----------
  const editor = new EditorCodigo(pedido.codigo_inicial, () => {
    editor.marcarError(null);
  });
  const canvas = h('canvas', { class: 'almacen-canvas', role: 'img', 'aria-label': 'Almacén de robots' });
  const almacen = new AlmacenCanvas(canvas, pedido.cajas, { paleta: 'ambar', conAuxiliar: usaAuxiliar });

  const consola = h('p', { class: 'consola-texto', role: 'status' });
  const estadoRobot = (texto: string, tipo: 'normal' | 'error' | 'ok' = 'normal') => {
    consola.textContent = texto;
    consola.className = `consola-texto ${tipo}`;
  };

  const reproductor = new Reproductor(almacen, {
    alIniciarOrden: (indice) => editor.resaltarLinea(lineasPorOrden[indice] ?? null),
    alTerminarOrden: (indice, orden) => {
      usadas = indice + 1;
      if (orden.op === 'comparar' || orden.op === 'compararAux') comparaciones++;
      if (orden.op === 'intercambiar') intercambios++;
      pintarMarcador();
      estadoRobot(`Orden ${indice + 1} de ${corrida?.resultado.ordenes.length ?? 0} ejecutada.`);
    },
    alTerminar: () => void terminarRecorrido(),
  });

  // ---------- marcador y batería ----------
  const celdaBateria = h('div', { class: 'bateria-celdas', 'aria-hidden': 'true' });
  const bateriaNumero = h('strong');
  const valores = { comp: h('strong'), inter: h('strong'), orden: h('strong') };

  function pintarMarcador(): void {
    const restante = Math.max(pedido.bateria - usadas, 0);
    bateriaNumero.textContent = String(restante);
    const celdas = Math.min(pedido.bateria, 40);
    const llenas = Math.ceil((restante / pedido.bateria) * celdas);
    celdaBateria.textContent = '';
    for (let n = 0; n < celdas; n++) celdaBateria.appendChild(h('span', { class: n < llenas ? 'llena' : '' }));
    valores.comp.textContent = String(comparaciones).padStart(2, '0');
    valores.inter.textContent = String(intercambios).padStart(2, '0');
    valores.orden.textContent = String(usadas);
  }

  // ---------- panel izquierdo (Fátima) ----------
  const panelIzq = h('div', { class: 'panel-cuerpo' });
  const pestanas = (['mision', 'pruebas', 'pistas'] as const).map((clave) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'pestana',
        'data-pestana': clave,
        onclick: () => {
          pestana = clave;
          pintarIzquierda();
          panelIzq.scrollTop = 0;
        },
      },
      clave === 'mision' ? 'Misión' : clave === 'pruebas' ? 'Pruebas' : 'Pistas',
    ),
  );

  function pintarIzquierda(): void {
    pestanas.forEach((b) => {
      const activa = b.dataset.pestana === pestana;
      b.classList.toggle('activa', activa);
      b.setAttribute('aria-selected', String(activa));
    });
    panelIzq.textContent = '';
    if (pestana === 'mision') panelIzq.appendChild(vistaMision());
    else if (pestana === 'pruebas') panelIzq.appendChild(vistaPruebas());
    else panelIzq.appendChild(vistaPistas());
  }

  function vistaMision(): HTMLElement {
    return h(
      'div',
      { class: 'mision' },
      h('div', { class: 'cliente' }, h('span', { class: 'avatar' }, iniciales(pedido.cliente)), h('div', null, h('strong', null, pedido.cliente), h('small', null, pedido.oficio))),
      h('blockquote', null, `“${pedido.historia}”`),
      h('p', { class: 'sobretitulo' }, 'Tu objetivo'),
      h('p', { class: 'objetivo' }, pedido.mision),
      h('div', { class: 'funciones' }, h('h3', null, icono('consola', 16), 'Funciones disponibles'), ...pedido.funciones_permitidas.map(funcion)),
    );
  }

  function funcion(nombre: string): HTMLElement {
    const [firma, texto] = FUNCIONES[nombre] ?? [nombre, ''];
    return h(
      'div',
      { class: 'funcion' },
      h('code', null, firma),
      h('p', null, texto),
      h('button', { class: 'boton chico', type: 'button', onclick: () => editor.insertar(firma) }, 'Insertar', icono('flecha', 14)),
    );
  }

  function vistaPruebas(): HTMLElement {
    const lista = pedido.casos.map((caso) => {
      const r = resultadosCaso.get(caso.id);
      const estado = !r ? 'pendiente' : r.paso ? 'ok' : 'mal';
      return h(
        'li',
        { class: `caso ${estado}` },
        h('span', { class: 'caso-icono' }, icono(estado === 'ok' ? 'circuloCheck' : estado === 'mal' ? 'alerta' : 'caja', 16)),
        h('div', null, h('strong', null, NOMBRE_CASO[caso.tipo]), h('small', null, !r ? 'Sin probar' : r.paso ? 'Pasó' : (r.mensaje ?? 'No quedó ordenado')), tips.has(caso.id) ? h('p', { class: 'tip' }, icono('bombilla', 14), tips.get(caso.id)) : null),
        r && !r.paso && !tips.has(caso.id) ? h('button', { class: 'boton chico', type: 'button', onclick: () => void verTip(caso.id) }, 'Ver tip') : null,
      );
    });
    return h(
      'div',
      { class: 'pruebas' },
      h('p', { class: 'ayuda' }, 'Al entregar, tu código se prueba en 6 casos: el pedido y cinco casos límite (sin cajas, una caja, repetidas, ya ordenadas e inversas).'),
      h('ul', { class: 'casos' }, ...lista),
    );
  }

  async function verTip(casoId: number): Promise<void> {
    try {
      const r = await api.obtenerTip(pedidoId, casoId);
      tips.set(casoId, r.tip);
    } catch (e) {
      tips.set(casoId, e instanceof ErrorApi ? e.message : 'No se pudo cargar el tip.');
    }
    pintarIzquierda();
  }

  function vistaPistas(): HTMLElement {
    const siguiente = pistasAbiertas.length + 1;
    const abiertas = pistasAbiertas.map((p) => h('div', { class: 'pista abierta' }, h('strong', null, `Pista ${p.orden}`), h('p', null, p.texto)));
    const restantes: HTMLElement[] = [];
    for (let n = siguiente; n <= pedido.pistas_total; n++) {
      const esLaSiguiente = n === siguiente;
      restantes.push(
        h(
          'div',
          { class: 'pista cerrada' },
          h('strong', null, `Pista ${n}`),
          esLaSiguiente
            ? confirmandoPista && n === 3
              ? h(
                  'div',
                  { class: 'confirmar' },
                  h('p', null, 'Si abres la tercera pista, tu máximo será de 2 estrellas.'),
                  h('div', { class: 'confirmar-botones' }, h('button', { class: 'boton chico primario', type: 'button', onclick: () => void abrirPista(true) }, 'Abrirla igual'), h('button', { class: 'boton chico', type: 'button', onclick: () => ((confirmandoPista = false), pintarIzquierda()) }, 'Cancelar')),
                )
              : h('button', { class: 'boton ancho', type: 'button', onclick: () => (n === 3 ? ((confirmandoPista = true), pintarIzquierda(), (panelIzq.scrollTop = panelIzq.scrollHeight)) : void abrirPista(false)) }, 'Abrir pista')
            : h('small', null, 'Se abre después de la anterior'),
        ),
      );
    }
    return h(
      'div',
      { class: 'pistas' },
      h('p', { class: 'ayuda' }, icono('bombilla', 16), h('strong', null, `Pistas ${pistasAbiertas.length}/${pedido.pistas_total}`)),
      h('p', { class: 'ayuda' }, 'Ábrelas una a una. Antes de la tercera, tú decides.'),
      ...abiertas,
      ...restantes,
    );
  }

  async function abrirPista(confirmar: boolean): Promise<void> {
    try {
      await api.pedirPista(pedidoId, confirmar);
      confirmandoPista = false;
      pistasAbiertas = (await api.listarPistas(pedidoId)).pistas;
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 409 && e.datos.requiere_confirmacion) confirmandoPista = true;
      else estadoRobot(e instanceof ErrorApi ? e.message : 'No se pudo abrir la pista.', 'error');
    }
    pintarIzquierda();
  }

  // ---------- ejecutar (César) ----------

  const huecoSinCompletar = () => {
    const lineas = editor.valor.split('\n');
    const n = lineas.findIndex((l) => /\[[A-Z]\]/.test(l));
    return n === -1 ? null : { linea: n + 1, hueco: /\[([A-Z])\]/.exec(lineas[n])![1] };
  };

  async function ejecutar(modo: 'todo' | 'paso'): Promise<void> {
    if (ocupado || soloVista) return;

    if (!corrida) {
      const hueco = huecoSinCompletar();
      if (hueco) {
        editor.marcarError(hueco.linea);
        estadoRobot(`Línea ${hueco.linea}: completa el hueco [${hueco.hueco}] antes de ejecutar.`, 'error');
        return;
      }

      ocupado = true;
      editor.bloquear(true);
      editor.marcarError(null);
      resetearMarcador();
      resultadosCaso.clear();
      tips.clear();
      estadoRobot('Ejecutando tu código en el Web Worker…');
      actualizarBotones();

      const resultado = await ejecutarEnWorker({ codigo: editor.valor, cajas: pedido.cajas, permitidas: pedido.funciones_permitidas, bateria: pedido.bateria });

      // La orden que falló o que no alcanzó con la batería se guarda en el intento, pero el robot no la hace
      let aAnimar = resultado.ordenes;
      if (resultado.error?.tipo === 'robot') aAnimar = resultado.ordenes.slice(0, -1);
      if (resultado.sinBateria) aAnimar = resultado.ordenes.slice(0, pedido.bateria);
      lineasPorOrden = resultado.lineas.slice(0, aAnimar.length);

      const errorDelNavegador = resultado.error && resultado.error.tipo !== 'robot' ? resultado.error.mensaje.slice(0, 255) : undefined;
      const intento = api.crearIntento(pedidoId, { codigo: editor.valor, ordenes: resultado.ordenes as Orden[], error: errorDelNavegador });
      const guardadoPromesa = intento.then((r) => r.intento);
      guardadoPromesa.catch(() => undefined); // el error se muestra en terminarRecorrido
      corrida = { resultado, animadas: aAnimar.length, intento: guardadoPromesa };
      reproductor.cargar(aAnimar);
      ocupado = false;

      if (aAnimar.length === 0) {
        await terminarRecorrido();
        return;
      }
    }

    // Se inicia primero y se actualizan los botones enseguida: así no quedan habilitados mientras el robot trabaja
    const trabajo = modo === 'todo' ? reproductor.reproducir() : reproductor.paso();
    actualizarBotones();
    await trabajo;
    actualizarBotones();
  }

  // Cuando el robot terminó de hacer sus órdenes (o no pudo empezar)
  async function terminarRecorrido(): Promise<void> {
    if (!corrida) return;
    const { resultado } = corrida;
    editor.resaltarLinea(null);
    ocupado = true;
    actualizarBotones();

    let guardado: IntentoResumen | null = null;
    try {
      guardado = await corrida.intento;
    } catch (e) {
      estadoRobot(e instanceof ErrorApi ? e.message : 'No se pudo guardar el intento.', 'error');
      ocupado = false;
      editor.bloquear(false);
      actualizarBotones();
      return;
    }

    if (resultado.error) {
      editor.marcarError(resultado.error.linea);
      const donde = resultado.error.linea ? `Línea ${resultado.error.linea}: ` : '';
      almacen.decir('Error');
      estadoRobot(`${donde}${resultado.error.mensaje} (intento #${guardado.numero} guardado)`, 'error');
      finalizarIntento();
      return;
    }
    if (guardado.resultado === 'sin_bateria') {
      almacen.decir('¡Sin batería!');
      estadoRobot(`El robot se quedó sin batería tras ${pedido.bateria} órdenes (intento #${guardado.numero} guardado).`, 'error');
      finalizarIntento();
      return;
    }
    if (guardado.resultado === 'error') {
      almacen.decir('Error');
      estadoRobot(`${guardado.mensaje_error ?? 'El robot no pudo seguir.'} (intento #${guardado.numero} guardado)`, 'error');
      finalizarIntento();
      return;
    }

    estadoRobot('Probando tu código en los casos límite…');
    try {
      const envios: EnvioCaso[] = [];
      for (const caso of pedido.casos.filter((c) => c.tipo !== 'principal')) {
        const r = await ejecutarEnWorker({ codigo: editor.valor, cajas: cajasDelCaso(caso.tipo, pedido.cajas), permitidas: pedido.funciones_permitidas, bateria: Infinity });
        envios.push({ caso_id: caso.id, ordenes: r.ordenes as Orden[] });
      }
      const nota = await api.calificar(guardado.id, envios);
      nota.casos.forEach((c) => resultadosCaso.set(c.caso_id, c));
      if (nota.intento.resultado === 'entregado') almacen.marcarListas(true);
      estadoRobot(
        nota.intento.resultado === 'entregado'
          ? `¡Pedido entregado! ${nota.intento.estrellas} ${nota.intento.estrellas === 1 ? 'estrella' : 'estrellas'}.`
          : 'Tu código falló en algún caso límite. Mira la pestaña Pruebas.',
        nota.intento.resultado === 'entregado' ? 'ok' : 'error',
      );
      if (nota.intento.resultado !== 'entregado') {
        pestana = 'pruebas';
      }
      pintarIzquierda();
      finalizarIntento();
      mostrarResultado(pedido, nota, ctx.ir, () => undefined);
    } catch (e) {
      estadoRobot(e instanceof ErrorApi ? e.message : 'No se pudo calificar el intento.', 'error');
      finalizarIntento();
    }
  }

  function finalizarIntento(): void {
    ocupado = false;
    editor.bloquear(false);
    corrida = null; // el siguiente "Ejecutar" crea un intento nuevo
    reproductorTerminado = true;
    actualizarBotones();
  }

  let reproductorTerminado = false;

  function resetearMarcador(): void {
    comparaciones = 0;
    intercambios = 0;
    usadas = 0;
    pintarMarcador();
  }

  function reiniciar(): void {
    reproductor.reiniciar(pedido.cajas);
    corrida = null;
    ocupado = false;
    reproductorTerminado = false;
    editor.bloquear(false);
    editor.resaltarLinea(null);
    editor.marcarError(null);
    resetearMarcador();
    estadoRobot('Tu robot está listo. ¡Empezamos!');
    actualizarBotones();
  }

  // ---------- controles ----------
  const boton = (texto: string, nombre: string, accion: () => void, clase = '') =>
    h('button', { class: `boton ${clase}`.trim(), type: 'button', onclick: accion }, icono(nombre, 16), texto);

  const btnEjecutar = boton('Ejecutar', 'jugar', () => {
    if (reproductorTerminado && !corrida) almacen.reiniciar(pedido.cajas);
    reproductorTerminado = false;
    void ejecutar('todo');
  }, 'primario');
  const btnPaso = boton('Paso a paso', 'paso', () => {
    if (reproductorTerminado && !corrida) almacen.reiniciar(pedido.cajas);
    reproductorTerminado = false;
    void ejecutar('paso');
  });
  const btnPausa = boton('Pausa', 'pausa', () => reproductor.pausar());
  const btnReiniciar = boton('Reiniciar', 'reiniciar', reiniciar, 'texto');

  const velocidades = [0.5, 1, 2].map((v) =>
    h(
      'button',
      {
        type: 'button',
        class: `velocidad-opcion ${v === 1 ? 'activa' : ''}`,
        'aria-pressed': String(v === 1),
        onclick: () => {
          reproductor.velocidad = v;
          velocidades.forEach((b, n) => {
            const activa = [0.5, 1, 2][n] === v;
            b.classList.toggle('activa', activa);
            b.setAttribute('aria-pressed', String(activa));
          });
        },
      },
      `${v}x`,
    ),
  );

  function actualizarBotones(): void {
    const enCurso = reproductor.enCurso;
    btnEjecutar.disabled = ocupado || enCurso || soloVista;
    btnPaso.disabled = ocupado || enCurso || soloVista;
    btnPausa.disabled = !enCurso;
  }

  // El botón "Pausa" se activa solo mientras el robot trabaja
  const vigilante = window.setInterval(actualizarBotones, 150);

  // ---------- armado de la pantalla ----------
  const centro = h(
    'section',
    { class: 'panel panel-codigo' },
    h('header', { class: 'panel-titulo' }, h('span', null, icono('codigo', 16), 'Tu código'), h('span', { class: 'pildora' }, 'JavaScript')),
    h('div', { class: 'archivo' }, h('span', null, h('span', { class: 'punto-ambar' }), 'ordenar.js'), h('span', { class: 'mono suave' }, /\[[A-Z]\]/.test(pedido.codigo_inicial) ? 'COMPLETA LOS HUECOS' : 'EDITOR LIBRE')),
    editor.elemento,
    /\[[A-Z]\]/.test(pedido.codigo_inicial)
      ? h('p', { class: 'nota-editor' }, icono('alerta', 15), 'Reemplaza cada hueco [A], [B], [C]… por lo que falta. Las funciones están en Misión.')
      : h('p', { class: 'nota-editor' }, icono('alerta', 15), 'Escribe la función ordenar(robot) con las funciones de Misión. Cada orden gasta 1 de batería.'),
  );

  const izquierda = h('section', { class: 'panel panel-mision' }, h('div', { class: 'pestanas', role: 'tablist' }, ...pestanas), panelIzq, h('p', { class: 'nota-seguro' }, icono('escudo', 16), h('span', null, h('strong', null, 'Tu código corre aparte. '), 'Se ejecuta en un Web Worker, sin tocar la página.')));

  const derecha = h(
    'section',
    { class: 'panel panel-almacen' },
    h('header', { class: 'panel-titulo' }, h('span', null, icono('caja', 16), 'El almacén'), h('span', { class: 'en-vivo' }, h('span', { class: 'punto-estado' }), 'EN VIVO')),
    h('div', { class: 'bateria' }, h('div', { class: 'bateria-cabecera' }, h('span', null, icono('rayo', 16), 'Batería del robot'), h('span', { class: 'bateria-valor' }, bateriaNumero, h('small', null, ` / ${pedido.bateria}`))), celdaBateria),
    h('div', { class: 'estadisticas' }, h('div', null, valores.comp, h('span', null, 'Comparaciones')), h('div', null, valores.inter, h('span', null, 'Intercambios')), h('div', null, valores.orden, h('small', null, `/${pedido.bateria}`), h('span', null, 'Órdenes'))),
    h('p', { class: 'mono suave etiqueta-repisa' }, '01 / REPISA PRINCIPAL'),
    h('div', { class: 'lienzo' }, canvas),
    h('div', { class: 'consola' }, icono('consola', 15), consola),
  );

  const controles = h(
    'div',
    { class: 'controles' },
    h('div', { class: 'controles-botones' }, btnEjecutar, btnPaso, btnPausa, btnReiniciar),
    h('div', { class: 'velocidad' }, icono('velocidad', 16), h('span', null, 'Velocidad'), h('div', { class: 'velocidad-grupo' }, ...velocidades)),
  );

  raiz.append(
    h('header', { class: 'taller-cabecera' }, h('a', { class: 'volver', href: '#/pedidos' }, icono('atras', 16), 'Pedidos'), h('span', { class: 'mono suave' }, `Pedido #${String(pedido.numero).padStart(2, '0')}`), h('span', { class: 'pildora' }, ETAPA[pedido.etapa]), h('h1', null, 'Taller de ordenamiento'), h('span', { class: 'mono suave derecha' }, ALGORITMO[pedido.algoritmo].toUpperCase())),
    h('div', { class: 'taller' }, izquierda, centro, derecha),
    controles,
  );

  pintarIzquierda();
  pintarMarcador();
  estadoRobot(soloVista ? 'Vista de docente: este pedido sigue bloqueado para los jugadores, así que no se puede ejecutar.' : 'Tu robot está listo. ¡Empezamos!');
  actualizarBotones();

  return () => {
    window.clearInterval(vigilante);
    reproductor.reiniciar(pedido.cajas);
  };
}
