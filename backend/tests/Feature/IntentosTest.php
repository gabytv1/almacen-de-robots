<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// César Balladares: guardar intento (escritura) y ver reporte de intentos (lectura)
class IntentosTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    public function test_guarda_un_intento_y_el_servidor_cuenta_las_ordenes(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", [
            'codigo' => 'function ordenar(robot) { ... }',
            'ordenes' => $this->ordenesBurbuja($pedido->cajas, 'n-1-i'),
        ])
            ->assertCreated()
            ->assertJsonPath('intento.numero', 1)
            ->assertJsonPath('intento.resultado', 'pendiente')
            ->assertJsonPath('intento.comparaciones', 10)
            ->assertJsonPath('intento.intercambios', 6)
            ->assertJsonPath('intento.bateria_usada', 16)
            ->assertJsonPath('intento.bateria_total', 24);

        $this->assertDatabaseHas('intentos', ['usuario_id' => $ana->id, 'pedido_id' => $pedido->id, 'bateria_usada' => 16]);
    }

    public function test_error_de_indice_se_guarda_como_error_con_7_ordenes_gastadas(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", [
            'codigo' => 'for (let j = 0; j < n; j++) { ... }',
            'ordenes' => $this->ordenesBurbuja($pedido->cajas, 'n'),
        ])
            ->assertCreated()
            ->assertJsonPath('intento.resultado', 'error')
            ->assertJsonPath('intento.bateria_usada', 7)
            ->assertJsonPath('intento.comparaciones', 4)
            ->assertJsonPath('intento.intercambios', 3)
            ->assertJsonPath('siguiente_paso', null);
    }

    public function test_un_error_de_ejecucion_del_navegador_queda_registrado(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", [
            'codigo' => 'robot.volar();',
            'ordenes' => [],
            'error' => 'robot.volar no es una función (línea 1)',
        ])
            ->assertCreated()
            ->assertJsonPath('intento.resultado', 'error')
            ->assertJsonPath('intento.mensaje_error', 'robot.volar no es una función (línea 1)');
    }

    public function test_el_robot_se_detiene_cuando_se_agota_la_bateria(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1); // batería 24 en este pedido: sobra con 40 órdenes
        $ordenes = array_fill(0, 40, ['op' => 'comparar', 'i' => 0, 'j' => 1]);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", ['codigo' => 'while(true){}', 'ordenes' => $ordenes])
            ->assertCreated()
            ->assertJsonPath('intento.resultado', 'sin_bateria')
            ->assertJsonPath('intento.bateria_usada', $pedido->bateria);
    }

    public function test_los_intentos_se_numeran_y_cuentan_las_pistas_abiertas(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente")->assertCreated();

        $this->guardarIntento($ana, $pedido, []);
        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", ['codigo' => 'x', 'ordenes' => []])
            ->assertJsonPath('intento.numero', 2)
            ->assertJsonPath('intento.pistas_usadas', 1);
    }

    public function test_no_se_puede_jugar_un_pedido_bloqueado(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(3);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", ['codigo' => 'x', 'ordenes' => []])
            ->assertForbidden();
    }

    public function test_pide_identificarse_con_el_encabezado(): void
    {
        $pedido = $this->pedido(1);

        $this->postJson("/api/pedidos/{$pedido->id}/intentos", ['codigo' => 'x', 'ordenes' => []])->assertUnauthorized();
    }

    public function test_valida_los_datos_del_intento(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);

        $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/intentos", ['ordenes' => [['op' => 'volar']]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['codigo', 'ordenes.0.op']);
    }

    public function test_el_reporte_compara_los_intentos_con_la_referencia(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);

        foreach (['n', 'n-1', 'n-1-i'] as $limite) {
            $id = $this->guardarIntento($ana, $pedido, $this->ordenesBurbuja($pedido->cajas, $limite));
            if ($limite !== 'n') {
                $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosParaCalificar($pedido, $limite)])->assertOk();
            }
        }

        $this->como($ana)->getJson("/api/pedidos/{$pedido->id}/intentos")
            ->assertOk()
            ->assertJsonCount(3, 'intentos')
            ->assertJsonPath('intentos.0.resultado', 'error')
            ->assertJsonPath('intentos.0.bateria_usada', 7)
            ->assertJsonPath('intentos.1.bateria_usada', 22)
            ->assertJsonPath('intentos.1.estrellas', 1)
            ->assertJsonPath('intentos.2.bateria_usada', 16)
            ->assertJsonPath('intentos.2.estrellas', 3)
            ->assertJsonPath('intentos.2.diferencia_con_referencia', 0)
            ->assertJsonPath('resumen.referencia_ordenes', 16)
            ->assertJsonPath('resumen.mejor_intento', 3)
            ->assertJsonPath('resumen.bateria_ahorrada', 6);
    }

    public function test_el_reporte_solo_muestra_los_intentos_de_quien_consulta(): void
    {
        $ana = $this->jugador('ana_dev');
        $beto = $this->jugador('beto_dev');
        $pedido = $this->pedido(1);
        $this->guardarIntento($ana, $pedido, []);

        $this->como($beto)->getJson("/api/pedidos/{$pedido->id}/intentos")->assertJsonCount(0, 'intentos');
    }

    public function test_se_puede_ver_el_codigo_de_un_intento_propio_pero_no_ajeno(): void
    {
        $ana = $this->jugador('ana_dev');
        $beto = $this->jugador('beto_dev');
        $id = $this->guardarIntento($ana, $this->pedido(1), []);

        $this->como($ana)->getJson("/api/intentos/{$id}")->assertOk()->assertJsonPath('intento.codigo', 'function ordenar(robot) { /* ... */ }');
        $this->como($beto)->getJson("/api/intentos/{$id}")->assertForbidden();
    }
}
