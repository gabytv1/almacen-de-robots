import type { Contexto } from '../main.js';
import { ErrorApi, type Algoritmo, type Etapa, type NuevoPedido, type PedidoDetalle, type TipoCaso } from '../tipos.js';
import { ALGORITMO, ETAPA, dos, estrellas, h, icono } from '../ui.js';

// Fátima Torres: registrar pedido (escritura). Solo para docentes: historia, misión, etapa,
// código inicial, funciones, cajas, batería, pistas y tips. La referencia y los casos de prueba
// los genera el servidor.

const EJEMPLO = {
  cliente: 'Doña Inés',
  oficio: 'Papelería',
  algoritmo: 'burbuja' as Algoritmo,
  etapa: 'aprendiz' as Etapa,
  historia: 'Los cuadernos llegaron revueltos y abro en una hora.',
  mision: 'Ordena los cuadernos de menor a mayor usando la menor cantidad de órdenes.',
  codigo: 'function ordenar(robot) {\n  const n = robot.cantidad();\n  // Escribe aquí tu solución\n}',
  funciones: 'cantidad\ncomparar\nintercambiar',
  cajas: '7, 3, 9, 1, 5',
  pistas: ['Compara cada cuaderno con el de su derecha.', 'Si están al revés, usa robot.intercambiar.', 'for (let j = 0; j < n - 1 - i; j++) {'],
};

const CASOS_TIP: [TipoCaso, string][] = [
  ['vacio', 'Sin cajas'],
  ['unico', 'Una sola caja'],
  ['repetidos', 'Cajas repetidas'],
  ['ordenado', 'Ya ordenadas'],
  ['inverso', 'Orden inverso'],
];

