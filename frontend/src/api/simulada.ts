import {
  ErrorApi,
  REGLAS,
  type Algoritmo,
  type EnvioCaso,
  type EstadoPedido,
  type Etapa,
  type FilaRanking,
  type HistorialIntentos,
  type IntentoDetalle,
  type IntentoResumen,
  type ListaPedidos,
  type NuevoPedido,
  type Orden,
  type PedidoDetalle,
  type PedidoResumen,
  type ProgresoJugador,
  type ResultadoCaso,
  type ResultadoIntento,
  type RespuestaCalificacion,
  type RespuestaCarrera,
  type RespuestaIntento,
  type RespuestaPista,
  type RespuestaRanking,
  type RespuestaTip,
  type TipoCaso,
  type UsuarioSesion,
} from '../tipos.js';
import type { Api } from './cliente.js';
import { JUGADORES_EJEMPLO, PEDIDOS_SEMILLA } from './datos.js';
import { calcularEstrellas } from '../motor/calculadora.js';
import { TIPOS_CASO, TIPS_POR_DEFECTO, cajasDelCaso } from '../motor/casos.js';
import { generarReferencia } from '../motor/referencia.js';
import { ORDENES, ejecutar, quedoOrdenado } from '../motor/simulador.js';

// Elkin Salazar, César Balladares y Fátima Torres: cada uno programó en esta clase los mismos
// endpoints que hizo en el backend. Así el frontend funciona solo, con datos de ejemplo.

interface PedidoDB {
  id: number;
  numero: number;
  cliente: string;
  oficio: string;
  historia: string;
  mision: string;
  etapa: Etapa;
  algoritmo: Algoritmo;
  codigo_inicial: string;
  funciones_permitidas: string[];
  cajas: number[];
  bateria: number;
  referencia: Orden[];
  pistas: string[];
  tips: Record<TipoCaso, string>;
  casos: { id: number; tipo: TipoCaso }[];
}

interface IntentoDB {
  id: number;
  usuario: string;
  pedidoId: number;
  numero: number;
  codigo: string;
  ordenes: Orden[];
  comparaciones: number;
  intercambios: number;
  bateria_usada: number;
  pistas_usadas: number;
  resultado: ResultadoIntento;
  mensaje_error: string | null;
  estrellas: number;
  casos_fallidos: number[];
  fecha: string;
}

interface ProgresoDB {
  usuario: string;
  pedidoId: number;
  mejor_estrellas: number;
  mejor_bateria: number;
  mejor_intento_id: number | null;
  logrado_en: number;
}

interface EstadoDB {
  usuarios: Record<string, 'jugador' | 'docente'>;
  pedidosExtra: PedidoDB[];
  intentos: IntentoDB[];
  progresos: ProgresoDB[];
  pistasVistas: Record<string, number>; // "usuario|pedido" -> última pista abierta
  sigIntento: number;
  sigCaso: number;
  reloj: number;
}

const LLAVE = 'almacen.simulada.v1';
const ALGORITMOS: Algoritmo[] = ['burbuja', 'insercion', 'merge'];
const ETAPAS: Etapa[] = ['aprendiz', 'intermedio', 'experto'];
const FUNCIONES: string[] = ['cantidad', ...ORDENES];

const copia = <T>(valor: T): T => JSON.parse(JSON.stringify(valor)) as T;

function construirPedido(base: Omit<PedidoDB, 'referencia' | 'bateria' | 'casos' | 'tips'> & { bateria?: number; tips?: Partial<Record<TipoCaso, string>> }, idPrimerCaso: number): PedidoDB {
  const referencia = generarReferencia(base.algoritmo, base.cajas);
  return {
    ...base,
    referencia,
    bateria: base.bateria ?? Math.ceil(referencia.length * REGLAS.factorBateria),
    tips: { ...TIPS_POR_DEFECTO, ...(base.tips ?? {}) },
    casos: TIPOS_CASO.map((tipo, n) => ({ id: idPrimerCaso + n, tipo })),
  };
}

function pedidosSemilla(): PedidoDB[] {
  return PEDIDOS_SEMILLA.map((p, n) =>
    construirPedido({ id: n + 1, numero: n + 1, ...p }, n * TIPOS_CASO.length + 1),
  );
}

