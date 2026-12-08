<?php

namespace Tests\Unit;

use App\Services\GeneradorReferencia;
use App\Services\SimuladorAlmacen;
use PHPUnit\Framework\TestCase;

class SimuladorAlmacenTest extends TestCase
{
    private SimuladorAlmacen $simulador;

    protected function setUp(): void
    {
        $this->simulador = new SimuladorAlmacen();
    }

    public function test_cuenta_comparaciones_e_intercambios(): void
    {
        $estado = $this->simulador->ejecutar([2, 1], [
            ['op' => 'comparar', 'i' => 0, 'j' => 1],
            ['op' => 'intercambiar', 'i' => 0, 'j' => 1],
        ]);

        $this->assertSame([1, 2], $estado['principal']);
        $this->assertSame(1, $estado['comparaciones']);
        $this->assertSame(1, $estado['intercambios']);
        $this->assertSame(2, $estado['total']);
        $this->assertNull($estado['error']);
    }

    public function test_detecta_el_error_de_indice_como_en_el_prototipo(): void
    {
        // Burbuja con límite "n": falla en la orden 8, después de 7 órdenes
        $cajas = [5, 2, 8, 1, 4];
        $ordenes = [
            ['op' => 'comparar', 'i' => 0, 'j' => 1], ['op' => 'intercambiar', 'i' => 0, 'j' => 1],
            ['op' => 'comparar', 'i' => 1, 'j' => 2],
            ['op' => 'comparar', 'i' => 2, 'j' => 3], ['op' => 'intercambiar', 'i' => 2, 'j' => 3],
            ['op' => 'comparar', 'i' => 3, 'j' => 4], ['op' => 'intercambiar', 'i' => 3, 'j' => 4],
            ['op' => 'comparar', 'i' => 4, 'j' => 5],
        ];

        $estado = $this->simulador->ejecutar($cajas, $ordenes);

        $this->assertSame(7, $estado['total']);
        $this->assertSame(8, $estado['orden_error']);
        $this->assertStringContainsString('error de índice', $estado['error']);
        $this->assertSame([2, 5, 1, 4, 8], $estado['principal']);
        $this->assertFalse($this->simulador->quedoOrdenado($cajas, $estado));
    }

    public function test_rechaza_una_orden_que_el_pedido_no_permite(): void
    {
        $estado = $this->simulador->ejecutar([2, 1], [['op' => 'intercambiar', 'i' => 0, 'j' => 1]], ['comparar']);

        $this->assertNotNull($estado['error']);
        $this->assertSame(0, $estado['total']);
    }

    public function test_rechaza_ordenes_sobre_posiciones_vacias(): void
    {
        $estado = $this->simulador->ejecutar([3, 1], [
            ['op' => 'guardar', 'i' => 0, 'k' => 0],
            ['op' => 'comparar', 'i' => 0, 'j' => 1],
        ]);

        $this->assertStringContainsString('no hay caja', $estado['error']);
    }

    public function test_no_da_por_ordenado_si_queda_algo_en_la_repisa_auxiliar(): void
    {
        $estado = $this->simulador->ejecutar([1], [['op' => 'guardar', 'i' => 0, 'k' => 0]]);

        $this->assertFalse($this->simulador->quedoOrdenado([1], $estado));
    }

    public function test_el_arreglo_vacio_ya_esta_ordenado(): void
    {
        $estado = $this->simulador->ejecutar([], []);

        $this->assertTrue($this->simulador->quedoOrdenado([], $estado));
    }

    public function test_merge_sort_con_repisa_auxiliar_deja_las_cajas_ordenadas(): void
    {
        $cajas = [5, 2, 8, 1, 4, 7, 3, 6];
        $ordenes = (new GeneradorReferencia())->generar('merge', $cajas);

        $estado = $this->simulador->ejecutar($cajas, $ordenes);

        $this->assertTrue($this->simulador->quedoOrdenado($cajas, $estado));
        $this->assertSame([1, 2, 3, 4, 5, 6, 7, 8], $estado['principal']);
    }
}
