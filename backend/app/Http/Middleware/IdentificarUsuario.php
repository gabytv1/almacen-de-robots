<?php

namespace App\Http\Middleware;

use App\Models\Usuario;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Identifica al jugador por el encabezado X-Usuario (su nombre de usuario).
 * El ingreso no tiene contraseña porque no es parte del alcance del proyecto.
 */
class IdentificarUsuario
{
    public function handle(Request $request, Closure $next): Response
    {
        $nombre = trim((string) $request->header('X-Usuario'));
        $usuario = $nombre !== '' ? Usuario::where('nombre', $nombre)->first() : null;

        if (! $usuario) {
            return response()->json([
                'message' => 'Ingresa primero con tu nombre de usuario (POST /api/ingresar) y envía el encabezado X-Usuario.',
            ], 401);
        }

        $request->setUserResolver(fn () => $usuario);

        return $next($request);
    }
}
