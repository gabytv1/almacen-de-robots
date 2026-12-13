# Frontend de El almacén de robots

Interfaz del juego hecha en **TypeScript** sin frameworks: la persona escribe JavaScript, el código corre en un **Web Worker** con batería y el robot grúa lo ejecuta animado en un **Canvas**. Cubre el flujo completo del prototipo: ingreso, pedidos, taller, resultado, mis intentos, ranking, carrera y registrar pedido.

## Cómo ejecutarlo

Requisitos: Node.js 22 o superior.

```bash
cd frontend
npm install
npm start
```

`npm start` compila con `tsc` y abre un servidor estático en `http://localhost:5173`. Para solo compilar: `npm run build`. Para correr las pruebas: `npm test`.

Si se entra como docente, la clave de desarrollo es `docente2026`.

## Datos de ejemplo o backend real

Por defecto el frontend usa una **API simulada dentro del navegador** (`src/api/simulada.ts`): tiene los mismos 6 pedidos del seeder, las mismas reglas de batería, estrellas, pistas, desbloqueo, ranking y carrera, y guarda el progreso en `localStorage`. Así el juego se prueba sin levantar el backend.

Para hablar con el backend de Laravel (carpeta `../backend`), se abre el frontend con la dirección de la API en la URL:

```
http://localhost:5173/?api=http://127.0.0.1:8000
```

La capa real (`src/api/real.ts`) usa las mismas rutas y el encabezado `X-Usuario` del backend. Está cubierta por una prueba con un `fetch` falso, pero **todavía no se probó contra el backend en marcha**. Si el navegador bloquea las peticiones por CORS, hay que permitir el origen del frontend en el backend (`php artisan config:publish cors`).

## Cómo se ejecuta el código del jugador

1. `src/juego/clienteWorker.ts` crea un Web Worker y le manda el código, las cajas, las funciones permitidas y la batería.
2. `src/juego/worker.ts` bloquea `fetch`, `XMLHttpRequest` y `WebSocket`, y llama a `src/juego/ejecutor.ts`.
3. El ejecutor evalúa el código, entrega al jugador un objeto `robot` y **solo anota las órdenes** (comparar, intercambiar, mover, guardar, devolver, compararAux). Cada orden gasta 1 de batería; si se acaba, el robot se detiene.
4. Los errores se muestran con su línea (sintaxis, ejecución, índice fuera de rango, hueco sin completar). Un ciclo infinito se corta a los 3 segundos.
5. La lista de órdenes se guarda como intento y se reproduce en el Canvas (`almacenCanvas.ts` y `reproductor.ts`). El backend (o la API simulada) vuelve a simular todo para calificar.

## Organización

```
frontend/
├── index.html          Página única (hash router)
├── servidor.mjs        Servidor estático para pruebas locales
├── src/
│   ├── main.ts         Router, barra superior y sesión
│   ├── tipos.ts        Tipos compartidos y reglas del juego
│   ├── ui.ts           Ayudas para armar la página (h, iconos, estrellas, ventana emergente)
│   ├── estilos.css     Estilos de todas las pantallas
│   ├── motor/          Simulador de órdenes, referencia, casos de prueba y estrellas
│   ├── juego/          Editor, Web Worker, ejecutor, Canvas y reproductor
│   ├── api/            Interfaz de la API, datos de ejemplo, API simulada y API real
│   └── pantallas/      Ingreso, pedidos, taller, resultado, intentos, ranking, carrera y registrar
└──pruebas/            41 pruebas con node:test
```

## Pantallas y responsables

| Pantalla o pieza | Ruta | Responsable |
|---|---|---|
| Ingreso | `#/ingreso` | César |
| Editor de código y ejecución en Web Worker con batería | `#/taller/:id` | César |
| Mis intentos (reporte con gráfica de batería) | `#/intentos` | César |
| Pedidos del día | `#/pedidos` | Fátima |
| Misión, pistas y tips (panel del taller) | `#/taller/:id` | Fátima |
| Animación del robot con Canvas | `#/taller/:id` | Fátima |
| Registrar pedido (docente) | `#/registrar` | Fátima |
| Resultado y calificación con estrellas | ventana al entregar | Elkin |
| Ranking global y por pedido | `#/ranking` | Elkin |
| Carrera con dos robots | `#/carrera/:id` | Elkin |

## Pendiente

- Cambiar el editor propio (textarea con números de línea) por **CodeMirror** y empaquetar con **Vite**. En el entorno donde se armó este avance no se podían instalar paquetes, por eso se compila con `tsc` y no se agregó ninguna librería.
- Probar la conexión con el backend real y ajustar lo que aparezca.
