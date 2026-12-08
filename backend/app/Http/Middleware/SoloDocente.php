<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

// Solo deja pasar a docentes (por ejemplo, para registrar pedidos)
class SoloDocente
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->esDocente()) {
            return response()->json(['message' => 'Solo un docente puede hacer esto.'], 403);
        }

        return $next($request);
    }
}
