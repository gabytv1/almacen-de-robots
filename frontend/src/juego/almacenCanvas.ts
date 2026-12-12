import type { Orden } from '../tipos.js';
import { aplicarOrden, describirOrden, estadoInicial, type EstadoAlmacen } from '../motor/simulador.js';

// Fátima Torres: dibuja el almacén con Canvas y anima al robot orden por orden.
// Repisa principal arriba, repisa auxiliar abajo (para merge sort) y una grúa que recorre el riel.

export type Paleta = 'ambar' | 'azul';

const ANCHO = 640;
const ALTO = 400;
const RIEL_Y = 48;
const ESTANTE_Y = 262; // altura de la repisa principal (donde se apoyan las cajas)
const AUX_BASE = 366; // base de la repisa auxiliar
const ALTO_AUX = 44;

const COLORES = {
  tinta: '#1b2733',
  suave: '#8a919b',
  riel: '#c7c3b4',
  caja: '#f3efe2',
  cajaGris: '#dcdfd2',
  resaltada: '#f7d86a',
  lista: '#d3e6cb',
  hueco: '#bdb9a8',
  ambar: '#f5b400',
  azul: '#8e9bb0',
};

interface CajaMovil {
  valor: number;
  x: number;
  base: number;
  alto: number;
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const mezclar = (a: number, b: number, t: number) => a + (b - a) * t;
const suave = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const tramo = (t: number, desde: number, hasta: number) => limitar((t - desde) / (hasta - desde), 0, 1);

export class AlmacenCanvas {
  private ctx: CanvasRenderingContext2D;
  private cajasIniciales: number[] = [];
  private estado: EstadoAlmacen = estadoInicial([]);
  private robotX = ANCHO / 2;
  private mensaje = 'Esperando instrucciones…';
  private resaltadas = new Set<string>(); // "p3" = principal, posición 3; "a0" = auxiliar, lugar 0
  private ocultas = new Set<string>();
  private moviendo: CajaMovil[] = [];
  private listas = false;
  private token = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    cajas: number[],
    private opciones: { paleta: Paleta; conAuxiliar: boolean } = { paleta: 'ambar', conAuxiliar: false },
  ) {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = ANCHO * dpr;
    canvas.height = ALTO * dpr;
    canvas.style.aspectRatio = `${ANCHO} / ${ALTO}`;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Este navegador no permite dibujar en Canvas.');
    ctx.scale(dpr, dpr);
    this.ctx = ctx;
    this.reiniciar(cajas);
  }

  get cajasEnRepisa(): EstadoAlmacen {
    return { principal: [...this.estado.principal], auxiliar: [...this.estado.auxiliar] };
  }

  // ---------- control ----------

  reiniciar(cajas: number[] = this.cajasIniciales): void {
    this.token++; // corta cualquier animación en curso
    this.cajasIniciales = [...cajas];
    this.estado = estadoInicial(cajas);
    this.resaltadas.clear();
    this.ocultas.clear();
    this.moviendo = [];
    this.listas = false;
    this.mensaje = 'Esperando instrucciones…';
    this.robotX = this.xDe(Math.floor((Math.max(cajas.length, 1) - 1) / 2));
    this.dibujar();
  }

  decir(texto: string): void {
    this.mensaje = texto;
    this.canvas.setAttribute('aria-label', texto);
    this.dibujar();
  }

  // Marca las cajas como ordenadas (verde con visto)
  marcarListas(valor = true): void {
    this.listas = valor;
    this.resaltadas.clear();
    this.dibujar();
  }

  // Aplica una orden sin animarla (para saltar al final)
  aplicarRapido(orden: Orden): boolean {
    this.mensaje = describirOrden(orden, this.estado);
    const r = aplicarOrden(orden, this.estado);
    this.resaltadas.clear();
    this.dibujar();
    return r.error === null;
  }

  // Anima una orden. Devuelve false si se cortó (por un reinicio) o si la orden no se pudo hacer.
  async animar(orden: Orden, duracion: number): Promise<boolean> {
    const miToken = ++this.token;
    this.mensaje = describirOrden(orden, this.estado);
    this.canvas.setAttribute('aria-label', this.mensaje);
    const plan = this.planear(orden);
    if (!plan) return this.aplicarRapido(orden);

    await new Promise<void>((resolver) => {
      const inicio = performance.now();
      const cuadro = (ahora: number) => {
        if (miToken !== this.token) return resolver();
        const t = limitar((ahora - inicio) / Math.max(duracion, 1), 0, 1);
        plan(t);
        this.dibujar();
        if (t < 1) requestAnimationFrame(cuadro);
        else resolver();
      };
      requestAnimationFrame(cuadro);
    });
    if (miToken !== this.token) return false;

    const r = aplicarOrden(orden, this.estado);
    this.ocultas.clear();
    this.moviendo = [];
    if (orden.op !== 'comparar' && orden.op !== 'compararAux') this.resaltadas.clear();
    this.dibujar();
    return r.error === null;
  }

