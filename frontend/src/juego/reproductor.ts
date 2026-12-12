import type { Orden } from '../tipos.js';
import type { AlmacenCanvas } from './almacenCanvas.js';

export const DURACION_BASE_MS = 520; // una orden a velocidad 1x

export interface EventosReproductor {
  alIniciarOrden?(indice: number, orden: Orden): void;
  alTerminarOrden?(indice: number, orden: Orden): void;
  alTerminar?(): void;
}

// Fátima Torres: reproduce la lista de órdenes sobre el Canvas (ejecutar, paso a paso, pausa y reinicio).
export class Reproductor {
  private ordenes: Orden[] = [];
  private posicion = 0;
  private reproduciendo = false;
  private pedirPausa = false;
  private generacion = 0; // cambia con cada reinicio para ignorar lo que quedó a medias
  velocidad = 1;

  constructor(
    private almacen: AlmacenCanvas,
    private eventos: EventosReproductor = {},
  ) {}

  get indice(): number {
    return this.posicion;
  }

  get total(): number {
    return this.ordenes.length;
  }

  get terminado(): boolean {
    return this.ordenes.length > 0 && this.posicion >= this.ordenes.length;
  }

  get enCurso(): boolean {
    return this.reproduciendo;
  }

  cargar(ordenes: Orden[]): void {
    this.generacion++;
    this.ordenes = ordenes;
    this.posicion = 0;
    this.reproduciendo = false;
    this.pedirPausa = false;
  }

  // Reproduce desde donde se quedó hasta el final (o hasta que se pida pausa)
  async reproducir(): Promise<void> {
    if (this.reproduciendo) return;
    const gen = this.generacion;
    this.reproduciendo = true;
    this.pedirPausa = false;
    while (this.posicion < this.ordenes.length && !this.pedirPausa) {
      if (!(await this.unaOrden())) break;
    }
    if (gen !== this.generacion) return; // alguien reinició mientras tanto
    this.reproduciendo = false;
    if (this.terminado) this.eventos.alTerminar?.();
  }

  // Ejecuta una sola orden (botón "Paso a paso")
  async paso(): Promise<void> {
    if (this.reproduciendo || this.terminado) return;
    const gen = this.generacion;
    this.reproduciendo = true;
    await this.unaOrden();
    if (gen !== this.generacion) return;
    this.reproduciendo = false;
    if (this.terminado) this.eventos.alTerminar?.();
  }

  pausar(): void {
    this.pedirPausa = true;
  }

  // Vuelve al principio y deja las cajas como estaban
  reiniciar(cajas: number[]): void {
    this.generacion++;
    this.pedirPausa = true;
    this.posicion = 0;
    this.reproduciendo = false;
    this.almacen.reiniciar(cajas);
  }

  private async unaOrden(): Promise<boolean> {
    const gen = this.generacion;
    const indice = this.posicion;
    const orden = this.ordenes[indice];
    this.eventos.alIniciarOrden?.(indice, orden);
    const sigue = await this.almacen.animar(orden, DURACION_BASE_MS / this.velocidad);
    if (gen !== this.generacion) return false; // se reinició mientras animaba
    this.posicion = indice + 1;
    this.eventos.alTerminarOrden?.(indice, orden);
    return sigue;
  }
}
