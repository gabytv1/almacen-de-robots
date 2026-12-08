<?php

namespace App\Services;

/**
 * Casos de prueba que se crean con cada pedido: el principal y los cinco casos especiales.
 * Cada caso trae un tip que se muestra cuando el jugador falla.
 */
class GeneradorCasos
{
    public function paraPedido(array $cajas, array $tipsPersonalizados = []): array
    {
        $cajas = array_values($cajas);
        $ordenadas = $cajas;
        sort($ordenadas);
        $inversa = $ordenadas;
        rsort($inversa);

        $casos = [
            ['tipo' => 'principal', 'cajas' => $cajas,
                'tip' => 'Tu código no ordenó las cajas del pedido: revisa cómo comparas e intercambias.'],
            ['tipo' => 'vacio', 'cajas' => [],
                'tip' => 'Si no hay cajas, tu código no debería comparar ni mover nada.'],
            ['tipo' => 'unico', 'cajas' => [$cajas[0]],
                'tip' => 'Tu bucle se sale del índice final: con una sola caja no hay nada que comparar.'],
            ['tipo' => 'repetidos', 'cajas' => [3, 1, 3, 2, 1],
                'tip' => 'Revisa si usas < o <=: las cajas iguales no hace falta intercambiarlas.'],
            ['tipo' => 'ordenado', 'cajas' => $ordenadas,
                'tip' => 'Si las cajas ya están en orden no hay que moverlas: revisa tu condición.'],
            ['tipo' => 'inverso', 'cajas' => $inversa,
                'tip' => 'Con el orden inverso hay que mover todas las cajas: revisa que tus bucles lleguen hasta el final.'],
        ];

        foreach ($casos as &$caso) {
            if (isset($tipsPersonalizados[$caso['tipo']])) {
                $caso['tip'] = $tipsPersonalizados[$caso['tipo']];
            }
        }

        return $casos;
    }
}
