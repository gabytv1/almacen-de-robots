<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ReglasOrdenes;
use App\Models\CasoPrueba;
use App\Models\Pedido;
use App\Models\Pista;
use App\Models\PistaVista;
use App\Services\DesbloqueoPedidos;
use App\Services\GeneradorCasos;
use App\Services\GeneradorReferencia;
use App\Services\SimuladorAlmacen;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Fátima Torres: pedidos de clientes.
 *   - Registrar pedido (escritura): store
 *   - Consultar pedido (lectura): index y show
 */
class PedidoController extends Controller
{
    use ReglasOrdenes;

    // Registrar pedido (solo docentes)
    public function store(Request $request, GeneradorReferencia $generador, GeneradorCasos $generadorCasos, SimuladorAlmacen $simulador): JsonResponse
    {
        $datos = $request->validate([
            'cliente' => ['required', 'string', 'max:60'],
            'oficio' => ['required', 'string', 'max:60'],
            'historia' => ['required', 'string', 'max:200'],
            'mision' => ['required', 'string', 'max:600'],
            'etapa' => ['required', Rule::in(['aprendiz', 'intermedio', 'experto'])],
            'algoritmo' => ['required', Rule::in(['burbuja', 'insercion', 'merge'])],
            'codigo_inicial' => ['nullable', 'string', 'max:5000'],
            'funciones_permitidas' => ['required', 'array', 'min:1'],
            'funciones_permitidas.*' => ['string', Rule::in(array_merge(['cantidad'], SimuladorAlmacen::ORDENES))],
            'cajas' => ['required', 'array', 'min:2', 'max:' . config('juego.max_cajas')],
            'cajas.*' => ['integer', 'between:1,99'],
            'bateria' => ['nullable', 'integer', 'min:1', 'max:1000'],
            'pistas' => ['required', 'array', 'size:3'],
            'pistas.*' => ['required', 'string', 'max:250'],
            'tips' => ['nullable', 'array'],
            'tips.*' => ['string', 'max:200'],
            ...($request->has('solucion_referencia') ? $this->reglasOrdenes('solucion_referencia') : []),
        ]);

        $cajas = array_values($datos['cajas']);

        // La solución de referencia se genera sola, salvo que el docente envíe la suya
        $referencia = $datos['solucion_referencia'] ?? $generador->generar($datos['algoritmo'], $cajas);
        $estado = $simulador->ejecutar($cajas, $referencia);

        if (! $simulador->quedoOrdenado($cajas, $estado)) {
            return response()->json([
                'message' => 'La solución de referencia no deja las cajas ordenadas.',
                'errors' => ['solucion_referencia' => [$estado['error'] ?? 'Las cajas no quedan ordenadas.']],
            ], 422);
        }

        $usadas = array_unique(array_column($referencia, 'op'));
        $faltan = array_diff($usadas, $datos['funciones_permitidas']);
        if ($faltan) {
            return response()->json([
                'message' => 'Faltan funciones permitidas para este algoritmo.',
                'errors' => ['funciones_permitidas' => ['Agrega: ' . implode(', ', $faltan)]],
            ], 422);
        }

        $bateria = $datos['bateria'] ?? (int) ceil(count($referencia) * config('juego.factor_bateria'));
        if ($bateria < count($referencia)) {
            return response()->json([
                'message' => 'La batería no alcanza para la solución de referencia.',
                'errors' => ['bateria' => ['Debe ser al menos ' . count($referencia) . '.']],
            ], 422);
        }

        $pedido = DB::transaction(function () use ($datos, $cajas, $referencia, $bateria, $generadorCasos) {
            $pedido = Pedido::create([
                'numero' => (Pedido::max('numero') ?? 0) + 1,
                'cliente' => $datos['cliente'],
                'oficio' => $datos['oficio'],
                'historia' => $datos['historia'],
                'mision' => $datos['mision'],
                'etapa' => $datos['etapa'],
                'algoritmo' => $datos['algoritmo'],
                'codigo_inicial' => $datos['codigo_inicial'] ?? null,
                'funciones_permitidas' => array_values($datos['funciones_permitidas']),
                'cajas' => $cajas,
                'bateria' => $bateria,
                'solucion_referencia' => $referencia,
            ]);

            foreach ($datos['pistas'] as $i => $texto) {
                Pista::create(['pedido_id' => $pedido->id, 'orden' => $i + 1, 'texto' => $texto]);
            }

            foreach ($generadorCasos->paraPedido($cajas, $datos['tips'] ?? []) as $caso) {
                CasoPrueba::create($caso + ['pedido_id' => $pedido->id]);
            }

            return $pedido;
        });

        return response()->json(['pedido' => $this->detalle($pedido->fresh(['casos', 'pistas']), true)], 201);
    }

    // Lista de pedidos con el estado de cada uno para quien consulta
    public function index(Request $request, DesbloqueoPedidos $desbloqueo): JsonResponse
    {
        $estados = $desbloqueo->estados($request->user());
        $pedidos = Pedido::orderBy('numero')->get();

        $lista = $pedidos->map(fn (Pedido $p) => [
            'id' => $p->id,
            'numero' => $p->numero,
            'cliente' => $p->cliente,
            'oficio' => $p->oficio,
            'historia' => $p->historia,
            'etapa' => $p->etapa,
            'algoritmo' => $p->algoritmo,
            'estado' => $estados[$p->id]['estado'],
            'estrellas' => $estados[$p->id]['estrellas'],
        ]);

        return response()->json([
            'pedidos' => $lista,
            'estrellas_totales' => $lista->sum('estrellas'),
            'estrellas_maximas' => $pedidos->count() * 3,
        ]);
    }

    // Misión, código inicial, cajas y funciones de un pedido
    public function show(Request $request, Pedido $pedido, DesbloqueoPedidos $desbloqueo): JsonResponse
    {
        $usuario = $request->user();

        if (! $usuario->esDocente() && $desbloqueo->estadoDe($usuario, $pedido) === 'bloqueado') {
            return response()->json(['message' => 'Este pedido todavía está bloqueado. Supera el anterior para abrirlo.'], 403);
        }

        $pedido->load(['casos', 'pistas']);
        $detalle = $this->detalle($pedido, $usuario->esDocente());
        $detalle['pistas_usadas'] = PistaVista::where('usuario_id', $usuario->id)->where('pedido_id', $pedido->id)->count();

        return response()->json(['pedido' => $detalle]);
    }

    // El jugador no ve la solución de referencia ni los tips. El docente sí.
    private function detalle(Pedido $pedido, bool $esDocente): array
    {
        $datos = [
            'id' => $pedido->id,
            'numero' => $pedido->numero,
            'cliente' => $pedido->cliente,
            'oficio' => $pedido->oficio,
            'historia' => $pedido->historia,
            'mision' => $pedido->mision,
            'etapa' => $pedido->etapa,
            'algoritmo' => $pedido->algoritmo,
            'codigo_inicial' => $pedido->codigo_inicial,
            'funciones_permitidas' => $pedido->funciones_permitidas,
            'cajas' => $pedido->cajas,
            'bateria' => $pedido->bateria,
            'pistas_total' => $pedido->pistas->count(),
            'casos' => $pedido->casos->map(fn ($c) => ['id' => $c->id, 'tipo' => $c->tipo])->all(),
        ];

        if ($esDocente) {
            $datos['referencia_ordenes'] = $pedido->referenciaOrdenes();
            $datos['pistas'] = $pedido->pistas->pluck('texto', 'orden')->all();
            $datos['tips'] = $pedido->casos->pluck('tip', 'tipo')->all();
        }

        return $datos;
    }
}