function estadoNuevo(): EstadoDB {
  const estado: EstadoDB = {
    usuarios: {},
    pedidosExtra: [],
    intentos: [],
    progresos: [],
    pistasVistas: {},
    sigIntento: 1,
    sigCaso: PEDIDOS_SEMILLA.length * TIPOS_CASO.length + 1,
    reloj: 1,
  };

  // Clasificación de ejemplo: otros jugadores con su mejor resultado por pedido
  const pedidos = pedidosSemilla();
  JUGADORES_EJEMPLO.forEach((jugador, u) => {
    estado.usuarios[jugador.nombre] = 'jugador';
    jugador.estrellas.forEach((estrellas, n) => {
      const ref = pedidos[n].referencia.length;
      const extra = estrellas === 3 ? 0 : estrellas === 2 ? Math.ceil(ref * REGLAS.margenDosEstrellas) : Math.ceil(ref * REGLAS.margenDosEstrellas) + 1;
      estado.progresos.push({
        usuario: jugador.nombre,
        pedidoId: n + 1,
        mejor_estrellas: estrellas,
        mejor_bateria: ref + extra,
        mejor_intento_id: null,
        logrado_en: estado.reloj++ + u * 0.01,
      });
    });
  });
  return estado;
}

export class ApiSimulada implements Api {
  readonly modo = 'simulada' as const;
  private estado: EstadoDB;
  private sesion: UsuarioSesion | null = null;

  constructor(
    private almacenamiento: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = null,
    private ahora: () => number = () => Date.now(),
  ) {
    this.estado = this.cargar() ?? estadoNuevo();
  }

  // ---------- sesión ----------

  usuarioActual(): UsuarioSesion | null {
    return this.sesion ? { ...this.sesion } : null;
  }

  restaurar(sesion: UsuarioSesion): void {
    this.estado.usuarios[sesion.nombre] ??= sesion.rol;
    this.sesion = { nombre: sesion.nombre, rol: this.estado.usuarios[sesion.nombre] };
  }

  salir(): void {
    this.sesion = null;
  }

  // Borra los datos de ejemplo guardados y vuelve a empezar
  reiniciarDatos(): void {
    this.estado = estadoNuevo();
    this.sesion = null;
    this.guardar();
  }

  async ingresar(nombre: string, claveDocente?: string): Promise<UsuarioSesion & { creado: boolean }> {
    const limpio = nombre.trim();
    if (!/^[A-Za-z0-9_áéíóúÁÉÍÓÚñÑ]{3,30}$/.test(limpio)) {
      throw new ErrorApi(422, 'El nombre debe tener entre 3 y 30 letras, números o guion bajo.', { errors: { nombre: ['Nombre no válido.'] } });
    }
    const quiereDocente = claveDocente !== undefined;
    if (quiereDocente && claveDocente !== REGLAS.claveDocente) {
      throw new ErrorApi(403, 'La clave de docente no es correcta.');
    }

    const creado = !(limpio in this.estado.usuarios);
    if (creado) this.estado.usuarios[limpio] = quiereDocente ? 'docente' : 'jugador';
    else if (quiereDocente) this.estado.usuarios[limpio] = 'docente';

    this.sesion = { nombre: limpio, rol: this.estado.usuarios[limpio] };
    this.guardar();
    return { ...this.sesion, creado };
  }

  // ---------- pedidos (Fátima) ----------

  private pedidos(): PedidoDB[] {
    return [...pedidosSemilla(), ...this.estado.pedidosExtra].sort((a, b) => a.numero - b.numero);
  }

  private pedido(id: number): PedidoDB {
    const p = this.pedidos().find((x) => x.id === id);
    if (!p) throw new ErrorApi(404, 'Ese pedido no existe.');
    return p;
  }

  private yo(): UsuarioSesion {
    if (!this.sesion) throw new ErrorApi(401, 'Ingresa primero con tu nombre de usuario.');
    return this.sesion;
  }