  // ---------- geometría ----------

  private get total(): number {
    return Math.max(this.cajasIniciales.length, 1);
  }

  private get ancho(): number {
    return Math.min((ANCHO - 72) / Math.max(this.total, 5), 120);
  }

  private xDe(pos: number): number {
    return (ANCHO - this.ancho * this.total) / 2 + this.ancho * (pos + 0.5);
  }

  private get anchoCaja(): number {
    return Math.min(this.ancho - 14, 84);
  }

  private altoPrincipal(valor: number): number {
    const mayor = Math.max(...this.cajasIniciales, 1);
    return 54 + (valor / mayor) * 82;
  }

  private valorPrincipal(pos: number): number {
    return this.estado.principal[pos] ?? 0;
  }

  // ---------- animaciones ----------

  private planear(o: Orden): ((t: number) => void) | null {
    const x0 = this.robotX;
    const p = this.estado.principal;
    const a = this.estado.auxiliar;
    const marcar = (...claves: string[]) => {
      this.resaltadas.clear();
      claves.forEach((c) => this.resaltadas.add(c));
    };

    switch (o.op) {
      case 'comparar': {
        const xi = this.xDe(o.i!);
        const xj = this.xDe(o.j!);
        return (t) => {
          this.robotX = t < 0.45 ? mezclar(x0, xi, suave(tramo(t, 0, 0.35))) : mezclar(xi, xj, suave(tramo(t, 0.5, 0.85)));
          marcar(...(t >= 0.3 ? [`p${o.i}`] : []), ...(t >= 0.6 ? [`p${o.j}`] : []));
        };
      }
      case 'compararAux': {
        const xk = this.xDe(o.k!);
        const xj = this.xDe(o.j!);
        return (t) => {
          this.robotX = mezclar(x0, xj, suave(tramo(t, 0, 0.5)));
          marcar(...(t >= 0.2 ? [`a${o.k}`] : []), ...(t >= 0.5 ? [`p${o.j}`] : []));
          void xk;
        };
      }
      case 'intercambiar': {
        const xi = this.xDe(o.i!);
        const xj = this.xDe(o.j!);
        const [vi, vj] = [p[o.i!] as number, p[o.j!] as number];
        const [hi, hj] = [this.altoPrincipal(vi), this.altoPrincipal(vj)];
        return (t) => {
          this.robotX = mezclar(x0, (xi + xj) / 2, suave(tramo(t, 0, 0.25)));
          const s = suave(tramo(t, 0.25, 0.9));
          this.ocultas = new Set([`p${o.i}`, `p${o.j}`]);
          this.moviendo = [
            { valor: vi, x: mezclar(xi, xj, s), base: ESTANTE_Y - 70 * Math.sin(Math.PI * s), alto: hi },
            { valor: vj, x: mezclar(xj, xi, s), base: ESTANTE_Y - 30 * Math.sin(Math.PI * s), alto: hj },
          ];
          marcar();
        };
      }
      case 'mover': {
        const [xo, xd] = [this.xDe(o.origen!), this.xDe(o.destino!)];
        const v = p[o.origen!] as number;
        return (t) => {
          this.robotX = t < 0.2 ? mezclar(x0, xo, suave(tramo(t, 0, 0.2))) : mezclar(xo, xd, suave(tramo(t, 0.2, 0.9)));
          const s = suave(tramo(t, 0.2, 0.9));
          this.ocultas = new Set([`p${o.origen}`]);
          this.moviendo = [{ valor: v, x: mezclar(xo, xd, s), base: ESTANTE_Y - 60 * Math.sin(Math.PI * s), alto: this.altoPrincipal(v) }];
          marcar();
        };
      }
      case 'guardar': {
        const [xi, xk] = [this.xDe(o.i!), this.xDe(o.k!)];
        const v = p[o.i!] as number;
        return (t) => {
          this.robotX = t < 0.2 ? mezclar(x0, xi, suave(tramo(t, 0, 0.2))) : mezclar(xi, xk, suave(tramo(t, 0.2, 0.9)));
          const s = suave(tramo(t, 0.2, 0.9));
          this.ocultas = new Set([`p${o.i}`]);
          this.moviendo = [
            {
              valor: v,
              x: mezclar(xi, xk, s),
              base: mezclar(ESTANTE_Y, AUX_BASE, s) - 36 * Math.sin(Math.PI * s),
              alto: mezclar(this.altoPrincipal(v), ALTO_AUX, s),
            },
          ];
          marcar();
        };
      }
      case 'devolver': {
        const [xk, xi] = [this.xDe(o.k!), this.xDe(o.i!)];
        const v = a[o.k!] as number;
        return (t) => {
          this.robotX = t < 0.2 ? mezclar(x0, xk, suave(tramo(t, 0, 0.2))) : mezclar(xk, xi, suave(tramo(t, 0.2, 0.9)));
          const s = suave(tramo(t, 0.2, 0.9));
          this.ocultas = new Set([`a${o.k}`]);
          this.moviendo = [
            {
              valor: v,
              x: mezclar(xk, xi, s),
              base: mezclar(AUX_BASE, ESTANTE_Y, s) - 36 * Math.sin(Math.PI * s),
              alto: mezclar(ALTO_AUX, this.altoPrincipal(v), s),
            },
          ];
          marcar();
        };
      }
    }
  }

