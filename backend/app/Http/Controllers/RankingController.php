<?php

namespace App\Http\Controllers;

use App\Models\Pedido;
use App\Models\Progreso;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Elkin Salazar: ranking (lectura).
 * Orden: más estrellas; en empate, menos batería usada; en empate total, quien lo logró primero.
 */
class RankingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'alcance' => ['nullable', 'in:global,pedido'],
            'pedido' => ['required_if:alcance,pedido', 'nullable', 'integer', 'exists:pedidos,id'],
        ]);

        $alcance = $datos['alcance'] ?? 'global';

        if ($alcance === 'pedido') {
            $filas = Progreso::query()
                ->join('usuarios', 'usuarios.id', '=', 'progresos.usuario_id')
                ->where('progresos.pedido_id', $datos['pedido'])
                ->select('usuarios.nombre', 'progresos.mejor_estrellas as estrellas', 'progresos.mejor_bateria as bateria')
                ->orderByDesc('progresos.mejor_estrellas')
                ->orderBy('progresos.mejor_bateria')
                ->orderBy('progresos.logrado_en')
                ->orderBy('progresos.id')
                ->limit(50)
                ->get();
        } else {
            $filas = Progreso::query()
                ->join('usuarios', 'usuarios.id', '=', 'progresos.usuario_id')
                ->selectRaw('usuarios.nombre as nombre, SUM(progresos.mejor_estrellas) as estrellas, COUNT(progresos.id) as pedidos, SUM(progresos.mejor_bateria) as bateria, MAX(progresos.logrado_en) as ultimo_logro')
                ->groupBy('usuarios.id', 'usuarios.nombre')
                ->orderByDesc('estrellas')
                ->orderBy('bateria')
                ->orderBy('ultimo_logro')
                ->orderBy('usuarios.id')
                ->limit(50)
                ->get();
        }

        $yo = $request->user()->nombre;
        $ranking = $filas->values()->map(function ($fila, $i) use ($alcance, $yo) {
            $fila = [
                'posicion' => $i + 1,
                'jugador' => $fila->nombre,
                'estrellas' => (int) $fila->estrellas,
                'bateria_usada' => (int) $fila->bateria,
            ] + ($alcance === 'global' ? ['pedidos' => (int) $fila->pedidos] : []);

            return $fila + ['tu' => $fila['jugador'] === $yo];
        });

        return response()->json([
            'alcance' => $alcance,
            'pedido' => $alcance === 'pedido' ? Pedido::find($datos['pedido'])?->numero : null,
            'ranking' => $ranking,
            'tu_posicion' => $ranking->firstWhere('tu', true)['posicion'] ?? null,
            'nota' => 'Ranking referencial: el código se ejecuta en el navegador.',
        ]);
    }
}
