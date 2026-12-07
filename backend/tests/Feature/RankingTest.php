<?php

namespace Tests\Feature;

use App\Models\Progreso;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// Elkin Salazar: ver ranking (lectura)
class RankingTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    private function progreso($usuario, int $numeroPedido, int $estrellas, int $bateria, string $cuando = '2026-12-01 10:00:00'): void
    {
        Progreso::create([
            'usuario_id' => $usuario->id,
            'pedido_id' => $this->pedido($numeroPedido)->id,
            'mejor_estrellas' => $estrellas,
            'mejor_bateria' => $bateria,
            'logrado_en' => Carbon::parse($cuando),
        ]);
    }

    public function test_el_ranking_global_ordena_por_estrellas_y_luego_por_bateria(): void
    {
        [$mari, $kevin, $leo] = [$this->jugador('mari_dev'), $this->jugador('kevin_p'), $this->jugador('leo_s')];
        $this->progreso($mari, 1, 3, 10);
        $this->progreso($mari, 2, 3, 16);
        $this->progreso($kevin, 1, 3, 12);
        $this->progreso($kevin, 2, 3, 20);   // mismas 6 estrellas que mari, pero más batería
        $this->progreso($leo, 1, 2, 5);

        $this->como($leo)->getJson('/api/ranking')
            ->assertOk()
            ->assertJsonPath('alcance', 'global')
            ->assertJsonPath('ranking.0.jugador', 'mari_dev')
            ->assertJsonPath('ranking.0.estrellas', 6)
            ->assertJsonPath('ranking.0.pedidos', 2)
            ->assertJsonPath('ranking.0.bateria_usada', 26)
            ->assertJsonPath('ranking.1.jugador', 'kevin_p')
            ->assertJsonPath('ranking.2.jugador', 'leo_s')
            ->assertJsonPath('ranking.2.tu', true)
            ->assertJsonPath('tu_posicion', 3);
    }

    public function test_en_empate_total_gana_quien_lo_logro_primero(): void
    {
        [$ana, $beto] = [$this->jugador('ana_dev'), $this->jugador('beto_dev')];
        $this->progreso($beto, 1, 3, 10, '2026-12-01 09:00:00');
        $this->progreso($ana, 1, 3, 10, '2026-12-01 08:00:00');

        $this->como($ana)->getJson('/api/ranking')
            ->assertJsonPath('ranking.0.jugador', 'ana_dev')
            ->assertJsonPath('ranking.1.jugador', 'beto_dev');
    }

    public function test_el_ranking_por_pedido_solo_cuenta_ese_pedido(): void
    {
        [$ana, $beto, $carla] = [$this->jugador('ana_dev'), $this->jugador('beto_dev'), $this->jugador('carla_q')];
        $this->progreso($ana, 1, 3, 10);
        $this->progreso($ana, 2, 3, 16);
        $this->progreso($beto, 2, 3, 15);
        $this->progreso($carla, 2, 1, 22);

        $id = $this->pedido(2)->id;
        $this->como($ana)->getJson("/api/ranking?alcance=pedido&pedido={$id}")
            ->assertOk()
            ->assertJsonPath('pedido', 2)
            ->assertJsonCount(3, 'ranking')
            ->assertJsonPath('ranking.0.jugador', 'beto_dev')
            ->assertJsonPath('ranking.0.bateria_usada', 15)
            ->assertJsonPath('ranking.1.jugador', 'ana_dev')
            ->assertJsonPath('ranking.2.jugador', 'carla_q')
            ->assertJsonPath('tu_posicion', 2);
    }

    public function test_el_ranking_por_pedido_exige_un_pedido_valido(): void
    {
        $ana = $this->jugador();

        $this->como($ana)->getJson('/api/ranking?alcance=pedido')->assertUnprocessable()->assertJsonValidationErrors(['pedido']);
        $this->como($ana)->getJson('/api/ranking?alcance=pedido&pedido=999')->assertUnprocessable();
    }

    public function test_sin_progreso_el_ranking_esta_vacio(): void
    {
        $this->como($this->jugador())->getJson('/api/ranking')->assertOk()->assertJsonCount(0, 'ranking')->assertJsonPath('tu_posicion', null);
    }
}
