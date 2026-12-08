<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ReglasOrdenes;
use App\Models\Intento;
use App\Models\Pedido;
use App\Models\PistaVista;
use App\Services\DesbloqueoPedidos;
use App\Services\SimuladorAlmacen;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * César Balladares: intentos del jugador.
 *   - Guardar intento (escritura): store
 *   - Ver reporte de intentos (lectura): index y show
 */
class IntentoController extends Controller
{
    use ReglasOrdenes;

    // Guarda el código y las órdenes que generó el robot. Los números los cuenta el servidor.
    public function store(Request $request, Pedido $pedido, DesbloqueoPedidos $desbloqueo, SimuladorAlmacen $simulador): JsonResponse
    {
        $usuario = $request->user();

        if ($desbloqueo->estadoDe($usuario, $pedido) === 'bloqueado') {
            return response()->json(['message' => 'Este pedido todavía está bloqueado. Supera el anterior para jugarlo.'], 403);
        }

        $datos = $request->validate([
            'codigo' => ['required', 'string', 'max:20000'],
            'error' => ['nullable', 'string', 'max:255'], // error de ejecución que detectó el navegador
            ...$this->reglasOrdenes('ordenes'),
        ]);

        // Si el robot gastó más órdenes que su batería, se detiene al agotarse
        $ordenes = $datos['ordenes'];
        $sinBateria = count($ordenes) > $pedido->bateria;
        if ($sinBateria) {
            $ordenes = array_slice($ordenes, 0, $pedido->bateria);
        }

        $estado = $simulador->ejecutar($pedido->cajas, $ordenes, $this->ordenesPermitidas($pedido->funciones_permitidas));

        [$resultado, $mensaje] = match (true) {
            $estado['error'] !== null => ['error', $estado['error']],
            ! empty($datos['error']) => ['error', $datos['error']],
            $sinBateria => ['sin_bateria', 'El robot se quedó sin batería antes de ordenar las cajas.'],
            default => ['pendiente', null],
        };

        $intento = Intento::create([
            'usuario_id' => $usuario->id,
            'pedido_id' => $pedido->id,
            'numero' => (Intento::where('usuario_id', $usuario->id)->where('pedido_id', $pedido->id)->max('numero') ?? 0) + 1,
            'codigo' => $datos['codigo'],
            'ordenes' => $ordenes,
            'comparaciones' => $estado['comparaciones'],
            'intercambios' => $estado['intercambios'],
            'bateria_usada' => $estado['total'],
            'pistas_usadas' => PistaVista::where('usuario_id', $usuario->id)->where('pedido_id', $pedido->id)->count(),
            'resultado' => $resultado,
            'mensaje_error' => $mensaje,
        ]);

        return response()->json([
            'intento' => $this->resumen($intento, $pedido),
            'siguiente_paso' => $resultado === 'pendiente' ? "POST /api/intentos/{$intento->id}/calificar" : null,
        ], 201);
    }

    // Reporte: todos los intentos del jugador en un pedido, comparados con la referencia
    public function index(Request $request, Pedido $pedido): JsonResponse
    {
        $intentos = Intento::where('usuario_id', $request->user()->id)
            ->where('pedido_id', $pedido->id)
            ->orderBy('numero')
            ->get();

        $entregados = $intentos->where('resultado', 'entregado');
        $mejor = $entregados->sortBy([['estrellas', 'desc'], ['bateria_usada', 'asc']])->first();

        return response()->json([
            'intentos' => $intentos->map(fn (Intento $i) => $this->resumen($i, $pedido))->values(),
            'resumen' => [
                'total_intentos' => $intentos->count(),
                'referencia_ordenes' => $pedido->referenciaOrdenes(),
                'bateria_total' => $pedido->bateria,
                'mejor_intento' => $mejor?->numero,
                'bateria_ahorrada' => ($entregados->count() > 1 && $mejor)
                    ? $entregados->max('bateria_usada') - $mejor->bateria_usada
                    : 0,
            ],
        ]);
    }

    // Un intento con su código (solo se muestra, nunca se ejecuta)
    public function show(Request $request, Intento $intento): JsonResponse
    {
        if ($intento->usuario_id !== $request->user()->id) {
            return response()->json(['message' => 'Ese intento es de otra persona.'], 403);
        }

        return response()->json([
            'intento' => $this->resumen($intento, $intento->pedido) + [
                'codigo' => $intento->codigo,
                'casos_fallidos' => $intento->casos_fallidos ?? [],
            ],
        ]);
    }

    private function resumen(Intento $intento, Pedido $pedido): array
    {
        return [
            'id' => $intento->id,
            'numero' => $intento->numero,
            'resultado' => $intento->resultado,
            'mensaje_error' => $intento->mensaje_error,
            'comparaciones' => $intento->comparaciones,
            'intercambios' => $intento->intercambios,
            'bateria_usada' => $intento->bateria_usada,
            'bateria_total' => $pedido->bateria,
            'diferencia_con_referencia' => $intento->bateria_usada - $pedido->referenciaOrdenes(),
            'pistas_usadas' => $intento->pistas_usadas,
            'estrellas' => $intento->estrellas,
            'fecha' => $intento->created_at?->toIso8601String(),
        ];
    }
}