  // Igual que DesbloqueoPedidos: el primero está disponible y cada uno se abre al superar el anterior
  private estados(nombre: string): Map<number, { estado: EstadoPedido; estrellas: number }> {
    const mapa = new Map<number, { estado: EstadoPedido; estrellas: number }>();
    let anteriorSuperado = true;
    for (const p of this.pedidos()) {
      const progreso = this.estado.progresos.find((x) => x.usuario === nombre && x.pedidoId === p.id);
      const estado: EstadoPedido = progreso ? 'completado' : anteriorSuperado ? 'disponible' : 'bloqueado';
      mapa.set(p.id, { estado, estrellas: progreso?.mejor_estrellas ?? 0 });
      anteriorSuperado = progreso !== undefined;
    }
    return mapa;
  }

  async listarPedidos(): Promise<ListaPedidos> {
    const yo = this.yo();
    const estados = this.estados(yo.nombre);
    const pedidos = this.pedidos();
    const lista: PedidoResumen[] = pedidos.map((p) => ({
      id: p.id,
      numero: p.numero,
      cliente: p.cliente,
      oficio: p.oficio,
      historia: p.historia,
      etapa: p.etapa,
      algoritmo: p.algoritmo,
      estado: estados.get(p.id)!.estado,
      estrellas: estados.get(p.id)!.estrellas,
    }));
    return copia({
      pedidos: lista,
      estrellas_totales: lista.reduce((suma, p) => suma + p.estrellas, 0),
      estrellas_maximas: pedidos.length * 3,
    });
  }

  private detalle(p: PedidoDB, esDocente: boolean): PedidoDetalle {
    const d: PedidoDetalle = {
      id: p.id,
      numero: p.numero,
      cliente: p.cliente,
      oficio: p.oficio,
      historia: p.historia,
      mision: p.mision,
      etapa: p.etapa,
      algoritmo: p.algoritmo,
      codigo_inicial: p.codigo_inicial,
      funciones_permitidas: p.funciones_permitidas,
      cajas: p.cajas,
      bateria: p.bateria,
      pistas_total: p.pistas.length,
      casos: p.casos,
    };
    if (esDocente) {
      d.referencia_ordenes = p.referencia.length;
      d.pistas = Object.fromEntries(p.pistas.map((texto, n) => [n + 1, texto]));
      d.tips = { ...p.tips };
    }
    return copia(d);
  }