  // ---------- dibujo ----------

  dibujar(): void {
    const c = this.ctx;
    c.clearRect(0, 0, ANCHO, ALTO);
    this.dibujarRiel();
    this.dibujarRepisaPrincipal();
    this.dibujarRepisaAuxiliar();
    for (const m of this.moviendo) this.dibujarCaja(m.x, m.base, m.alto, m.valor, 'resaltada');
    this.dibujarRobot();
  }

  private dibujarRiel(): void {
    const c = this.ctx;
    c.strokeStyle = COLORES.riel;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(24, RIEL_Y);
    c.lineTo(ANCHO - 24, RIEL_Y);
    c.stroke();
    c.fillStyle = COLORES.tinta;
    for (let pos = 0; pos < this.total; pos++) {
      c.beginPath();
      c.arc(this.xDe(pos), RIEL_Y, 2, 0, Math.PI * 2);
      c.fill();
    }
  }

  private dibujarRepisaPrincipal(): void {
    const c = this.ctx;
    const izq = this.xDe(0) - this.ancho / 2 - 8;
    const der = this.xDe(this.total - 1) + this.ancho / 2 + 8;

    c.fillStyle = '#3b4754';
    c.fillRect(izq, ESTANTE_Y, der - izq, 7);
    c.fillRect(izq + 6, ESTANTE_Y + 7, 8, 9);
    c.fillRect(der - 14, ESTANTE_Y + 7, 8, 9);

    for (let pos = 0; pos < this.total; pos++) {
      const resaltada = this.resaltadas.has(`p${pos}`);
      c.fillStyle = resaltada ? '#c0392b' : COLORES.suave;
      c.font = '11px ui-monospace, Menlo, Consolas, monospace';
      c.textAlign = 'center';
      c.fillText(`[${pos}]`, this.xDe(pos), ESTANTE_Y + 34);
    }

    this.estado.principal.forEach((valor, pos) => {
      if (valor === null || this.ocultas.has(`p${pos}`)) return;
      const estilo = this.listas ? 'lista' : this.resaltadas.has(`p${pos}`) ? 'resaltada' : pos % 2 === 1 ? 'gris' : 'normal';
      this.dibujarCaja(this.xDe(pos), ESTANTE_Y, this.altoPrincipal(valor), valor, estilo);
    });
  }

