<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ReglasOrdenes;
use App\Models\Intento;
use App\Models\Pedido;
use App\Models\Progreso;
use App\Services\CalculadoraEstrellas;
use App\Services\DesbloqueoPedidos;
use App\Services\SimuladorAlmacen;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Elkin Salazar: calificar y guardar el progreso (escritura).
 * Valida el intento con los casos de prueba, calcula las estrellas y registra el progreso.
 */
class CalificacionController extends Controller
{
    use ReglasOrdenes;

    public function store(
        Request $request,
        Intento $intento,
        SimuladorAlmacen $simulador,
        CalculadoraEstrellas $calculadora,
        DesbloqueoPedidos $desbloqueo
    ): JsonResponse {
        $usuario = $request->user();

        if ($intento->usuario_id !== $usuario->id) {
            return response()->json(['message' => 'Ese intento es de otra persona.'], 403);
        }
        if ($intento->resultado !== 'pendiente') {
            return response()->json(['message' => "Este intento no se puede calificar (resultado: {$intento->resultado})."], 409);
        }

        $pedido = $intento->pedido()->with('casos')->first();
        $permitidas = $this->ordenesPermitidas($pedido->funciones_permitidas);

        // Para cada caso especial el navegador envía las órdenes que generó el código del jugador
        $datos = $request->validate([
            'casos' => ['present', 'array'],
            'casos.*.caso_id' => ['required', 'integer'],
            ...$this->reglasOrdenes('casos.*.ordenes'),
        ]);
        $enviados = collect($datos['casos'])->keyBy('caso_id');

        $faltan = $pedido->casos->where('tipo', '!=', 'principal')->filter(fn ($c) => ! $enviados->has($c->id));
        if ($faltan->isNotEmpty()) {
            return response()->json([
                'message' => 'Faltan casos de prueba por enviar.',
                'errors' => ['casos' => ['Faltan: ' . $faltan->pluck('tipo')->implode(', ')]],
            ], 422);
        }

        // Se valida cada caso: el principal con las órdenes del intento y los demás con las enviadas
        $resultados = [];
        $fallidos = [];
        foreach ($pedido->casos as $caso) {
            $ordenes = $caso->tipo === 'principal' ? $intento->ordenes : $enviados[$caso->id]['ordenes'];
            $estado = $simulador->ejecutar($caso->cajas, $ordenes, $permitidas);
            // En los casos especiales solo importa que queden ordenados; la batería cuenta en el caso principal
            $paso = $simulador->quedoOrdenado($caso->cajas, $estado);

            if (! $paso) {
                $fallidos[] = $caso->id;
            }

            $resultados[] = [
                'caso_id' => $caso->id,
                'tipo' => $caso->tipo,
                'paso' => $paso,
                'mensaje' => $paso ? null : ($estado['error'] ?? 'Las cajas no quedaron ordenadas.'),
                'tip' => $paso ? null : "/api/pedidos/{$pedido->id}/casos/{$caso->id}/tip",
            ];
        }

        $estrellas = 0;
        if (! $fallidos) {
            $estrellas = $calculadora->calcular($intento->bateria_usada, $pedido->referenciaOrdenes(), $pedido->bateria, $intento->pistas_usadas);
        }

        $intento->update([
            'estrellas' => $estrellas,
            'resultado' => $fallidos ? 'incorrecto' : 'entregado',
            'casos_fallidos' => $fallidos,
        ]);

        if ($estrellas > 0) {
            $this->guardarMejor($intento);
        }

        return response()->json([
            'intento' => [
                'id' => $intento->id,
                'numero' => $intento->numero,
                'resultado' => $intento->resultado,
                'estrellas' => $estrellas,
                'bateria_usada' => $intento->bateria_usada,
                'bateria_sobrante' => $pedido->bateria - $intento->bateria_usada,
                'referencia_ordenes' => $pedido->referenciaOrdenes(),
                'pistas_usadas' => $intento->pistas_usadas,
            ],
            'casos' => $resultados,
            'progreso' => $this->resumenProgreso($usuario, $desbloqueo),
        ]);
    }

    // Se guarda solo si es mejor: más estrellas o, con las mismas, menos batería usada
    private function guardarMejor(Intento $intento): void
    {
        $actual = Progreso::where('usuario_id', $intento->usuario_id)->where('pedido_id', $intento->pedido_id)->first();

        $esMejor = ! $actual
            || $intento->estrellas > $actual->mejor_estrellas
            || ($intento->estrellas === $actual->mejor_estrellas && $intento->bateria_usada < $actual->mejor_bateria);

        if ($esMejor) {
            Progreso::updateOrCreate(
                ['usuario_id' => $intento->usuario_id, 'pedido_id' => $intento->pedido_id],
                [
                    'mejor_estrellas' => $intento->estrellas,
                    'mejor_bateria' => $intento->bateria_usada,
                    'mejor_intento_id' => $intento->id,
                    'logrado_en' => now(),
                ]
            );
        }
    }

    private function resumenProgreso($usuario, DesbloqueoPedidos $desbloqueo): array
    {
        $progresos = Progreso::where('usuario_id', $usuario->id)->get();
        $estados = $desbloqueo->estados($usuario);
        $siguienteId = collect($estados)->search(fn ($e) => $e['estado'] === 'disponible');

        return [
            'niveles_superados' => $progresos->count(),
            'estrellas_totales' => $progresos->sum('mejor_estrellas'),
            'estrellas_maximas' => Pedido::count() * 3,
            'algoritmos_desbloqueados' => $desbloqueo->algoritmosDesbloqueados($usuario),
            'siguiente_pedido' => $siguienteId !== false ? Pedido::find($siguienteId)?->numero : null,
        ];
    }
}
