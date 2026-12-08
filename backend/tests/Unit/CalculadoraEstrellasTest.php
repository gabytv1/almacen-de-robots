<?php

namespace Tests\Unit;

use App\Services\CalculadoraEstrellas;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CalculadoraEstrellasTest extends TestCase
{
    // órdenes usadas, referencia, batería, pistas usadas, estrellas esperadas (pedido 2: referencia 16, batería 24)
    public static function casos(): array
    {
        return [
            'igual a la referencia' => [16, 16, 24, 0, 3],
            'mejor que la referencia' => [14, 16, 24, 0, 3],
            'poco más que la referencia' => [17, 16, 24, 0, 2],
            'límite de 2 estrellas' => [20, 16, 24, 0, 2],
            'más lento' => [21, 16, 24, 0, 1],
            'usa toda la batería' => [24, 16, 24, 0, 1],
            'se pasa de la batería' => [25, 16, 24, 0, 0],
            'tercera pista limita a 2' => [16, 16, 24, 3, 2],
            'tercera pista con pocas estrellas' => [22, 16, 24, 3, 1],
            'dos pistas no limitan' => [16, 16, 24, 2, 3],
        ];
    }

    #[DataProvider('casos')]
    public function test_calcula_las_estrellas(int $ordenes, int $referencia, int $bateria, int $pistas, int $esperadas): void
    {
        $this->assertSame($esperadas, (new CalculadoraEstrellas())->calcular($ordenes, $referencia, $bateria, $pistas));
    }
}
