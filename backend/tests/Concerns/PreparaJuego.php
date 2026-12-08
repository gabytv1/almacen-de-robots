<?php

namespace Tests\Concerns;

use App\Models\Pedido;
use App\Models\Progreso;
use App\Models\Usuario;
use Database\Seeders\PedidoSeeder;

// Ayudas comunes para las pruebas de los tres integrantes
trait PreparaJuego
{
    protected function sembrarPedidos(): void
    {
        $this->seed(PedidoSeeder::class);
    }

    protected function jugador(string $nombre = 'ana_dev'): Usuario
    {
        return Usuario::create(['nombre' => $nombre, 'rol' => 'jugador']);
    }

    protected function docente(string $nombre = 'profe_lp'): Usuario
    {
        return Usuario::create(['nombre' => $nombre, 'rol' => 'docente']);
    }

    // Hace la petición como ese usuario, esperando JSON
    protected function como(Usuario $usuario): static
    {
        return $this->withHeaders(['X-Usuario' => $usuario->nombre, 'Accept' => 'application/json']);
    }

    protected function pedido(int $numero): Pedido
    {
        return Pedido::where('numero', $numero)->firstOrFail();
    }

    // Deja superados los pedidos anteriores para que el pedido $numero esté disponible
    protected function desbloquearHasta(Usuario $usuario, int $numero): void
    {
        foreach (Pedido::where('numero', '<', $numero)->get() as $anterior) {
            Progreso::create([
                'usuario_id' => $usuario->id,
                'pedido_id' => $anterior->id,
                'mejor_estrellas' => 3,
                'mejor_bateria' => 10,
                'logrado_en' => now(),
            ]);
        }
    }

    /**
     * Las órdenes que generaría el código burbuja del jugador (lo que hace el Web Worker).
     * $limite es el límite del ciclo interno: 'n', 'n-1' o 'n-1-i'.
     */
    protected function ordenesBurbuja(array $cajas, string $limite = 'n-1-i'): array
    {
        $a = array_values($cajas);
        $n = count($a);
        $ordenes = [];

        for ($i = 0; $i < $n - 1; $i++) {
            $tope = match ($limite) {
                'n' => $n,
                'n-1' => $n - 1,
                default => $n - 1 - $i,
            };

            for ($j = 0; $j < $tope; $j++) {
                $ordenes[] = ['op' => 'comparar', 'i' => $j, 'j' => $j + 1];

                if ($j + 1 >= $n) {
                    return $ordenes; // el código se sale del arreglo: el navegador se detiene aquí
                }
                if ($a[$j] > $a[$j + 1]) {
                    $ordenes[] = ['op' => 'intercambiar', 'i' => $j, 'j' => $j + 1];
                    [$a[$j], $a[$j + 1]] = [$a[$j + 1], $a[$j]];
                }
            }
        }

        return $ordenes;
    }

    // Lo que enviaría el navegador para calificar: las órdenes del código en cada caso especial
    protected function casosParaCalificar(Pedido $pedido, string $limite = 'n-1-i'): array
    {
        return $pedido->casos()->where('tipo', '!=', 'principal')->get()
            ->map(fn ($caso) => ['caso_id' => $caso->id, 'ordenes' => $this->ordenesBurbuja($caso->cajas, $limite)])
            ->all();
    }

    // Guarda un intento por la API y devuelve su id
    protected function guardarIntento(Usuario $usuario, Pedido $pedido, array $ordenes, array $extra = []): int
    {
        $respuesta = $this->como($usuario)->postJson("/api/pedidos/{$pedido->id}/intentos", [
            'codigo' => 'function ordenar(robot) { /* ... */ }',
            'ordenes' => $ordenes,
        ] + $extra);
        $respuesta->assertCreated();

        return $respuesta->json('intento.id');
    }
}
