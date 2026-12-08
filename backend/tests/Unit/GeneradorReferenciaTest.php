<?php

namespace Tests\Unit;

use App\Services\GeneradorReferencia;
use App\Services\SimuladorAlmacen;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class GeneradorReferenciaTest extends TestCase
{
    public static function algoritmos(): array
    {
        return [['burbuja'], ['insercion'], ['merge']];
    }

    #[DataProvider('algoritmos')]
    public function test_ordena_distintos_arreglos(string $algoritmo): void
    {
        $generador = new GeneradorReferencia();
        $simulador = new SimuladorAlmacen();

        $casos = [[], [7], [2, 1], [1, 2, 3, 4], [4, 3, 2, 1], [3, 1, 3, 2, 1], [5, 2, 8, 1, 4], [9, 4, 7, 1, 8, 2, 6, 3, 5, 5]];

        foreach ($casos as $cajas) {
            $estado = $simulador->ejecutar($cajas, $generador->generar($algoritmo, $cajas));
            $this->assertTrue($simulador->quedoOrdenado($cajas, $estado), "{$algoritmo} falló con " . json_encode($cajas));
        }
    }

    public function test_burbuja_del_pedido_2_usa_16_ordenes(): void
    {
        $ordenes = (new GeneradorReferencia())->generar('burbuja', [5, 2, 8, 1, 4]);
        $estado = (new SimuladorAlmacen())->ejecutar([5, 2, 8, 1, 4], $ordenes);

        $this->assertSame(16, count($ordenes));
        $this->assertSame(10, $estado['comparaciones']);
        $this->assertSame(6, $estado['intercambios']);
    }

    public function test_insercion_no_intercambia_si_ya_esta_ordenado(): void
    {
        $estado = (new SimuladorAlmacen())->ejecutar([1, 2, 3], (new GeneradorReferencia())->generar('insercion', [1, 2, 3]));

        $this->assertSame(0, $estado['intercambios']);
    }
}