  async obtenerPedido(pedidoId: number): Promise<{ pedido: PedidoDetalle }> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    const esDocente = yo.rol === 'docente';
    if (!esDocente && this.estados(yo.nombre).get(p.id)!.estado === 'bloqueado') {
      throw new ErrorApi(403, 'Este pedido todavía está bloqueado. Supera el anterior para abrirlo.');
    }
    const detalle = this.detalle(p, esDocente);
    detalle.pistas_usadas = this.pistasAbiertas(yo.nombre, p.id);
    return { pedido: detalle };
  }

  async registrarPedido(nuevo: NuevoPedido): Promise<{ pedido: PedidoDetalle }> {
    const yo = this.yo();
    if (yo.rol !== 'docente') throw new ErrorApi(403, 'Solo los docentes pueden registrar pedidos.');

    const errores: Record<string, string[]> = {};
    const falla = (campo: string, mensaje: string) => (errores[campo] ??= []).push(mensaje);
    const texto = (campo: keyof NuevoPedido, max: number, etiqueta: string) => {
      const v = nuevo[campo];
      if (typeof v !== 'string' || v.trim() === '') falla(campo, `${etiqueta} es obligatorio.`);
      else if (v.length > max) falla(campo, `${etiqueta} no puede pasar de ${max} caracteres.`);
    };
    texto('cliente', 60, 'El cliente');
    texto('oficio', 60, 'El oficio');
    texto('historia', 200, 'La historia');
    texto('mision', 600, 'La misión');
    if (!ETAPAS.includes(nuevo.etapa)) falla('etapa', 'La etapa no es válida.');
    if (!ALGORITMOS.includes(nuevo.algoritmo)) falla('algoritmo', 'El algoritmo no es válido.');
    if (!Array.isArray(nuevo.funciones_permitidas) || nuevo.funciones_permitidas.length === 0) {
      falla('funciones_permitidas', 'Elige al menos una función.');
    } else if (nuevo.funciones_permitidas.some((f) => !FUNCIONES.includes(f))) {
      falla('funciones_permitidas', 'Hay una función que no existe.');
    }
    if (!Array.isArray(nuevo.cajas) || nuevo.cajas.length < 2 || nuevo.cajas.length > REGLAS.maxCajas) {
      falla('cajas', `Pon entre 2 y ${REGLAS.maxCajas} cajas.`);
    } else if (nuevo.cajas.some((c) => !Number.isInteger(c) || c < 1 || c > 99)) {
      falla('cajas', 'Cada caja debe ser un número entero entre 1 y 99.');
    }
    if (nuevo.bateria !== undefined && (!Number.isInteger(nuevo.bateria) || nuevo.bateria < 1 || nuevo.bateria > 1000)) {
      falla('bateria', 'La batería debe ser un entero entre 1 y 1000.');
    }
    if (!Array.isArray(nuevo.pistas) || nuevo.pistas.length !== 3 || nuevo.pistas.some((t) => !t.trim() || t.length > 250)) {
      falla('pistas', 'Escribe las 3 pistas (máximo 250 caracteres cada una).');
    }
    if (Object.keys(errores).length > 0) throw new ErrorApi(422, 'Revisa los datos del pedido.', { errors: errores });

    const cajas = [...nuevo.cajas];
    const referencia = generarReferencia(nuevo.algoritmo, cajas);
    const permitidas = nuevo.funciones_permitidas.filter((f) => f !== 'cantidad');

    const sim = ejecutar(cajas, referencia, null);
    if (!quedoOrdenado(cajas, sim)) {
      throw new ErrorApi(422, 'La solución de referencia no deja las cajas ordenadas.', { errors: { solucion_referencia: ['Las cajas no quedan ordenadas.'] } });
    }
    const usadas = [...new Set(referencia.map((o) => o.op))];
    const faltan = usadas.filter((o) => !permitidas.includes(o));
    if (faltan.length > 0) {
      throw new ErrorApi(422, 'Faltan funciones permitidas para este algoritmo.', { errors: { funciones_permitidas: [`Agrega: ${faltan.join(', ')}`] } });
    }
    const bateria = nuevo.bateria ?? Math.ceil(referencia.length * REGLAS.factorBateria);
    if (bateria < referencia.length) {
      throw new ErrorApi(422, 'La batería no alcanza para la solución de referencia.', { errors: { bateria: [`Debe ser al menos ${referencia.length}.`] } });
    }

    const pedidos = this.pedidos();
    const siguiente = Math.max(...pedidos.map((p) => p.numero)) + 1;
    const pedido = construirPedido(
      {
        id: Math.max(...pedidos.map((p) => p.id)) + 1,
        numero: siguiente,
        cliente: nuevo.cliente.trim(),
        oficio: nuevo.oficio.trim(),
        historia: nuevo.historia.trim(),
        mision: nuevo.mision.trim(),
        etapa: nuevo.etapa,
        algoritmo: nuevo.algoritmo,
        codigo_inicial: nuevo.codigo_inicial ?? '',
        funciones_permitidas: [...nuevo.funciones_permitidas],
        cajas,
        bateria,
        pistas: nuevo.pistas.map((t) => t.trim()),
        tips: nuevo.tips,
      },
      this.estado.sigCaso,
    );
    this.estado.sigCaso += TIPOS_CASO.length;
    this.estado.pedidosExtra.push(pedido);
    this.guardar();
    return { pedido: this.detalle(pedido, true) };
  }

  // ---------- pistas y tips (Fátima) ----------

  private pistasAbiertas(nombre: string, pedidoId: number): number {
    return this.estado.pistasVistas[`${nombre}|${pedidoId}`] ?? 0;
  }

  async listarPistas(pedidoId: number) {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    const abiertas = this.pistasAbiertas(yo.nombre, p.id);
    return copia({
      pistas: p.pistas.slice(0, abiertas).map((texto, n) => ({ orden: n + 1, texto })),
      pistas_usadas: abiertas,
      pistas_total: 3,
    });
  }

  // Las pistas se entregan una por una; para la tercera hay que confirmar porque limita las estrellas
  async pedirPista(pedidoId: number, confirmar = false): Promise<RespuestaPista> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    if (this.estados(yo.nombre).get(p.id)!.estado === 'bloqueado') throw new ErrorApi(403, 'Este pedido todavía está bloqueado.');

    const siguiente = this.pistasAbiertas(yo.nombre, p.id) + 1;
    if (siguiente > 3) throw new ErrorApi(409, 'Ya abriste las 3 pistas de este pedido.');
    if (siguiente === 3 && !confirmar) {
      throw new ErrorApi(409, 'Si ves esta pista, podrás ganar máximo 2 estrellas.', { requiere_confirmacion: true });
    }

    this.estado.pistasVistas[`${yo.nombre}|${p.id}`] = siguiente;
    this.guardar();
    return { pista: { orden: siguiente, texto: p.pistas[siguiente - 1] }, pistas_usadas: siguiente, maximo_estrellas: siguiente >= 3 ? 2 : 3 };
  }

  // El tip solo se muestra si el último intento del jugador falló en ese caso
  async obtenerTip(pedidoId: number, casoId: number): Promise<RespuestaTip> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    const caso = p.casos.find((c) => c.id === casoId);
    if (!caso) throw new ErrorApi(404, 'Ese caso no pertenece a este pedido.');

    const ultimo = [...this.estado.intentos].reverse().find((i) => i.usuario === yo.nombre && i.pedidoId === p.id);
    if (!ultimo || !ultimo.casos_fallidos.includes(caso.id)) {
      throw new ErrorApi(403, 'El tip aparece cuando tu último intento falla en este caso.');
    }
    return { caso: { id: caso.id, tipo: caso.tipo }, tip: p.tips[caso.tipo] };
  }

  // ---------- intentos (César) ----------

  private validarOrdenes(ordenes: unknown, campo: string): asserts ordenes is Orden[] {
    const fallo = (mensaje: string) => new ErrorApi(422, 'Revisa las órdenes del robot.', { errors: { [campo]: [mensaje] } });
    if (!Array.isArray(ordenes)) throw fallo('Debe ser una lista de órdenes.');
    if (ordenes.length > REGLAS.maxOrdenes) throw fallo(`No puede tener más de ${REGLAS.maxOrdenes} órdenes.`);
    for (const o of ordenes as Record<string, unknown>[]) {
      if (typeof o !== 'object' || o === null || !ORDENES.includes(o.op as Orden['op'])) throw fallo('Hay una orden desconocida.');
      for (const clave of ['i', 'j', 'k', 'origen', 'destino']) {
        const v = o[clave];
        if (v !== undefined && v !== null && !Number.isInteger(v)) throw fallo(`El campo ${clave} debe ser un entero.`);
      }
    }
  }

  private resumenIntento(i: IntentoDB, p: PedidoDB): IntentoResumen {
    return {
      id: i.id,
      numero: i.numero,
      resultado: i.resultado,
      mensaje_error: i.mensaje_error,
      comparaciones: i.comparaciones,
      intercambios: i.intercambios,
      bateria_usada: i.bateria_usada,
      bateria_total: p.bateria,
      diferencia_con_referencia: i.bateria_usada - p.referencia.length,
      pistas_usadas: i.pistas_usadas,
      estrellas: i.estrellas,
      fecha: i.fecha,
    };
  }

  // Guarda el código y las órdenes que generó el robot. Los números los cuenta el "servidor".
  async crearIntento(pedidoId: number, datos: { codigo: string; ordenes: Orden[]; error?: string }): Promise<RespuestaIntento> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    if (this.estados(yo.nombre).get(p.id)!.estado === 'bloqueado') {
      throw new ErrorApi(403, 'Este pedido todavía está bloqueado. Supera el anterior para jugarlo.');
    }
    if (typeof datos.codigo !== 'string' || datos.codigo === '' || datos.codigo.length > 20000) {
      throw new ErrorApi(422, 'El código es obligatorio (máximo 20000 caracteres).', { errors: { codigo: ['Código no válido.'] } });
    }
    if (datos.error !== undefined && datos.error !== null && (typeof datos.error !== 'string' || datos.error.length > 255)) {
      throw new ErrorApi(422, 'El error no puede pasar de 255 caracteres.', { errors: { error: ['Error demasiado largo.'] } });
    }
    this.validarOrdenes(datos.ordenes, 'ordenes');

    let ordenes = datos.ordenes;
    const sinBateria = ordenes.length > p.bateria;
    if (sinBateria) ordenes = ordenes.slice(0, p.bateria);

    const permitidas = p.funciones_permitidas.filter((f) => f !== 'cantidad');
    const sim = ejecutar(p.cajas, ordenes, permitidas);

    let resultado: ResultadoIntento = 'pendiente';
    let mensaje: string | null = null;
    if (sim.error !== null) [resultado, mensaje] = ['error', sim.error];
    else if (datos.error) [resultado, mensaje] = ['error', datos.error];
    else if (sinBateria) [resultado, mensaje] = ['sin_bateria', 'El robot se quedó sin batería antes de ordenar las cajas.'];

    const previos = this.estado.intentos.filter((i) => i.usuario === yo.nombre && i.pedidoId === p.id);
    const intento: IntentoDB = {
      id: this.estado.sigIntento++,
      usuario: yo.nombre,
      pedidoId: p.id,
      numero: Math.max(0, ...previos.map((i) => i.numero)) + 1,
      codigo: datos.codigo,
      ordenes,
      comparaciones: sim.comparaciones,
      intercambios: sim.intercambios,
      bateria_usada: sim.total,
      pistas_usadas: this.pistasAbiertas(yo.nombre, p.id),
      resultado,
      mensaje_error: mensaje,
      estrellas: 0,
      casos_fallidos: [],
      fecha: new Date(this.ahora()).toISOString(),
    };
    this.estado.intentos.push(intento);
    this.guardar();

    return {
      intento: this.resumenIntento(intento, p),
      siguiente_paso: resultado === 'pendiente' ? `POST /api/intentos/${intento.id}/calificar` : null,
    };
  }

  // Reporte: todos los intentos del jugador en un pedido, comparados con la referencia
  async listarIntentos(pedidoId: number): Promise<HistorialIntentos> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    const intentos = this.estado.intentos.filter((i) => i.usuario === yo.nombre && i.pedidoId === p.id).sort((a, b) => a.numero - b.numero);
    const entregados = intentos.filter((i) => i.resultado === 'entregado');
    const mejor = [...entregados].sort((a, b) => b.estrellas - a.estrellas || a.bateria_usada - b.bateria_usada)[0];

    return {
      intentos: intentos.map((i) => this.resumenIntento(i, p)),
      resumen: {
        total_intentos: intentos.length,
        referencia_ordenes: p.referencia.length,
        bateria_total: p.bateria,
        mejor_intento: mejor?.numero ?? null,
        bateria_ahorrada: entregados.length > 1 && mejor ? Math.max(...entregados.map((i) => i.bateria_usada)) - mejor.bateria_usada : 0,
      },
    };
  }

  async verIntento(intentoId: number): Promise<{ intento: IntentoDetalle }> {
    const yo = this.yo();
    const i = this.estado.intentos.find((x) => x.id === intentoId);
    if (!i) throw new ErrorApi(404, 'Ese intento no existe.');
    if (i.usuario !== yo.nombre) throw new ErrorApi(403, 'Ese intento es de otra persona.');
    return { intento: { ...this.resumenIntento(i, this.pedido(i.pedidoId)), codigo: i.codigo, casos_fallidos: [...i.casos_fallidos] } };
  }

  // ---------- calificación y progreso (Elkin) ----------

  async calificar(intentoId: number, casos: EnvioCaso[]): Promise<RespuestaCalificacion> {
    const yo = this.yo();
    const intento = this.estado.intentos.find((x) => x.id === intentoId);
    if (!intento) throw new ErrorApi(404, 'Ese intento no existe.');
    if (intento.usuario !== yo.nombre) throw new ErrorApi(403, 'Ese intento es de otra persona.');
    if (intento.resultado !== 'pendiente') {
      throw new ErrorApi(409, `Este intento no se puede calificar (resultado: ${intento.resultado}).`);
    }

    const p = this.pedido(intento.pedidoId);
    const permitidas = p.funciones_permitidas.filter((f) => f !== 'cantidad');

    if (!Array.isArray(casos)) throw new ErrorApi(422, 'Faltan los casos de prueba.', { errors: { casos: ['Envía la lista de casos.'] } });
    for (const c of casos) {
      if (!Number.isInteger(c?.caso_id)) throw new ErrorApi(422, 'Cada caso necesita su caso_id.', { errors: { casos: ['caso_id no válido.'] } });
      this.validarOrdenes(c.ordenes, 'casos.ordenes');
    }
    const enviados = new Map(casos.map((c) => [c.caso_id, c]));

    const faltan = p.casos.filter((c) => c.tipo !== 'principal' && !enviados.has(c.id));
    if (faltan.length > 0) {
      throw new ErrorApi(422, 'Faltan casos de prueba por enviar.', { errors: { casos: [`Faltan: ${faltan.map((c) => c.tipo).join(', ')}`] } });
    }

    // El principal se valida con las órdenes del intento y los demás con las que envió el navegador
    const resultados: ResultadoCaso[] = [];
    const fallidos: number[] = [];
    for (const caso of p.casos) {
      const cajas = cajasDelCaso(caso.tipo, p.cajas);
      const ordenes = caso.tipo === 'principal' ? intento.ordenes : enviados.get(caso.id)!.ordenes;
      const estado = ejecutar(cajas, ordenes, permitidas);
      const paso = quedoOrdenado(cajas, estado);
      if (!paso) fallidos.push(caso.id);
      resultados.push({
        caso_id: caso.id,
        tipo: caso.tipo,
        paso,
        mensaje: paso ? null : (estado.error ?? 'Las cajas no quedaron ordenadas.'),
        tip: paso ? null : `/api/pedidos/${p.id}/casos/${caso.id}/tip`,
      });
    }

    let estrellas = 0;
    if (fallidos.length === 0) estrellas = calcularEstrellas(intento.bateria_usada, p.referencia.length, p.bateria, intento.pistas_usadas);

    intento.estrellas = estrellas;
    intento.resultado = fallidos.length > 0 ? 'incorrecto' : 'entregado';
    intento.casos_fallidos = fallidos;
    if (estrellas > 0) this.guardarMejor(intento);
    this.guardar();

    return {
      intento: {
        id: intento.id,
        numero: intento.numero,
        resultado: intento.resultado,
        estrellas,
        bateria_usada: intento.bateria_usada,
        bateria_sobrante: p.bateria - intento.bateria_usada,
        referencia_ordenes: p.referencia.length,
        pistas_usadas: intento.pistas_usadas,
      },
      casos: resultados,
      progreso: this.resumenProgreso(yo.nombre),
    };
  }

  // Se guarda solo si es mejor: más estrellas o, con las mismas, menos batería usada
  private guardarMejor(intento: IntentoDB): void {
    const actual = this.estado.progresos.find((x) => x.usuario === intento.usuario && x.pedidoId === intento.pedidoId);
    const esMejor =
      !actual ||
      intento.estrellas > actual.mejor_estrellas ||
      (intento.estrellas === actual.mejor_estrellas && intento.bateria_usada < actual.mejor_bateria);
    if (!esMejor) return;

    const nuevo: ProgresoDB = {
      usuario: intento.usuario,
      pedidoId: intento.pedidoId,
      mejor_estrellas: intento.estrellas,
      mejor_bateria: intento.bateria_usada,
      mejor_intento_id: intento.id,
      logrado_en: this.estado.reloj++,
    };
    if (actual) Object.assign(actual, nuevo);
    else this.estado.progresos.push(nuevo);
  }

  private resumenProgreso(nombre: string): ProgresoJugador {
    const propios = this.estado.progresos.filter((x) => x.usuario === nombre);
    const estados = this.estados(nombre);
    const pedidos = this.pedidos();
    const siguiente = pedidos.find((p) => estados.get(p.id)!.estado === 'disponible');
    const algoritmos = ALGORITMOS.filter((a) => pedidos.some((p) => p.algoritmo === a && estados.get(p.id)!.estado !== 'bloqueado'));
    return {
      niveles_superados: propios.length,
      estrellas_totales: propios.reduce((s, x) => s + x.mejor_estrellas, 0),
      estrellas_maximas: pedidos.length * 3,
      algoritmos_desbloqueados: algoritmos,
      siguiente_pedido: siguiente?.numero ?? null,
    };
  }

  // ---------- ranking y carrera (Elkin) ----------

  // Orden: más estrellas; en empate, menos batería usada; en empate total, quien lo logró primero
  async ranking(alcance: 'global' | 'pedido', pedidoId?: number): Promise<RespuestaRanking> {
    const yo = this.yo();
    let filas: { jugador: string; estrellas: number; bateria: number; pedidos?: number; cuando: number }[];

    if (alcance === 'pedido') {
      if (pedidoId === undefined) throw new ErrorApi(422, 'Falta el pedido.', { errors: { pedido: ['Elige un pedido.'] } });
      this.pedido(pedidoId);
      filas = this.estado.progresos
        .filter((x) => x.pedidoId === pedidoId)
        .map((x) => ({ jugador: x.usuario, estrellas: x.mejor_estrellas, bateria: x.mejor_bateria, cuando: x.logrado_en }));
    } else {
      const porJugador = new Map<string, { jugador: string; estrellas: number; bateria: number; pedidos: number; cuando: number }>();
      for (const x of this.estado.progresos) {
        const f = porJugador.get(x.usuario) ?? { jugador: x.usuario, estrellas: 0, bateria: 0, pedidos: 0, cuando: 0 };
        f.estrellas += x.mejor_estrellas;
        f.bateria += x.mejor_bateria;
        f.pedidos += 1;
        f.cuando = Math.max(f.cuando, x.logrado_en);
        porJugador.set(x.usuario, f);
      }
      filas = [...porJugador.values()];
    }

    filas.sort((a, b) => b.estrellas - a.estrellas || a.bateria - b.bateria || a.cuando - b.cuando || a.jugador.localeCompare(b.jugador));
    const ranking: FilaRanking[] = filas.slice(0, 50).map((f, n) => ({
      posicion: n + 1,
      jugador: f.jugador,
      estrellas: f.estrellas,
      bateria_usada: f.bateria,
      ...(alcance === 'global' ? { pedidos: f.pedidos } : {}),
      tu: f.jugador === yo.nombre,
    }));

    return copia({
      alcance,
      pedido: alcance === 'pedido' && pedidoId !== undefined ? this.pedido(pedidoId).numero : null,
      ranking,
      tu_posicion: ranking.find((f) => f.tu)?.posicion ?? null,
      nota: 'Ranking referencial: el código se ejecuta en el navegador.',
    });
  }

  async carrera(pedidoId: number, intentoId?: number): Promise<RespuestaCarrera> {
    const yo = this.yo();
    const p = this.pedido(pedidoId);
    const entregados = this.estado.intentos.filter((i) => i.usuario === yo.nombre && i.pedidoId === p.id && i.resultado === 'entregado');

    let intento: IntentoDB | undefined;
    if (intentoId !== undefined) {
      intento = entregados.find((i) => i.id === intentoId);
      if (!intento) throw new ErrorApi(404, 'Ese intento no existe o no fue entregado.');
    } else {
      intento = [...entregados].sort((a, b) => b.estrellas - a.estrellas || a.bateria_usada - b.bateria_usada || a.id - b.id)[0];
      if (!intento) throw new ErrorApi(403, 'Supera este pedido para correr la carrera.');
    }

    const totalRef = p.referencia.length;
    const totalJugador = intento.ordenes.length;
    const diferencia = Math.abs(totalRef - totalJugador);
    const turnos = diferencia === 1 ? 'turno' : 'turnos';
    const [ganador, mensaje] =
      totalRef === totalJugador
        ? (['empate', 'Empate perfecto'] as const)
        : totalRef < totalJugador
          ? (['referencia', `Ganó la referencia por ${diferencia} ${turnos}`] as const)
          : (['jugador', `Ganaste por ${diferencia} ${turnos}`] as const);

    return copia({
      pedido: { id: p.id, numero: p.numero, cliente: p.cliente },
      cajas: p.cajas,
      referencia: { ordenes: p.referencia, total: totalRef },
      jugador: { intento_id: intento.id, numero: intento.numero, ordenes: intento.ordenes, total: totalJugador },
      turnos: Math.max(totalRef, totalJugador),
      resultado: { ganador, diferencia_turnos: diferencia, mensaje },
    });
  }

  // ---------- almacenamiento del navegador ----------

  private cargar(): EstadoDB | null {
    try {
      const guardado = this.almacenamiento?.getItem(LLAVE);
      return guardado ? (JSON.parse(guardado) as EstadoDB) : null;
    } catch {
      return null;
    }
  }

  private guardar(): void {
    try {
      this.almacenamiento?.setItem(LLAVE, JSON.stringify(this.estado));
    } catch {
      // sin almacenamiento disponible: los datos duran mientras la página esté abierta
    }
  }
}
