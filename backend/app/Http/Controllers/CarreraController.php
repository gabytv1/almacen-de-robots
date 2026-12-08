<?php

namespace App\Http\Controllers;

use App\Models\Intento;
use App\Models\Pedido;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Elkin Salazar: carrera contra el robot de referencia (lectura).
 * Entrega las órdenes de los dos robots para que el navegador las reproduzca, una orden por turno.
 */
class CarreraController extends Controller
{
    public function show(Request $request, Pedido $pedido): JsonResponse
    {
        $usuario = $request->user();

        $consulta = Intento::where('usuario_id', $usuario->id)
            ->where('pedido_id', $pedido->id)
            ->where('resultado', 'entregado');

        // Sin ?intento=, corre el mejor intento entregado (más estrellas y menos batería)
        if ($request->filled('intento')) {
            $intento = (clone $consulta)->where('id', $request->query('intento'))->first();
            if (! $intento) {
                return response()->json(['message' => 'Ese intento no existe o no fue entregado.'], 404);
            }
        } else {
            $intento = $consulta->orderByDesc('estrellas')->orderBy('bateria_usada')->orderBy('id')->first();
            if (! $intento) {
                return response()->json(['message' => 'Supera este pedido para correr la carrera.'], 403);
            }
        }

        $referencia = $pedido->solucion_referencia;
        $totalRef = count($referencia);
        $totalJugador = count($intento->ordenes);
        $diferencia = abs($totalRef - $totalJugador);

        [$ganador, $mensaje] = match (true) {
            $totalRef === $totalJugador => ['empate', 'Empate perfecto'],
            $totalRef < $totalJugador => ['referencia', 'Ganó la referencia por ' . $diferencia . ($diferencia === 1 ? ' turno' : ' turnos')],
            default => ['jugador', 'Ganaste por ' . $diferencia . ($diferencia === 1 ? ' turno' : ' turnos')],
        };

        return response()->json([
            'pedido' => ['id' => $pedido->id, 'numero' => $pedido->numero, 'cliente' => $pedido->cliente],
            'cajas' => $pedido->cajas,
            'referencia' => ['ordenes' => $referencia, 'total' => $totalRef],
            'jugador' => [
                'intento_id' => $intento->id,
                'numero' => $intento->numero,
                'ordenes' => $intento->ordenes,
                'total' => $totalJugador,
            ],
            'turnos' => max($totalRef, $totalJugador),
            'resultado' => ['ganador' => $ganador, 'diferencia_turnos' => $diferencia, 'mensaje' => $mensaje],
        ]);
    }
}
