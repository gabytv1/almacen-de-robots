<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// Elkin Salazar: correr carrera (lectura)
class CarreraTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    private function entregar($ana, $pedido, string $limite): int
    {
        $id = $this->guardarIntento($ana, $pedido, $this->ordenesBurbuja($pedido->cajas, $limite));
        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosParaCalificar($pedido, $limite)])->assertOk();

        return $id;
    }

    public function test_hay_que_superar_el_pedido_para_correr_la_carrera(): void
    {
        $ana = $this->jugador();

        $this->como($ana)->getJson('/api/pedidos/' . $this->pedido(1)->id . '/carrera')->assertForbidden();
    }

    public function test_la_referencia_gana_por_6_turnos_contra_la_solucion_lenta(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);
        $this->entregar($ana, $pedido, 'n-1');

        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/carrera")
            ->assertOk()
            ->assertJsonPath('cajas', [5, 2, 8, 1, 4])
            ->assertJsonPath('referencia.total', 16)
            ->assertJsonPath('jugador.total', 22)
            ->assertJsonPath('turnos', 22)
            ->assertJsonPath('resultado.ganador', 'referencia')
            ->assertJsonPath('resultado.diferencia_turnos', 6)
            ->assertJsonPath('resultado.mensaje', 'Ganó la referencia por 6 turnos')
            ->assertJsonCount(16, 'referencia.ordenes')
            ->assertJsonCount(22, 'jugador.ordenes');
    }

    public function test_si_el_jugador_iguala_a_la_referencia_es_empate_perfecto(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);
        $this->entregar($ana, $pedido, 'n-1-i');

        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/carrera")
            ->assertOk()
            ->assertJsonPath('resultado.ganador', 'empate')
            ->assertJsonPath('resultado.mensaje', 'Empate perfecto');
    }

    public function test_por_defecto_corre_el_mejor_intento_y_se_puede_elegir_otro(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);
        $lento = $this->entregar($ana, $pedido, 'n-1');
        $this->entregar($ana, $pedido, 'n-1-i');

        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/carrera")->assertJsonPath('jugador.total', 16);
        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/carrera?intento={$lento}")->assertJsonPath('jugador.total', 22);
    }

    public function test_no_se_corre_la_carrera_con_el_intento_de_otra_persona(): void
    {
        $ana = $this->jugador('ana_dev');
        $beto = $this->jugador('beto_dev');
        $this->desbloquearHasta($ana, 2);
        $this->desbloquearHasta($beto, 2);
        $pedido = $this->pedido(2);
        $idAna = $this->entregar($ana, $pedido, 'n-1');

        $this->como($beto)->getJson("/api/pedidos/{$pedido->id}/carrera?intento={$idAna}")->assertNotFound();
    }
}
