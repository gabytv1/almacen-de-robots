import type {
  EnvioCaso,
  HistorialIntentos,
  IntentoDetalle,
  ListaPedidos,
  NuevoPedido,
  Orden,
  PedidoDetalle,
  RespuestaCalificacion,
  RespuestaCarrera,
  RespuestaIntento,
  RespuestaPista,
  RespuestaRanking,
  RespuestaTip,
  UsuarioSesion,
} from '../tipos.js';

// Todo lo que el frontend le pide al "servidor". Tiene dos implementaciones con las mismas respuestas:
//  - ApiSimulada: funciona dentro del navegador con los pedidos de ejemplo (sin backend).
//  - ApiReal: llama al backend de Laravel con el encabezado X-Usuario.
export interface Api {
  readonly modo: 'simulada' | 'real';
  usuarioActual(): UsuarioSesion | null;
  restaurar(sesion: UsuarioSesion): void;
  salir(): void;

  ingresar(nombre: string, claveDocente?: string): Promise<UsuarioSesion & { creado: boolean }>;
  listarPedidos(): Promise<ListaPedidos>;
  obtenerPedido(pedidoId: number): Promise<{ pedido: PedidoDetalle }>;
  registrarPedido(pedido: NuevoPedido): Promise<{ pedido: PedidoDetalle }>;

  listarPistas(pedidoId: number): Promise<{ pistas: { orden: number; texto: string }[]; pistas_usadas: number; pistas_total: number }>;
  pedirPista(pedidoId: number, confirmar?: boolean): Promise<RespuestaPista>;
  obtenerTip(pedidoId: number, casoId: number): Promise<RespuestaTip>;

  crearIntento(pedidoId: number, datos: { codigo: string; ordenes: Orden[]; error?: string }): Promise<RespuestaIntento>;
  listarIntentos(pedidoId: number): Promise<HistorialIntentos>;
  verIntento(intentoId: number): Promise<{ intento: IntentoDetalle }>;
  calificar(intentoId: number, casos: EnvioCaso[]): Promise<RespuestaCalificacion>;

  ranking(alcance: 'global' | 'pedido', pedidoId?: number): Promise<RespuestaRanking>;
  carrera(pedidoId: number, intentoId?: number): Promise<RespuestaCarrera>;
}
