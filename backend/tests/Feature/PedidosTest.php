<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// Fátima Torres: registrar pedido (escritura) y consultar pedido (lectura)
class PedidosTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    private function datosPedido(array $cambios = []): array
    {
        return $cambios + [
            'cliente' => 'Carla',
            'oficio' => 'Zapatería',
            'historia' => 'Los zapatos están mezclados por tallas.',
            'mision' => 'Ordena los zapatos de menor a mayor talla.',
            'etapa' => 'aprendiz',
            'algoritmo' => 'burbuja',
            'codigo_inicial' => "function ordenar(robot) {\n}",
            'funciones_permitidas' => ['cantidad', 'comparar', 'intercambiar'],
            'cajas' => [5, 2, 8, 1, 4],
            'pistas' => ['Primera pista', 'Segunda pista', 'Tercera pista'],
        ];
    }

    public function test_un_docente_registra_un_pedido_completo(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido())
            ->assertCreated()
            ->assertJsonPath('pedido.numero', 7)
            ->assertJsonPath('pedido.referencia_ordenes', 16)
            ->assertJsonPath('pedido.bateria', 24)
            ->assertJsonCount(6, 'pedido.casos')
            ->assertJsonPath('pedido.pistas.3', 'Tercera pista');

        $this->assertDatabaseCount('pedidos', 7);
        $this->assertDatabaseHas('pistas', ['orden' => 2, 'texto' => 'Segunda pista']);
        $this->assertDatabaseHas('casos_prueba', ['tipo' => 'vacio']);
    }

    public function test_el_docente_puede_elegir_la_bateria_y_los_tips(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido(['bateria' => 40, 'tips' => ['vacio' => 'Ojo con el arreglo vacío']]))
            ->assertCreated()
            ->assertJsonPath('pedido.bateria', 40)
            ->assertJsonPath('pedido.tips.vacio', 'Ojo con el arreglo vacío');
    }

    public function test_un_jugador_no_puede_registrar_pedidos(): void
    {
        $this->como($this->jugador())->postJson('/api/pedidos', $this->datosPedido())->assertForbidden();
        $this->assertDatabaseCount('pedidos', 6);
    }

    public function test_valida_los_campos_del_pedido(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido([
            'historia' => str_repeat('a', 201),
            'etapa' => 'maestro',
            'pistas' => ['solo una'],
            'cajas' => [5],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['historia', 'etapa', 'pistas', 'cajas']);
    }

    public function test_rechaza_una_bateria_que_no_alcanza_para_la_referencia(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido(['bateria' => 10]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['bateria']);
    }

    public function test_rechaza_una_solucion_de_referencia_que_no_ordena(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido(['solucion_referencia' => [['op' => 'comparar', 'i' => 0, 'j' => 1]]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['solucion_referencia']);
    }

    public function test_merge_sort_exige_las_funciones_de_la_repisa_auxiliar(): void
    {
        $this->como($this->docente())->postJson('/api/pedidos', $this->datosPedido(['algoritmo' => 'merge']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['funciones_permitidas']);
    }

    public function test_la_lista_de_pedidos_muestra_el_estado_de_cada_uno(): void
    {
        $ana = $this->jugador();

        $this->como($ana)->getJson('/api/pedidos')
            ->assertOk()
            ->assertJsonCount(6, 'pedidos')
            ->assertJsonPath('pedidos.0.estado', 'disponible')
            ->assertJsonPath('pedidos.1.estado', 'bloqueado')
            ->assertJsonPath('estrellas_totales', 0)
            ->assertJsonPath('estrellas_maximas', 18);
    }

    public function test_al_superar_pedidos_se_desbloquean_los_siguientes(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 3);

        $this->como($ana)->getJson('/api/pedidos')
            ->assertJsonPath('pedidos.0.estado', 'completado')
            ->assertJsonPath('pedidos.1.estado', 'completado')
            ->assertJsonPath('pedidos.1.estrellas', 3)
            ->assertJsonPath('pedidos.2.estado', 'disponible')
            ->assertJsonPath('pedidos.3.estado', 'bloqueado')
            ->assertJsonPath('estrellas_totales', 6);
    }

    public function test_consulta_la_mision_el_codigo_inicial_y_las_cajas(): void
    {
        $respuesta = $this->como($this->jugador())->getJson('/api/pedidos/' . $this->pedido(1)->id);

        $respuesta->assertOk()
            ->assertJsonPath('pedido.cliente', 'Doña Rosa')
            ->assertJsonPath('pedido.etapa', 'aprendiz')
            ->assertJsonPath('pedido.cajas', [4, 2, 5, 1, 3])
            ->assertJsonPath('pedido.pistas_total', 3)
            ->assertJsonPath('pedido.pistas_usadas', 0)
            ->assertJsonStructure(['pedido' => ['mision', 'codigo_inicial', 'funciones_permitidas', 'bateria', 'casos']]);

        // El jugador no ve la solución de referencia, las pistas ni los tips
        $respuesta->assertJsonMissingPath('pedido.referencia_ordenes')->assertJsonMissingPath('pedido.pistas')->assertJsonMissingPath('pedido.tips');
    }

    public function test_un_pedido_bloqueado_no_se_abre_pero_el_docente_si_puede(): void
    {
        $id = $this->pedido(4)->id;

        $this->como($this->jugador())->getJson("/api/pedidos/{$id}")->assertForbidden();
        $this->como($this->docente())->getJson("/api/pedidos/{$id}")->assertOk()->assertJsonStructure(['pedido' => ['referencia_ordenes', 'pistas', 'tips']]);
    }

    public function test_los_seis_pedidos_sembrados_tienen_una_referencia_que_cabe_en_la_bateria(): void
    {
        foreach (\App\Models\Pedido::all() as $pedido) {
            $this->assertLessThanOrEqual($pedido->bateria, $pedido->referenciaOrdenes(), "Pedido {$pedido->numero}");
            $this->assertCount(3, $pedido->pistas);
            $this->assertCount(6, $pedido->casos);
        }
    }
}
