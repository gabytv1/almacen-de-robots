# El almacén de robots

Juego educativo web donde la persona escribe código JavaScript para dirigir a un robot grúa que ordena cajas en un almacén. Cada pedido enseña un algoritmo de ordenamiento (burbuja, inserción y merge sort).

Proyecto final de la materia **Lenguajes de Programación (LP)**, PAO II - 2026.

**Integrantes:** César Balladares, Fátima Torres y Elkin Salazar.

## Estructura del repositorio

```
almacen-de-robots/
├── backend/     API REST en Laravel 12 (PHP 8.2 o superior) con MySQL   <- Avance 1
└── frontend/    Interfaz en TypeScript con Web Worker y Canvas               <- Avance 2
```

## Avance 2: Frontend

Interfaz en TypeScript (sin frameworks) con las pantallas del prototipo. El código del jugador corre en un **Web Worker** con batería, y el robot grúa lo ejecuta animado en un **Canvas**. Por defecto usa datos de ejemplo dentro del navegador, y con `?api=http://127.0.0.1:8000` se conecta al backend (esa conexión aún no se probó). El repositorio sigue siendo uno solo: el frontend vive en la carpeta `frontend/`, al lado de `backend/`.

```bash
cd frontend
npm install
npm start        # abre http://localhost:5173
npm test         # compila y corre las 41 pruebas
```

Detalles, organización por responsable y lo que queda pendiente (CodeMirror y Vite) en [`frontend/README.md`](frontend/README.md).

## Avance 1: Backend

La API recibe las órdenes que genera el código del jugador, **vuelve a simular el tablero en el servidor** (no confía en lo que diga el navegador) y calcula batería, estrellas, progreso, ranking y carrera contra el robot de referencia.

### Requisitos

- PHP 8.2 o superior con las extensiones habituales de Laravel (mbstring, xml, pdo_mysql, pdo_sqlite)
- Composer 2
- MySQL 8 (o MariaDB). Para probar sin MySQL se puede usar SQLite.

### Instalación

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
```

Con MySQL: crear la base `almacen_robots` y revisar `DB_USERNAME` y `DB_PASSWORD` en el `.env`.

```sql
CREATE DATABASE almacen_robots CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Con SQLite (alternativa rápida): en el `.env` dejar solo `DB_CONNECTION=sqlite`, borrar las líneas `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` y crear el archivo vacío `database/database.sqlite`.

Luego crear las tablas y cargar los 6 pedidos del prototipo:

```bash
php artisan migrate --seed
php artisan serve
```

La API queda en `http://127.0.0.1:8000/api`.

### Pruebas automáticas

```bash
vendor/bin/phpunit --testdox
```

Son 72 pruebas (334 aserciones). Usan SQLite en memoria, así que no tocan la base de datos real.

### Cómo se identifica la persona

No hay contraseñas. La persona entra con un nombre de usuario (`POST /api/ingresar`) y después envía ese nombre en el encabezado `X-Usuario` en cada petición. Para actuar como docente se envía `soy_docente: true` y la `clave_docente` (variable `CLAVE_DOCENTE` del `.env`, por defecto `docente2026` solo para desarrollo).

### Endpoints

| Método | Ruta | Qué hace | Responsable |
|---|---|---|---|
| POST | `/api/ingresar` | Ingreso con nombre de usuario (jugador o docente) | César |
| POST | `/api/pedidos/{pedido}/intentos` | Guarda un intento y cuenta las órdenes en el servidor | César |
| GET | `/api/pedidos/{pedido}/intentos` | Reporte de intentos comparados con la referencia | César |
| GET | `/api/intentos/{intento}` | Detalle de un intento (con su código) | César |
| GET | `/api/pedidos` | Lista de pedidos con su estado (bloqueado, disponible, completado) | Fátima |
| GET | `/api/pedidos/{pedido}` | Datos de un pedido | Fátima |
| POST | `/api/pedidos` | Registra un pedido nuevo (solo docente) | Fátima |
| GET | `/api/pedidos/{pedido}/pistas` | Pistas ya vistas | Fátima |
| POST | `/api/pedidos/{pedido}/pistas/siguiente` | Muestra la siguiente pista (la tercera pide `confirmar: true`) | Fátima |
| GET | `/api/pedidos/{pedido}/casos/{caso}/tip` | Tip de un caso, solo si el último intento falló en él | Fátima |
| POST | `/api/intentos/{intento}/calificar` | Valida los casos de prueba, da estrellas y guarda el progreso | Elkin |
| GET | `/api/ranking` | Ranking global (`?alcance=pedido&pedido=1` para uno solo) | Elkin |
| GET | `/api/pedidos/{pedido}/carrera` | Carrera contra el robot de referencia | Elkin |

Ejemplos de cuerpos de petición en `backend/docs/ejemplos/`. También hay una colección lista para importar en Postman: `backend/docs/postman/Almacen_de_robots.postman_collection.json`.

### Reglas del juego que implementa el servidor

- **Batería:** cada orden del robot gasta 1 de batería. Si se acaba, el robot se detiene.
- **Estrellas:** 3 si usa las órdenes de la referencia o menos; 2 si se pasa hasta un 25 %; 1 si entrega dentro de la batería; 0 si no ordena bien los casos.
- **Pistas:** se muestran una por una. Ver la tercera limita el máximo a 2 estrellas.
- **Desbloqueo:** el primer pedido está disponible; cada pedido siguiente se abre al superar el anterior.
- **Ranking:** más estrellas primero, luego menos batería, y en empate gana quien lo logró antes.

### Organización del código

```
backend/app/
├── Http/Controllers/   Un controlador por función (Acceso, Pedido, Pista, Intento, Calificacion, Ranking, Carrera)
├── Http/Middleware/    IdentificarUsuario (X-Usuario) y SoloDocente
├── Models/             Usuario, Pedido, CasoPrueba, Pista, PistaVista, Intento, Progreso
└── Services/           SimuladorAlmacen, GeneradorReferencia, GeneradorCasos, CalculadoraEstrellas, DesbloqueoPedidos
```
