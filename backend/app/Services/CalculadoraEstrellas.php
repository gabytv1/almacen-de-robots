<?php

namespace App\Services;

/**
 * Estrellas de un pedido según las órdenes (batería) que gastó el jugador
 * comparadas con las de la solución de referencia.
 *
 *   3 estrellas: igual o mejor que la referencia
 *   2 estrellas: hasta un 25 % más de órdenes que la referencia
 *   1 estrella:  entregó el pedido sin quedarse sin batería
 *   Si abrió la tercera pista, el máximo es de 2 estrellas.
 */
class CalculadoraEstrellas
{
    public function calcular(int $ordenes, int $referencia, int $bateria, int $pistasUsadas): int
    {
        if ($ordenes > $bateria) {
            return 0;
        }

        $margen = (int) ceil($referencia * config('juego.margen_dos_estrellas'));

        $estrellas = match (true) {
            $ordenes <= $referencia => 3,
            $ordenes <= $referencia + $margen => 2,
            default => 1,
        };

        if ($pistasUsadas >= 3) {
            $estrellas = min($estrellas, 2);
        }

        return $estrellas;
    }
}
