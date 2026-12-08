<?php

namespace App\Services;

use InvalidArgumentException;

/**
 * Crea la lista de órdenes del robot de referencia para un algoritmo.
 * Esa lista es la que se usa para calcular las estrellas y para la carrera.
 */
class GeneradorReferencia
{
    public function generar(string $algoritmo, array $cajas): array
    {
        $cajas = array_values($cajas);

        return match ($algoritmo) {
            'burbuja' => $this->burbuja($cajas),
            'insercion' => $this->insercion($cajas),
            'merge' => $this->merge($cajas),
            default => throw new InvalidArgumentException("Algoritmo desconocido: {$algoritmo}"),
        };
    }

    // Burbuja con el límite del ciclo interno en n - 1 - i (la versión eficiente)
    private function burbuja(array $a): array
    {
        $n = count($a);
        $ordenes = [];

        for ($i = 0; $i < $n - 1; $i++) {
            for ($j = 0; $j < $n - 1 - $i; $j++) {
                $ordenes[] = ['op' => 'comparar', 'i' => $j, 'j' => $j + 1];
                if ($a[$j] > $a[$j + 1]) {
                    $ordenes[] = ['op' => 'intercambiar', 'i' => $j, 'j' => $j + 1];
                    [$a[$j], $a[$j + 1]] = [$a[$j + 1], $a[$j]];
                }
            }
        }

        return $ordenes;
    }

    // Inserción: cada caja retrocede hasta que la de su izquierda no sea mayor
    private function insercion(array $a): array
    {
        $n = count($a);
        $ordenes = [];

        for ($i = 1; $i < $n; $i++) {
            $j = $i;
            while ($j > 0) {
                $ordenes[] = ['op' => 'comparar', 'i' => $j - 1, 'j' => $j];
                if ($a[$j - 1] <= $a[$j]) {
                    break;
                }
                $ordenes[] = ['op' => 'intercambiar', 'i' => $j - 1, 'j' => $j];
                [$a[$j - 1], $a[$j]] = [$a[$j], $a[$j - 1]];
                $j--;
            }
        }

        return $ordenes;
    }

    // Merge sort usando la repisa auxiliar para guardar la mitad izquierda
    private function merge(array $a): array
    {
        $ordenes = [];
        $this->mezclar($a, 0, count($a) - 1, $ordenes);

        return $ordenes;
    }

    private function mezclar(array &$a, int $inicio, int $fin, array &$ordenes): void
    {
        if ($inicio >= $fin) {
            return;
        }

        $medio = intdiv($inicio + $fin, 2);
        $this->mezclar($a, $inicio, $medio, $ordenes);
        $this->mezclar($a, $medio + 1, $fin, $ordenes);

        // 1) La mitad izquierda se guarda en la repisa auxiliar
        $aux = [];
        for ($i = $inicio; $i <= $medio; $i++) {
            $k = $i - $inicio;
            $ordenes[] = ['op' => 'guardar', 'i' => $i, 'k' => $k];
            $aux[$k] = $a[$i];
        }

        // 2) Se arma el orden: en cada paso sale la menor entre la auxiliar y la mitad derecha
        $izq = 0;
        $totalIzq = $medio - $inicio + 1;
        $der = $medio + 1;
        $destino = $inicio;

        while ($izq < $totalIzq && $der <= $fin) {
            $ordenes[] = ['op' => 'compararAux', 'k' => $izq, 'j' => $der];
            if ($aux[$izq] <= $a[$der]) {
                $ordenes[] = ['op' => 'devolver', 'k' => $izq, 'i' => $destino];
                $a[$destino] = $aux[$izq];
                $izq++;
            } else {
                $ordenes[] = ['op' => 'mover', 'origen' => $der, 'destino' => $destino];
                $a[$destino] = $a[$der];
                $der++;
            }
            $destino++;
        }

        // 3) Lo que sobre de la izquierda se devuelve, y lo de la derecha se corre si hace falta
        while ($izq < $totalIzq) {
            $ordenes[] = ['op' => 'devolver', 'k' => $izq, 'i' => $destino];
            $a[$destino] = $aux[$izq];
            $izq++;
            $destino++;
        }
        while ($der <= $fin) {
            if ($der !== $destino) {
                $ordenes[] = ['op' => 'mover', 'origen' => $der, 'destino' => $destino];
                $a[$destino] = $a[$der];
            }
            $der++;
            $destino++;
        }
    }
}
