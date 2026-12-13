import {
  ErrorApi,
  type EnvioCaso,
  type HistorialIntentos,
  type IntentoDetalle,
  type ListaPedidos,
  type NuevoPedido,
  type Orden,
  type PedidoDetalle,
  type RespuestaCalificacion,
  type RespuestaCarrera,
  type RespuestaIntento,
  type RespuestaPista,
  type RespuestaRanking,
  type RespuestaTip,
  type UsuarioSesion,
} from '../tipos.js';
import type { Api } from './cliente.js';

type Peticion = (url: string, init: RequestInit) => Promise<Response>;

// Llama al backend de Laravel (carpeta backend/). Cada petición lleva el encabezado X-Usuario.
// Se usa abriendo el frontend con ?api=http://127.0.0.1:8000 (el backend debe permitir CORS).
export class ApiReal implements Api {
  readonly modo = 'real' as const;
  private sesion: UsuarioSesion | null = null;

  constructor(
    private base: string,
    private peticion: Peticion = (url, init) => fetch(url, init),
  ) {
    this.base = base.replace(/\/+$/, '');
  }

  usuarioActual(): UsuarioSesion | null {
    return this.sesion ? { ...this.sesion } : null;
  }

  restaurar(sesion: UsuarioSesion): void {
    this.sesion = { ...sesion };
  }

  salir(): void {
    this.sesion = null;
  }

  private async llamar<T>(metodo: 'GET' | 'POST', ruta: string, cuerpo?: unknown): Promise<T> {
    const encabezados: Record<string, string> = { Accept: 'application/json' };
    if (this.sesion) encabezados['X-Usuario'] = this.sesion.nombre;
    if (cuerpo !== undefined) encabezados['Content-Type'] = 'application/json';

    const respuesta = await this.peticion(`${this.base}/api${ruta}`, {
      method: metodo,
      headers: encabezados,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });

    let datos: Record<string, unknown> = {};
    try {
      datos = (await respuesta.json()) as Record<string, unknown>;
    } catch {
      // respuesta sin cuerpo JSON
    }
    if (!respuesta.ok) {
      throw new ErrorApi(respuesta.status, typeof datos.message === 'string' ? datos.message : 'No se pudo completar la petición.', datos);
    }
    return datos as T;
  }

  async ingresar(nombre: string, claveDocente?: string): Promise<UsuarioSesion & { creado: boolean }> {
    const cuerpo: Record<string, unknown> = { nombre };
    if (claveDocente !== undefined) {
      cuerpo.soy_docente = true;
      cuerpo.clave_docente = claveDocente;
    }
    const r = await this.llamar<{ usuario: { nombre: string; rol: 'jugador' | 'docente' }; creado: boolean }>('POST', '/ingresar', cuerpo);
    this.sesion = { nombre: r.usuario.nombre, rol: r.usuario.rol };
    return { ...this.sesion, creado: r.creado };
  }

  listarPedidos(): Promise<ListaPedidos> {
    return this.llamar('GET', '/pedidos');
  }

  obtenerPedido(pedidoId: number): Promise<{ pedido: PedidoDetalle }> {
    return this.llamar('GET', `/pedidos/${pedidoId}`);
  }

  registrarPedido(pedido: NuevoPedido): Promise<{ pedido: PedidoDetalle }> {
    return this.llamar('POST', '/pedidos', pedido);
  }

  listarPistas(pedidoId: number) {
    return this.llamar<{ pistas: { orden: number; texto: string }[]; pistas_usadas: number; pistas_total: number }>('GET', `/pedidos/${pedidoId}/pistas`);
  }

  pedirPista(pedidoId: number, confirmar = false): Promise<RespuestaPista> {
    return this.llamar('POST', `/pedidos/${pedidoId}/pistas/siguiente`, { confirmar });
  }

  obtenerTip(pedidoId: number, casoId: number): Promise<RespuestaTip> {
    return this.llamar('GET', `/pedidos/${pedidoId}/casos/${casoId}/tip`);
  }

  crearIntento(pedidoId: number, datos: { codigo: string; ordenes: Orden[]; error?: string }): Promise<RespuestaIntento> {
    return this.llamar('POST', `/pedidos/${pedidoId}/intentos`, datos);
  }

  listarIntentos(pedidoId: number): Promise<HistorialIntentos> {
    return this.llamar('GET', `/pedidos/${pedidoId}/intentos`);
  }

  verIntento(intentoId: number): Promise<{ intento: IntentoDetalle }> {
    return this.llamar('GET', `/intentos/${intentoId}`);
  }

  calificar(intentoId: number, casos: EnvioCaso[]): Promise<RespuestaCalificacion> {
    return this.llamar('POST', `/intentos/${intentoId}/calificar`, { casos });
  }

  ranking(alcance: 'global' | 'pedido', pedidoId?: number): Promise<RespuestaRanking> {
    const consulta = alcance === 'pedido' ? `?alcance=pedido&pedido=${pedidoId}` : '?alcance=global';
    return this.llamar('GET', `/ranking${consulta}`);
  }

  carrera(pedidoId: number, intentoId?: number): Promise<RespuestaCarrera> {
    return this.llamar('GET', `/pedidos/${pedidoId}/carrera${intentoId !== undefined ? `?intento=${intentoId}` : ''}`);
  }
}
