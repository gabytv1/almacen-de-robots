<?php

namespace App\Http\Controllers;

use App\Models\CasoPrueba;
use App\Models\Intento;
use App\Models\Pedido;
use App\Models\Pista;
use App\Models\PistaVista;
use App\Services\DesbloqueoPedidos;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Fátima Torres: pistas y tips de un pedido.
 *   - Pistas ya abiertas (lectura): index
 *   - Pedir la siguiente pista (lectura que registra el uso): siguiente
 *   - Tip de un caso que falló (lectura): tip
 */
class PistaController extends Controller
{
    // Pistas que el jugador ya abrió en este pedido
    public function index(Request $request, Pedido $pedido): JsonResponse
    {
        $vistas = PistaVista::where('usuario_id', $request->user()->id)->where('pedido_id', $pedido->id)->pluck('orden');
        $pistas = Pista::where('pedido_id', $pedido->id)->whereIn('orden', $vistas)->orderBy('orden')->get(['orden', 'texto']);

        return response()->json(['pistas' => $pistas, 'pistas_usadas' => $pistas->count(), 'pistas_total' => 3]);
    }

    // Entrega las pistas una por una. Para la tercera hay que confirmar, porque limita las estrellas.
    public function siguiente(Request $request, Pedido $pedido, DesbloqueoPedidos $desbloqueo): JsonResponse
    {
        $usuario = $request->user();

        if ($desbloqueo->estadoDe($usuario, $pedido) === 'bloqueado') {
            return response()->json(['message' => 'Este pedido todavía está bloqueado.'], 403);
        }

        $abiertas = PistaVista::where('usuario_id', $usuario->id)->where('pedido_id', $pedido->id)->max('orden') ?? 0;
        $siguiente = $abiertas + 1;

        if ($siguiente > 3) {
            return response()->json(['message' => 'Ya abriste las 3 pistas de este pedido.'], 409);
        }

        if ($siguiente === 3 && ! $request->boolean('confirmar')) {
            return response()->json([
                'message' => 'Si ves esta pista, podrás ganar máximo 2 estrellas.',
                'requiere_confirmacion' => true,
            ], 409);
        }

        $pista = Pista::where('pedido_id', $pedido->id)->where('orden', $siguiente)->firstOrFail();
        PistaVista::create(['usuario_id' => $usuario->id, 'pedido_id' => $pedido->id, 'orden' => $siguiente]);

        return response()->json([
            'pista' => ['orden' => $pista->orden, 'texto' => $pista->texto],
            'pistas_usadas' => $siguiente,
            'maximo_estrellas' => $siguiente >= 3 ? 2 : 3,
        ], 201);
    }

    // El tip solo se muestra si el último intento del jugador falló en ese caso
    public function tip(Request $request, Pedido $pedido, CasoPrueba $caso): JsonResponse
    {
        if ($caso->pedido_id !== $pedido->id) {
            return response()->json(['message' => 'Ese caso no pertenece a este pedido.'], 404);
        }

        $ultimo = Intento::where('usuario_id', $request->user()->id)
            ->where('pedido_id', $pedido->id)
            ->orderByDesc('id')
            ->first();

        if (! $ultimo || ! in_array($caso->id, $ultimo->casos_fallidos ?? [], true)) {
            return response()->json(['message' => 'El tip aparece cuando tu último intento falla en este caso.'], 403);
        }

        return response()->json(['caso' => ['id' => $caso->id, 'tipo' => $caso->tipo], 'tip' => $caso->tip]);
    }
}
