// Tipos compartidos del frontend. Tienen el mismo formato que las respuestas JSON del backend (Laravel).

export type Op = 'comparar' | 'intercambiar' | 'mover' | 'guardar' | 'devolver' | 'compararAux';

export interface Orden {
  op: Op;
  i?: number;
  j?: number;
  k?: number;
  origen?: number;
  destino?: number;
}

export type Etapa = 'aprendiz' | 'intermedio' | 'experto';
export type Algoritmo = 'burbuja' | 'insercion' | 'merge';
export type EstadoPedido = 'completado' | 'disponible' | 'bloqueado';
export type ResultadoIntento = 'pendiente' | 'entregado' | 'incorrecto' | 'error' | 'sin_bateria';
export type TipoCaso = 'principal' | 'vacio' | 'unico' | 'repetidos' | 'ordenado' | 'inverso';

export interface UsuarioSesion {
  nombre: string;
  rol: 'jugador' | 'docente';
}

export interface PedidoResumen {
  id: number;
  numero: number;
  cliente: string;
  oficio: string;
  historia: string;
  etapa: Etapa;
  algoritmo: Algoritmo;
  estado: EstadoPedido;
  estrellas: number;
}

export interface ListaPedidos {
  pedidos: PedidoResumen[];
  estrellas_totales: number;
  estrellas_maximas: number;
}

export interface PedidoDetalle {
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
  pistas_total: number;
  casos: { id: number; tipo: TipoCaso }[];
  pistas_usadas?: number;
  // Solo las ve el docente
  referencia_ordenes?: number;
  pistas?: Record<number, string>;
  tips?: Record<string, string>;
}

export interface NuevoPedido {
  cliente: string;
  oficio: string;
  historia: string;
  mision: string;
  etapa: Etapa;
  algoritmo: Algoritmo;
  codigo_inicial: string;
  funciones_permitidas: string[];
  cajas: number[];
  bateria?: number;
  pistas: string[];
  tips?: Partial<Record<TipoCaso, string>>;
}

export interface IntentoResumen {
  id: number;
  numero: number;
  resultado: ResultadoIntento;
  mensaje_error: string | null;
  comparaciones: number;
  intercambios: number;
  bateria_usada: number;
  bateria_total: number;
  diferencia_con_referencia: number;
  pistas_usadas: number;
  estrellas: number;
  fecha: string | null;
}

export interface IntentoDetalle extends IntentoResumen {
  codigo: string;
  casos_fallidos: number[];
}

export interface RespuestaIntento {
  intento: IntentoResumen;
  siguiente_paso: string | null;
}

export interface HistorialIntentos {
  intentos: IntentoResumen[];
  resumen: {
    total_intentos: number;
    referencia_ordenes: number;
    bateria_total: number;
    mejor_intento: number | null;
    bateria_ahorrada: number;
  };
}

export interface ResultadoCaso {
  caso_id: number;
  tipo: TipoCaso;
  paso: boolean;
  mensaje: string | null;
  tip: string | null;
}

export interface ProgresoJugador {
  niveles_superados: number;
  estrellas_totales: number;
  estrellas_maximas: number;
  algoritmos_desbloqueados: Algoritmo[];
  siguiente_pedido: number | null;
}

export interface RespuestaCalificacion {
  intento: {
    id: number;
    numero: number;
    resultado: ResultadoIntento;
    estrellas: number;
    bateria_usada: number;
    bateria_sobrante: number;
    referencia_ordenes: number;
    pistas_usadas: number;
  };
  casos: ResultadoCaso[];
  progreso: ProgresoJugador;
}

export interface EnvioCaso {
  caso_id: number;
  ordenes: Orden[];
}

export interface FilaRanking {
  posicion: number;
  jugador: string;
  estrellas: number;
  bateria_usada: number;
  pedidos?: number;
  tu: boolean;
}

export interface RespuestaRanking {
  alcance: 'global' | 'pedido';
  pedido: number | null;
  ranking: FilaRanking[];
  tu_posicion: number | null;
  nota: string;
}

export interface RespuestaCarrera {
  pedido: { id: number; numero: number; cliente: string };
  cajas: number[];
  referencia: { ordenes: Orden[]; total: number };
  jugador: { intento_id: number; numero: number; ordenes: Orden[]; total: number };
  turnos: number;
  resultado: { ganador: 'empate' | 'referencia' | 'jugador'; diferencia_turnos: number; mensaje: string };
}

export interface RespuestaPista {
  pista: { orden: number; texto: string };
  pistas_usadas: number;
  maximo_estrellas: number;
}

export interface RespuestaTip {
  caso: { id: number; tipo: TipoCaso };
  tip: string;
}

// Error que devuelve la API (o la API simulada) con su código HTTP
export class ErrorApi extends Error {
  constructor(
    public estado: number,
    mensaje: string,
    public datos: Record<string, unknown> = {},
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

// Reglas del juego (las mismas de config/juego.php del backend)
export const REGLAS = {
  margenDosEstrellas: 0.25,
  factorBateria: 1.5,
  maxCajas: 20,
  maxOrdenes: 5000,
  claveDocente: 'docente2026',
} as const;