export async function pantallaRegistrar(ctx: Contexto): Promise<void> {
  const { api, raiz } = ctx;
  const sesion = api.usuarioActual()!;

  if (sesion.rol !== 'docente') {
    raiz.appendChild(
      h(
        'div',
        { class: 'tarjeta vacio' },
        icono('candado', 28),
        h('p', { class: 'vacio-titulo' }, 'Esta pantalla es solo para docentes'),
        h('p', { class: 'subtitulo' }, 'Entra con la casilla “Soy docente” y la clave para registrar pedidos.'),
        h('button', { class: 'boton primario', type: 'button', onclick: () => { api.salir(); ctx.guardarSesion(); ctx.ir('/ingreso'); } }, 'Cambiar de usuario'),
      ),
    );
    return;
  }

  const { pedidos } = await api.listarPedidos();
  const siguienteNumero = Math.max(...pedidos.map((p) => p.numero)) + 1;

  // ----- campos -----
  const campo = (id: string, etiqueta: string, control: HTMLElement, ayuda?: string) => {
    const error = h('p', { class: 'campo-error', id: `error-${id}`, role: 'alert', hidden: true });
    return { error, caja: h('div', { class: 'campo' }, h('label', { for: id }, etiqueta), control, ayuda ? h('small', null, ayuda) : null, error) };
  };
  const texto = (id: string, extra: Record<string, unknown> = {}) => h('input', { id, name: id, type: 'text', autocomplete: 'off', ...extra });
  const area = (id: string, filas: number, extra: Record<string, unknown> = {}) => h('textarea', { id, name: id, rows: filas, ...extra });
  const opciones = <T extends string>(mapa: Record<string, string>, valor: T) =>
    Object.entries(mapa).map(([clave, nombre]) => h('option', { value: clave, selected: clave === valor }, nombre));

  const cliente = texto('cliente', { maxlength: '60' });
  const oficio = texto('oficio', { maxlength: '60' });
  const algoritmo = h('select', { id: 'algoritmo', name: 'algoritmo' }, ...opciones(ALGORITMO, 'merge'));
  const historia = area('historia', 3, { maxlength: '200' });
  const contador = h('small', { class: 'contador' }, '0/200 caracteres');
  const etapa = h('select', { id: 'etapa', name: 'etapa' }, ...opciones(ETAPA, 'intermedio'));
  const mision = area('mision', 3, { maxlength: '600' });
  const codigo = area('codigo_inicial', 5, { class: 'mono-area', spellcheck: 'false' });
  const funciones = area('funciones_permitidas', 4, { class: 'mono-area', spellcheck: 'false' });
  const cajas = texto('cajas', { placeholder: 'por ejemplo: 7, 3, 9, 1, 5' });
  const bateria = texto('bateria', { inputmode: 'numeric', placeholder: 'vacía = 1,5 veces la referencia' });
  const pistas = [1, 2, 3].map((n) => area(`pista${n}`, 2, { maxlength: '250' }));
  const tips = CASOS_TIP.map(([tipo]) => texto(`tip-${tipo}`, { maxlength: '200' }));

  const campos = {
    cliente: campo('cliente', 'Cliente', cliente),
    oficio: campo('oficio', 'Oficio', oficio),
    algoritmo: campo('algoritmo', 'Algoritmo', algoritmo),
    historia: campo('historia', 'Historia', historia),
    etapa: campo('etapa', 'Etapa', etapa),
    mision: campo('mision', 'Misión', mision),
    codigo_inicial: campo('codigo_inicial', 'Código inicial', codigo),
    funciones_permitidas: campo('funciones_permitidas', 'Funciones permitidas (una por línea)', funciones, 'Merge sort necesita guardar, devolver, compararAux y mover.'),
    cajas: campo('cajas', 'Cajas (de 2 a 20 números entre 1 y 99)', cajas),
    bateria: campo('bateria', 'Batería (opcional)', bateria),
    pistas: campo('pista1', 'Pistas (de la más suave a la más directa)', h('div', { class: 'pistas-campos' }, ...pistas)),
  };

  const vista = h('div', { class: 'tarjeta vista-pedido' });
  const vistaCajas = h('div', { class: 'vista-cajas' });
  const contadorCajas = h('span', { class: 'mono suave' }, '0 / 20');

  const leerCajas = (): number[] =>
    cajas.value
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);

  function pintarVista(): void {
    const valores = leerCajas().filter((n) => Number.isFinite(n));
    contador.textContent = `${historia.value.length}/200 caracteres`;
    vista.textContent = '';
    vista.append(
      h('div', { class: 'pedido-cabecera' }, h('span', { class: 'mono' }, `PEDIDO #${dos(siguienteNumero)}`), h('span', { class: 'estado libre' }, 'Disponible'), h('span', { class: 'pildora' }, ETAPA[etapa.value])),
      h('strong', { class: 'vista-nombre' }, cliente.value || 'Nombre del cliente'),
      h('small', null, ALGORITMO[algoritmo.value]),
      h('p', { class: 'pedido-historia' }, historia.value || 'La historia de tu próximo reto aparecerá aquí.'),
      h('div', { class: 'pedido-pie' }, estrellas(0, 3, 18), h('span', { class: 'suave' }, `${bateria.value.trim() || 'auto'} de batería`)),
    );
    contadorCajas.textContent = `${valores.length} / 20`;
    vistaCajas.textContent = '';
    const mayor = Math.max(...valores, 1);
    valores.slice(0, 20).forEach((v) => vistaCajas.appendChild(h('span', { class: 'mini-caja', style: `height:${30 + (v / mayor) * 70}px` }, v)));
  }

  // ----- enviar -----
  const resumen = h('div', { class: 'aviso', hidden: true, role: 'alert' });
  const enviar = h('button', { class: 'boton primario', type: 'submit' }, 'Registrar pedido', icono('flecha', 16));

  const construir = (): NuevoPedido => {
    const tipsEscritos = Object.fromEntries(CASOS_TIP.map(([tipo], n) => [tipo, tips[n].value.trim()]).filter(([, v]) => v)) as Partial<Record<TipoCaso, string>>;
    const num = bateria.value.trim();
    return {
      cliente: cliente.value,
      oficio: oficio.value,
      historia: historia.value,
      mision: mision.value,
      etapa: etapa.value as Etapa,
      algoritmo: algoritmo.value as Algoritmo,
      codigo_inicial: codigo.value,
      funciones_permitidas: funciones.value.split('\n').map((l) => l.trim()).filter(Boolean),
      cajas: leerCajas(),
      ...(num ? { bateria: Number(num) } : {}),
      pistas: pistas.map((p) => p.value),
      ...(Object.keys(tipsEscritos).length ? { tips: tipsEscritos } : {}),
    };
  };

  const mostrarErrores = (errores: Record<string, string[]>) => {
    Object.entries(campos).forEach(([, c]) => ((c.error.hidden = true), (c.error.textContent = '')));
    for (const [clave, mensajes] of Object.entries(errores)) {
      const destino = (campos as Record<string, { error: HTMLElement }>)[clave.split('.')[0]];
      if (destino) {
        destino.error.hidden = false;
        destino.error.textContent = mensajes.join(' ');
      }
    }
  };

  const formulario = h(
    'form',
    {
      class: 'tarjeta formulario',
      novalidate: true,
      onsubmit: async (e: Event) => {
        e.preventDefault();
        mostrarErrores({});
        resumen.hidden = true;
        enviar.disabled = true;
        try {
          const { pedido } = await api.registrarPedido(construir());
          exito(pedido);
        } catch (fallo) {
          resumen.hidden = false;
          resumen.className = 'aviso error';
          if (fallo instanceof ErrorApi) {
            resumen.textContent = fallo.message;
            mostrarErrores((fallo.datos.errors as Record<string, string[]>) ?? {});
          } else resumen.textContent = 'No se pudo registrar el pedido.';
        } finally {
          enviar.disabled = false;
        }
      },
    },
    h('div', { class: 'fila-dos' }, campos.cliente.caja, campos.algoritmo.caja),
    campos.oficio.caja,
    campos.historia.caja,
    contador,
    campos.etapa.caja,
    campos.mision.caja,
    campos.codigo_inicial.caja,
    campos.funciones_permitidas.caja,
    h('div', { class: 'fila-dos' }, campos.cajas.caja, campos.bateria.caja),
    campos.pistas.caja,
    h('details', { class: 'detalles' }, h('summary', null, 'Tips por caso límite (opcional)'), ...CASOS_TIP.map(([tipo, nombre], n) => h('div', { class: 'campo' }, h('label', { for: `tip-${tipo}` }, nombre), tips[n]))),
    resumen,
    h('div', { class: 'formulario-pie' }, enviar),
  );

  function exito(pedido: PedidoDetalle): void {
    resumen.hidden = false;
    resumen.className = 'aviso ok';
    resumen.textContent = '';
    resumen.append(
      h('strong', null, `Pedido #${dos(pedido.numero)} registrado. `),
      `La referencia usa ${pedido.referencia_ordenes} órdenes y la batería es ${pedido.bateria}. Se crearon ${pedido.casos.length} casos de prueba. `,
      h('a', { href: '#/pedidos' }, 'Ver en pedidos'),
    );
    resumen.scrollIntoView({ block: 'center' });
  }

  const rellenar = () => {
    cliente.value = EJEMPLO.cliente;
    oficio.value = EJEMPLO.oficio;
    algoritmo.value = EJEMPLO.algoritmo;
    etapa.value = EJEMPLO.etapa;
    historia.value = EJEMPLO.historia;
    mision.value = EJEMPLO.mision;
    codigo.value = EJEMPLO.codigo;
    funciones.value = EJEMPLO.funciones;
    cajas.value = EJEMPLO.cajas;
    bateria.value = '';
    pistas.forEach((p, n) => (p.value = EJEMPLO.pistas[n]));
    pintarVista();
  };

  formulario.addEventListener('input', pintarVista);
  formulario.addEventListener('change', pintarVista);

  raiz.append(
    h(
      'header',
      { class: 'encabezado' },
      h('div', null, h('p', { class: 'sobretitulo' }, 'Modo docente · nueva entrega'), h('h1', { class: 'titulo' }, 'Registrar pedido', h('span', { class: 'punto' }, '.')), h('p', { class: 'subtitulo' }, 'Diseña un reto. Dale una historia. Pon la lógica en marcha.')),
      h('button', { class: 'boton', type: 'button', onclick: rellenar }, 'Rellenar ejemplo'),
    ),
    h(
      'div',
      { class: 'registrar-grid' },
      formulario,
      h('aside', { class: 'registrar-lado' }, h('p', { class: 'sobretitulo' }, 'Vista previa en vivo'), vista, h('div', { class: 'tarjeta' }, h('header', { class: 'grafica-titulo' }, h('span', null, icono('rayo', 16), 'Cajas del pedido'), contadorCajas), vistaCajas), h('p', { class: 'nota' }, api.modo === 'simulada' ? 'Datos de ejemplo: los pedidos se guardan en este navegador.' : 'Los pedidos se guardan en el backend.')),
    ),
  );
  pintarVista();
}
