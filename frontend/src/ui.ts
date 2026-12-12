// Ayudas pequeñas para armar la página sin librerías.

export type Hijo = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  atributos: Record<string, unknown> | null = null,
  ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave === 'class') el.className = String(valor);
    else if (clave.startsWith('on') && typeof valor === 'function') el.addEventListener(clave.slice(2).toLowerCase(), valor as EventListener);
    else if (clave === 'value' && 'value' in el) (el as unknown as HTMLInputElement).value = String(valor);
    else if (valor === true) el.setAttribute(clave, '');
    else el.setAttribute(clave, String(valor));
  }
  agregar(el, hijos);
  return el;
}

export function agregar(padre: Node, hijos: Hijo[]): void {
  for (const hijo of hijos) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    padre.appendChild(typeof hijo === 'object' ? hijo : document.createTextNode(String(hijo)));
  }
}

export function vaciar(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

// Iconos simples (trazo, 24x24)
const ICONOS: Record<string, string> = {
  rayo: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  codigo: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  caja: '<path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  circuloCheck: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  alerta: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  bombilla: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  jugar: '<path d="M7 5v14l12-7z"/>',
  paso: '<path d="M6 5v14l9-7zM18 5v14"/>',
  pausa: '<path d="M8 5v14M16 5v14"/>',
  reiniciar: '<path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4"/>',
  velocidad: '<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/>',
  flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  atras: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  copa: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"/>',
  escudo: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  consola: '<path d="m5 8 4 4-4 4M12 16h7"/>',
  cerrar: '<path d="m6 6 12 12M18 6 6 18"/>',
  ruta: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
};

export function icono(nombre: keyof typeof ICONOS | string, tamano = 18): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(tamano));
  svg.setAttribute('height', String(tamano));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icono');
  svg.innerHTML = ICONOS[nombre] ?? '';
  return svg;
}

export function estrella(llena: boolean, tamano = 18): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(tamano));
  svg.setAttribute('height', String(tamano));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('estrella', llena ? 'llena' : 'vacia');
  svg.innerHTML = '<path d="m12 2.8 2.7 5.8 6.3.7-4.7 4.3 1.3 6.3L12 16.7 6.4 20l1.3-6.3L3 9.3l6.3-.7z" stroke-linejoin="round"/>';
  return svg;
}

export function estrellas(cantidad: number, total = 3, tamano = 18): HTMLElement {
  const fila = h('span', { class: 'estrellas', role: 'img', 'aria-label': `${cantidad} de ${total} estrellas` });
  for (let n = 1; n <= total; n++) fila.appendChild(estrella(n <= cantidad, tamano));
  return fila;
}

// Ventana emergente sencilla
export function abrirModal(contenido: HTMLElement, alCerrar?: () => void): { cerrar(): void } {
  const fondo = h('div', { class: 'modal-fondo', role: 'dialog', 'aria-modal': 'true' });
  const caja = h('div', { class: 'modal' }, contenido);
  fondo.appendChild(caja);

  const cerrar = () => {
    document.removeEventListener('keydown', tecla);
    fondo.remove();
    alCerrar?.();
  };
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') cerrar();
  };
  fondo.addEventListener('click', (e) => {
    if (e.target === fondo) cerrar();
  });
  document.addEventListener('keydown', tecla);
  document.body.appendChild(fondo);
  return { cerrar };
}

export const ETAPA: Record<string, string> = { aprendiz: 'Aprendiz', intermedio: 'Intermedio', experto: 'Experto' };
export const ALGORITMO: Record<string, string> = { burbuja: 'Burbuja', insercion: 'Inserción', merge: 'Merge sort' };

export const dos = (n: number) => String(n).padStart(2, '0');
