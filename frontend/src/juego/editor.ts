import { h } from '../ui.js';

export const ALTO_LINEA = 22;

// César Balladares: editor de código con números de línea, línea actual resaltada (mientras
// el robot ejecuta) y línea con error. Más adelante se puede cambiar por CodeMirror.
export class EditorCodigo {
  readonly elemento: HTMLElement;
  private area: HTMLTextAreaElement;
  private numeros: HTMLElement;
  private marcaActual: HTMLElement;
  private marcaError: HTMLElement;
  private lineaActual: number | null = null;
  private lineaError: number | null = null;

  constructor(
    texto: string,
    private alCambiar: () => void = () => {},
  ) {
    this.numeros = h('div', { class: 'editor-numeros', 'aria-hidden': 'true' });
    this.marcaActual = h('div', { class: 'editor-marca actual' });
    this.marcaError = h('div', { class: 'editor-marca error' });
    this.area = h('textarea', {
      class: 'editor-area',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      'aria-label': 'Código del jugador (JavaScript)',
      wrap: 'off',
    });
    this.area.value = texto;

    const cuerpo = h('div', { class: 'editor-cuerpo' }, this.marcaActual, this.marcaError, this.area);
    this.elemento = h('div', { class: 'editor' }, this.numeros, cuerpo);

    this.area.addEventListener('input', () => {
      this.pintarNumeros();
      this.alCambiar();
    });
    this.area.addEventListener('scroll', () => {
      this.numeros.scrollTop = this.area.scrollTop;
      this.posicionarMarcas();
    });
    this.area.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        this.insertar('  ');
      }
    });
    this.pintarNumeros();
  }

  get valor(): string {
    return this.area.value;
  }

  set valor(texto: string) {
    this.area.value = texto;
    this.pintarNumeros();
    this.alCambiar();
  }

  get totalLineas(): number {
    return this.area.value.split('\n').length;
  }

  // Línea que está ejecutando el robot (amarilla)
  resaltarLinea(linea: number | null): void {
    this.lineaActual = linea;
    this.posicionarMarcas();
  }

  // Línea con el error (roja)
  marcarError(linea: number | null): void {
    this.lineaError = linea;
    this.posicionarMarcas();
    if (linea !== null) this.mostrarLinea(linea);
  }

  bloquear(bloqueado: boolean): void {
    this.area.readOnly = bloqueado;
  }

  // Escribe texto donde está el cursor (por ejemplo, para el botón "Insertar")
  insertar(texto: string): void {
    const { selectionStart: desde, selectionEnd: hasta, value } = this.area;
    this.area.value = value.slice(0, desde) + texto + value.slice(hasta);
    this.area.selectionStart = this.area.selectionEnd = desde + texto.length;
    this.area.focus();
    this.pintarNumeros();
    this.alCambiar();
  }

  private mostrarLinea(linea: number): void {
    const arriba = (linea - 1) * ALTO_LINEA;
    const visible = this.area.clientHeight;
    if (arriba < this.area.scrollTop) this.area.scrollTop = arriba;
    else if (arriba + ALTO_LINEA > this.area.scrollTop + visible) this.area.scrollTop = arriba + ALTO_LINEA - visible;
  }

  private pintarNumeros(): void {
    const total = this.totalLineas;
    this.numeros.textContent = '';
    for (let n = 1; n <= total; n++) this.numeros.appendChild(h('div', { class: 'editor-numero' }, n));
    this.posicionarMarcas();
  }

  private posicionarMarcas(): void {
    const poner = (marca: HTMLElement, linea: number | null) => {
      marca.style.display = linea === null || linea < 1 ? 'none' : 'block';
      if (linea !== null) marca.style.transform = `translateY(${(linea - 1) * ALTO_LINEA + 10 - this.area.scrollTop}px)`;
    };
    poner(this.marcaActual, this.lineaActual);
    poner(this.marcaError, this.lineaError);
  }
}
