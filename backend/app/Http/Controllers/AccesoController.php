<?php

namespace App\Http\Controllers;

use App\Models\Usuario;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

// Ingreso con nombre de usuario (no cuenta como requerimiento, solo permite guardar el progreso)
class AccesoController extends Controller
{
    public function ingresar(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[A-Za-z0-9_áéíóúÁÉÍÓÚñÑ]+$/u'],
            'soy_docente' => ['sometimes', 'boolean'],
            'clave_docente' => ['nullable', 'string'],
        ]);

        $quiereSerDocente = $request->boolean('soy_docente');

        if ($quiereSerDocente && ! hash_equals((string) config('juego.clave_docente'), (string) ($datos['clave_docente'] ?? ''))) {
            return response()->json(['message' => 'La clave de docente no es correcta.'], 403);
        }

        $usuario = Usuario::firstOrCreate(
            ['nombre' => $datos['nombre']],
            ['rol' => $quiereSerDocente ? 'docente' : 'jugador']
        );

        if ($quiereSerDocente && ! $usuario->esDocente()) {
            $usuario->update(['rol' => 'docente']);
        }

        return response()->json([
            'usuario' => ['id' => $usuario->id, 'nombre' => $usuario->nombre, 'rol' => $usuario->rol],
            'creado' => $usuario->wasRecentlyCreated,
        ], $usuario->wasRecentlyCreated ? 201 : 200);
    }
}
