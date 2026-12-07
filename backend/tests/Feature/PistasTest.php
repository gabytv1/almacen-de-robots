<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// Fátima Torres: pistas una por una y tips de los casos que fallan
class PistasTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    public function test_las_pistas_se_entregan_una_por_una(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente")
            ->assertCreated()
            ->assertJsonPath('pista.orden', 1)
            ->assertJsonPath('pistas_usadas', 1)
            ->assertJsonPath('maximo_estrellas', 3);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente")
            ->assertCreated()
            ->assertJsonPath('pista.orden', 2)
            ->assertJsonPath('pista.texto', 'Usa robot.comparar(j, j + 1) para saber si están al revés y robot.intercambiar(j, j + 1) para cambiarlas.');
    }

    public function test_la_tercera_pista_pide_confirmacion_porque_limita_las_estrellas(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente");
        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente");

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente")
            ->assertStatus(409)
            ->assertJsonPath('requiere_confirmacion', true)
            ->assertJsonPath('message', 'Si ves esta pista, podrás ganar máximo 2 estrellas.');

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente", ['confirmar' => true])
            ->assertCreated()
            ->assertJsonPath('pista.orden', 3)
            ->assertJsonPath('maximo_estrellas', 2);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente", ['confirmar' => true])->assertStatus(409);
    }

    public function test_cada_jugador_lleva_sus_propias_pistas(): void
    {
        $ana = $this->jugador('ana_dev');
        $beto = $this->jugador('beto_dev');
        $pedido = $this->pedido(1);
        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente");

        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/pistas")->assertJsonPath('pistas_usadas', 1)->assertJsonCount(1, 'pistas');
        $this->como($beto)->getJson("/api/pedidos/{$pedido->id}/pistas")->assertJsonPath('pistas_usadas', 0);
    }

    public function test_no_se_piden_pistas_de_un_pedido_bloqueado(): void
    {
        $this->como($this->jugador())->postJson('/api/pedidos/' . $this->pedido(4)->id . '/pistas/siguiente')->assertForbidden();
    }

    public function test_el_tip_solo_aparece_si_el_ultimo_intento_fallo_en_ese_caso(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $caso = $pedido->casos()->where('tipo', 'unico')->first();

        // Antes de fallar no se muestra
        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/casos/{$caso->id}/tip")->assertForbidden();

        // Un intento que no ordena nada falla en los casos con cajas desordenadas
        $id = $this->guardarIntento($ana, $pedido, []);
        $respuesta = $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosVacios($pedido)])->assertOk();
        $unico = collect($respuesta->json('casos'))->firstWhere('tipo', 'inverso');
        $this->assertFalse($unico['paso']);

        $inverso = $pedido->casos()->where('tipo', 'inverso')->first();
        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/casos/{$inverso->id}/tip")
            ->assertOk()
            ->assertJsonPath('caso.tipo', 'inverso')
            ->assertJsonStructure(['tip']);

        // El caso de una sola caja sí pasa (ya está ordenado), así que su tip sigue oculto
        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/casos/{$caso->id}/tip")->assertForbidden();
    }

    public function test_un_caso_de_otro_pedido_no_se_acepta(): void
    {
        $ana = $this->jugador();
        $caso = $this->pedido(2)->casos()->first();

        $this->como($ana)->getJson('/api/pedidos/' . $this->pedido(1)->id . "/casos/{$caso->id}/tip")->assertNotFound();
    }

    private function casosVacios($pedido): array
    {
        return $pedido->casos()->where('tipo', '!=', 'principal')->get()
            ->map(fn ($c) => ['caso_id' => $c->id, 'ordenes' => []])->all();
    }
}