  private dibujarRepisaAuxiliar(): void {
    const c = this.ctx;
    const activa = this.opciones.conAuxiliar;
    const izq = this.xDe(0) - this.ancho / 2 - 8;
    const der = this.xDe(this.total - 1) + this.ancho / 2 + 8;

    c.font = '10px ui-monospace, Menlo, Consolas, monospace';
    c.textAlign = 'left';
    c.fillStyle = COLORES.suave;
    c.fillText('02 / REPISA AUXILIAR', izq, AUX_BASE - ALTO_AUX - 10);

    c.globalAlpha = activa ? 1 : 0.55;
    c.strokeStyle = COLORES.hueco;
    c.lineWidth = 1.5;
    c.setLineDash([5, 4]);
    for (let k = 0; k < this.total; k++) {
      c.strokeRect(this.xDe(k) - this.anchoCaja / 2, AUX_BASE - ALTO_AUX, this.anchoCaja, ALTO_AUX);
    }
    c.setLineDash([]);
    c.fillStyle = '#cfcbb9';
    c.fillRect(izq, AUX_BASE + 1, der - izq, 3);
    c.globalAlpha = 1;

    this.estado.auxiliar.forEach((valor, k) => {
      if (valor === null || this.ocultas.has(`a${k}`)) return;
      this.dibujarCaja(this.xDe(k), AUX_BASE, ALTO_AUX, valor, this.resaltadas.has(`a${k}`) ? 'resaltada' : 'normal');
    });

    if (!activa) {
      c.fillStyle = COLORES.suave;
      c.textAlign = 'center';
      c.font = '11px system-ui, sans-serif';
      c.fillText('Se usa en merge sort', ANCHO / 2, AUX_BASE + 24);
    }
  }

  private dibujarCaja(cx: number, base: number, alto: number, valor: number, estilo: 'normal' | 'gris' | 'resaltada' | 'lista'): void {
    const c = this.ctx;
    const ancho = this.anchoCaja;
    const x = cx - ancho / 2;
    const y = base - alto;

    c.fillStyle = estilo === 'resaltada' ? COLORES.resaltada : estilo === 'lista' ? COLORES.lista : estilo === 'gris' ? COLORES.cajaGris : COLORES.caja;
    c.strokeStyle = COLORES.tinta;
    c.lineWidth = estilo === 'resaltada' ? 2.5 : 1.5;
    c.beginPath();
    c.roundRect(x, y, ancho, alto, 5);
    c.fill();
    c.stroke();

    // marquitas de las esquinas
    c.strokeStyle = 'rgba(27,39,51,0.35)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x + 6, y + 10);
    c.lineTo(x + 6, y + 6);
    c.lineTo(x + 10, y + 6);
    c.moveTo(x + ancho - 6, y + 10);
    c.lineTo(x + ancho - 6, y + 6);
    c.lineTo(x + ancho - 10, y + 6);
    c.stroke();

    c.fillStyle = COLORES.tinta;
    c.font = `600 ${alto < 50 ? 18 : 24}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(valor), cx, y + alto / 2);
    c.textBaseline = 'alphabetic';

    if (estilo === 'lista') {
      c.strokeStyle = '#2e7d4f';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + ancho - 20, y + alto - 14);
      c.lineTo(x + ancho - 15, y + alto - 9);
      c.lineTo(x + ancho - 8, y + alto - 19);
      c.stroke();
    }
  }

  private dibujarRobot(): void {
    const c = this.ctx;
    const x = this.robotX;
    const cuerpo = this.opciones.paleta === 'ambar' ? COLORES.ambar : COLORES.azul;

    // carrito sobre el riel y cable
    c.fillStyle = COLORES.tinta;
    c.beginPath();
    c.roundRect(x - 10, RIEL_Y - 9, 20, 15, 3);
    c.fill();
    c.strokeStyle = COLORES.tinta;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, RIEL_Y + 6);
    c.lineTo(x, 76);
    c.stroke();

    // cuerpo
    c.fillStyle = cuerpo;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(x - 30, 76, 60, 44, 9);
    c.fill();
    c.stroke();

    // ojo y boca
    c.fillStyle = '#fffefa';
    c.beginPath();
    c.arc(x - 9, 98, 11, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = COLORES.tinta;
    c.beginPath();
    c.arc(x - 8, 98, 4.5, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(x + 8, 93);
    c.lineTo(x + 20, 93);
    c.moveTo(x + 8, 103);
    c.lineTo(x + 20, 103);
    c.stroke();

    // pinza
    c.lineWidth = 3;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(x - 18, 126);
    c.lineTo(x - 18, 142);
    c.lineTo(x + 18, 142);
    c.lineTo(x + 18, 126);
    c.stroke();

    // globo con el mensaje
    c.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
    const ancho = c.measureText(this.mensaje).width + 24;
    const izq = limitar(x - ancho / 2, 6, ANCHO - ancho - 6);
    c.fillStyle = '#fffefa';
    c.strokeStyle = COLORES.tinta;
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(izq, 8, ancho, 24, 6);
    c.fill();
    c.stroke();
    c.fillStyle = COLORES.tinta;
    c.textAlign = 'center';
    c.fillText(this.mensaje, izq + ancho / 2, 24);
  }
}
