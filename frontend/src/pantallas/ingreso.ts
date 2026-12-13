import type { Contexto } from '../main.js';
import { ErrorApi } from '../tipos.js';
import { h, icono } from '../ui.js';

// César Balladares: ingreso con nombre de usuario (sin contraseña) y acceso de docente con clave.
export async function pantallaIngreso(ctx: Contexto): Promise<void> {
  const { api, raiz } = ctx;

  const nombre = h('input', { id: 'nombre', name: 'nombre', type: 'text', autocomplete: 'username', maxlength: '30', placeholder: 'por ejemplo: ana_dev', required: true });
  const esDocente = h('input', { id: 'docente', type: 'checkbox', name: 'soy_docente' });
  const clave = h('input', { id: 'clave', name: 'clave_docente', type: 'password', autocomplete: 'off', placeholder: 'Clave de docente' });
  const campoClave = h('div', { class: 'campo', hidden: true }, h('label', { for: 'clave' }, 'Clave de docente'), clave);
  const error = h('p', { class: 'campo-error', role: 'alert', hidden: true });
  const boton = h('button', { class: 'boton primario ancho', type: 'submit' }, 'Entrar al almacén', icono('flecha', 16));

  esDocente.addEventListener('change', () => {
    campoClave.hidden = !esDocente.checked;
    if (esDocente.checked) clave.focus();
  });

  const formulario = h(
    'form',
    {
      class: 'tarjeta ingreso',
      novalidate: true,
      onsubmit: async (e: Event) => {
        e.preventDefault();
        error.hidden = true;
        boton.disabled = true;
        try {
          await api.ingresar(nombre.value, esDocente.checked ? clave.value : undefined);
          ctx.guardarSesion();
          ctx.ir('/pedidos');
        } catch (fallo) {
          error.hidden = false;
          error.textContent = fallo instanceof ErrorApi ? fallo.message : 'No se pudo entrar. Intenta de nuevo.';
        } finally {
          boton.disabled = false;
        }
      },
    },
    h('p', { class: 'sobretitulo' }, 'Antes de empezar'),
    h('h1', { class: 'titulo' }, 'Entra al almacén', h('span', { class: 'punto' }, '.')),
    h('p', { class: 'subtitulo' }, 'No hay contraseñas: tu nombre de usuario sirve para guardar tu progreso y tus intentos.'),
    h('div', { class: 'campo' }, h('label', { for: 'nombre' }, 'Nombre de usuario'), nombre, h('small', null, 'Entre 3 y 30 letras, números o guion bajo.')),
    h('label', { class: 'casilla', for: 'docente' }, esDocente, ' Soy docente (puedo registrar pedidos)'),
    campoClave,
    error,
    boton,
    h('p', { class: 'nota' }, api.modo === 'simulada' ? 'Datos de ejemplo: tu progreso se guarda solo en este navegador.' : 'Conectado al backend de Laravel.'),
  );

  raiz.appendChild(h('div', { class: 'centro' }, formulario));
  nombre.focus();
}
