import { crearApi, type Api } from './api/index.js';
import { ErrorApi } from './tipos.js';
import { h, icono, vaciar } from './ui.js';
import { pantallaCarrera } from './pantallas/carrera.js';
import { pantallaIngreso } from './pantallas/ingreso.js';
import { pantallaIntentos } from './pantallas/intentos.js';
import { pantallaPedidos } from './pantallas/pedidos.js';
import { pantallaRanking } from './pantallas/ranking.js';
import { pantallaRegistrar } from './pantallas/registrar.js';
import { pantallaTaller } from './pantallas/taller.js';

export interface Contexto {
  api: Api;
  raiz: HTMLElement;
  ir(ruta: string): void;
  guardarSesion(): void;
}

// Devuelve, si hace falta, una función que limpia lo que dejó la pantalla (animaciones, etc.)
type Pantalla = (ctx: Contexto, parametros: string[]) => Promise<void | (() => void)>;

const RUTAS: { patron: RegExp; pantalla: Pantalla; publica?: boolean; nav: string; ancha?: boolean }[] = [
  { patron: /^\/ingreso$/, pantalla: pantallaIngreso, publica: true, nav: '' },
  { patron: /^\/pedidos$/, pantalla: pantallaPedidos, nav: 'pedidos' },
  { patron: /^\/taller\/(\d+)$/, pantalla: pantallaTaller, nav: 'pedidos', ancha: true },
  { patron: /^\/intentos(?:\/(\d+))?$/, pantalla: pantallaIntentos, nav: 'intentos', ancha: true },
  { patron: /^\/ranking$/, pantalla: pantallaRanking, nav: 'ranking' },
  { patron: /^\/carrera\/(\d+)$/, pantalla: pantallaCarrera, nav: 'intentos' },
  { patron: /^\/registrar$/, pantalla: pantallaRegistrar, nav: 'registrar' },
];

const LLAVE_SESION = 'almacen.sesion';

function leerSesion(): { nombre: string; rol: 'jugador' | 'docente' } | null {
  try {
    const guardada = localStorage.getItem(LLAVE_SESION);
    return guardada ? JSON.parse(guardada) : null;
  } catch {
    return null;
  }
}

function iniciar(): void {
  const api = crearApi();
  const barra = document.getElementById('barra')!;
  const raiz = document.getElementById('app')!;

  const sesionGuardada = leerSesion();
  if (sesionGuardada) api.restaurar(sesionGuardada);

  const ir = (ruta: string) => {
    if (location.hash === `#${ruta}`) void mostrar();
    else location.hash = ruta;
  };

  const ctx: Contexto = {
    api,
    raiz,
    ir,
    guardarSesion() {
      try {
        const sesion = api.usuarioActual();
        if (sesion) localStorage.setItem(LLAVE_SESION, JSON.stringify(sesion));
        else localStorage.removeItem(LLAVE_SESION);
      } catch {
        // sin almacenamiento: la sesión dura mientras la página esté abierta
      }
    },
  };

  let limpiar: (() => void) | void;
  let version = 0;

  function pintarBarra(activa: string): void {
    vaciar(barra);
    const sesion = api.usuarioActual();
    const enlace = (clave: string, ruta: string, texto: string) =>
      h('a', { href: `#${ruta}`, class: clave === activa ? 'activo' : '' }, texto);

    barra.appendChild(
      h(
        'div',
        { class: 'barra-interior' },
        h('a', { class: 'marca', href: '#/pedidos' }, h('span', { class: 'marca-icono' }, icono('caja', 16)), 'El almacén de robots'),
        sesion
          ? h(
              'nav',
              { class: 'barra-nav', 'aria-label': 'Principal' },
              enlace('pedidos', '/pedidos', 'Pedidos'),
              enlace('intentos', '/intentos', 'Mis intentos'),
              enlace('ranking', '/ranking', 'Ranking'),
              sesion.rol === 'docente' ? enlace('registrar', '/registrar', 'Registrar pedido') : null,
            )
          : null,
        sesion
          ? h(
              'div',
              { class: 'barra-usuario' },
              h('span', { class: 'usuario-nombre' }, sesion.nombre),
              sesion.rol === 'docente' ? h('span', { class: 'pildora' }, 'Docente') : null,
              api.modo === 'simulada' ? h('span', { class: 'pildora suave', title: 'Datos de ejemplo guardados en este navegador' }, 'Demo') : h('span', { class: 'pildora verde' }, 'Backend'),
              h(
                'button',
                {
                  class: 'enlace-boton',
                  type: 'button',
                  onclick: () => {
                    api.salir();
                    ctx.guardarSesion();
                    ir('/ingreso');
                  },
                },
                'Salir',
              ),
            )
          : null,
      ),
    );
  }

  async function mostrar(): Promise<void> {
    const miVersion = ++version;
    if (typeof limpiar === 'function') limpiar();
    limpiar = undefined;

    const ruta = location.hash.replace(/^#/, '') || '/pedidos';
    const encontrada = RUTAS.map((r) => ({ r, m: r.patron.exec(ruta) })).find((x) => x.m);

    if (!encontrada) {
      ir('/pedidos');
      return;
    }
    if (!encontrada.r.publica && !api.usuarioActual()) {
      ir('/ingreso');
      return;
    }

    pintarBarra(encontrada.r.nav);
    vaciar(raiz);
    raiz.className = encontrada.r.ancha ? 'pagina ancha' : 'pagina';
    raiz.appendChild(h('p', { class: 'cargando', role: 'status' }, 'Cargando…'));

    try {
      const contenido = h('div', { class: 'pantalla' });
      const ctxPantalla: Contexto = { ...ctx, raiz: contenido };
      const resultado = await encontrada.r.pantalla(ctxPantalla, encontrada.m!.slice(1));
      if (miVersion !== version) {
        if (typeof resultado === 'function') resultado();
        return;
      }
      vaciar(raiz);
      raiz.appendChild(contenido);
      limpiar = resultado;
    } catch (e) {
      if (miVersion !== version) return;
      if (e instanceof ErrorApi && e.estado === 401) {
        api.salir();
        ctx.guardarSesion();
        ir('/ingreso');
        return;
      }
      const mensaje = e instanceof Error ? e.message : 'Algo salió mal.';
      vaciar(raiz);
      raiz.appendChild(
        h(
          'div',
          { class: 'aviso error', role: 'alert' },
          h('strong', null, 'No se pudo abrir esta pantalla. '),
          mensaje,
          h('div', { class: 'aviso-acciones' }, h('a', { class: 'boton', href: '#/pedidos' }, 'Volver a pedidos')),
        ),
      );
    }
  }

  window.addEventListener('hashchange', () => void mostrar());
  void mostrar();
}

iniciar();
