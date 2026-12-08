<?php

namespace App\Services;

/**
 * Repite en el servidor lo que hizo el robot en el navegador.
 *
 * Recibe las cajas iniciales y la lista de órdenes y las aplica una por una,
 * igual que la animación. Así el servidor no depende de lo que diga el cliente:
 * cuenta las órdenes, detecta errores y comprueba si las cajas quedaron ordenadas.
 *
 * Órdenes que entiende (cada una gasta 1 de batería):
 *   comparar(i, j)         compara dos cajas de la repisa principal
 *   intercambiar(i, j)     cambia de lugar dos cajas de la repisa principal
 *   guardar(i, k)          lleva la caja i a la repisa auxiliar (lugar k)
 *   devolver(k, i)         regresa la caja k de la auxiliar a la posición i
 *   mover(origen, destino) pasa una caja a una posición vacía de la principal
 *   compararAux(k, j)      compara la caja k de la auxiliar con la j de la principal
 */
class SimuladorAlmacen
{
    public const ORDENES = ['comparar', 'intercambiar', 'mover', 'guardar', 'devolver', 'compararAux'];

    /**
     * @param  array<int,int>  $cajas       cajas iniciales
     * @param  array<int,array>  $ordenes   órdenes del robot, por ejemplo ['op' => 'comparar', 'i' => 0, 'j' => 1]
     * @param  array<int,string>|null  $permitidas  órdenes disponibles en el pedido (null = todas)
     */
    public function ejecutar(array $cajas, array $ordenes, ?array $permitidas = null): array
    {
        $principal = array_values($cajas);
        $auxiliar = array_fill(0, count($principal), null);

        $comparaciones = 0;
        $intercambios = 0;
        $movimientos = 0;
        $ejecutadas = 0;
        $error = null;
        $ordenError = null;

        foreach (array_values($ordenes) as $pos => $orden) {
            $numero = $pos + 1;
            $mensaje = $this->aplicar($orden, $principal, $auxiliar, $permitidas, $tipo);

            if ($mensaje !== null) {
                $error = "Orden {$numero}: {$mensaje}";
                $ordenError = $numero;
                break;
            }

            $ejecutadas++;
            match ($tipo) {
                'comparacion' => $comparaciones++,
                'intercambio' => $intercambios++,
                default => $movimientos++,
            };
        }

        return [
            'principal' => $principal,
            'auxiliar' => $auxiliar,
            'comparaciones' => $comparaciones,
            'intercambios' => $intercambios,
            'movimientos' => $movimientos,
            'total' => $ejecutadas,
            'error' => $error,
            'orden_error' => $ordenError,
        ];
    }

    /**
     * Dice si, al terminar, las cajas quedaron ordenadas de menor a mayor,
     * sin cajas perdidas y con la repisa auxiliar vacía.
     */
    public function quedoOrdenado(array $cajasIniciales, array $estado): bool
    {
        if ($estado['error'] !== null) {
            return false;
        }

        $esperado = array_values($cajasIniciales);
        sort($esperado);

        return $estado['principal'] === $esperado
            && count(array_filter($estado['auxiliar'], fn ($c) => $c !== null)) === 0;
    }

    // Aplica una orden. Devuelve un mensaje de error o null si todo salió bien.
    private function aplicar($orden, array &$p, array &$a, ?array $permitidas, ?string &$tipo): ?string
    {
        $tipo = null;
        $op = is_array($orden) ? ($orden['op'] ?? null) : null;

        if (! in_array($op, self::ORDENES, true)) {
            return 'orden desconocida.';
        }
        if ($permitidas !== null && ! in_array($op, $permitidas, true)) {
            return "robot.{$op} no está disponible en este pedido.";
        }

        switch ($op) {
            case 'comparar':
                [$i, $j] = [$orden['i'] ?? null, $orden['j'] ?? null];
                if (! $this->existe($p, $i) || ! $this->existe($p, $j)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($p[$i] === null || $p[$j] === null) {
                    return 'no hay caja en esa posición.';
                }
                $tipo = 'comparacion';
                return null;

            case 'intercambiar':
                [$i, $j] = [$orden['i'] ?? null, $orden['j'] ?? null];
                if (! $this->existe($p, $i) || ! $this->existe($p, $j)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($p[$i] === null || $p[$j] === null) {
                    return 'no hay caja en esa posición.';
                }
                [$p[$i], $p[$j]] = [$p[$j], $p[$i]];
                $tipo = 'intercambio';
                return null;

            case 'mover':
                [$o, $d] = [$orden['origen'] ?? null, $orden['destino'] ?? null];
                if (! $this->existe($p, $o) || ! $this->existe($p, $d)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($p[$o] === null) {
                    return 'no hay caja en el origen.';
                }
                if ($p[$d] !== null) {
                    return 'el destino ya tiene una caja.';
                }
                [$p[$d], $p[$o]] = [$p[$o], null];
                $tipo = 'movimiento';
                return null;

            case 'guardar':
                [$i, $k] = [$orden['i'] ?? null, $orden['k'] ?? null];
                if (! $this->existe($p, $i) || ! $this->existe($a, $k)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($p[$i] === null) {
                    return 'no hay caja en esa posición.';
                }
                if ($a[$k] !== null) {
                    return 'ese lugar de la repisa auxiliar ya está ocupado.';
                }
                [$a[$k], $p[$i]] = [$p[$i], null];
                $tipo = 'movimiento';
                return null;

            case 'devolver':
                [$k, $i] = [$orden['k'] ?? null, $orden['i'] ?? null];
                if (! $this->existe($a, $k) || ! $this->existe($p, $i)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($a[$k] === null) {
                    return 'no hay caja en la repisa auxiliar.';
                }
                if ($p[$i] !== null) {
                    return 'el destino ya tiene una caja.';
                }
                [$p[$i], $a[$k]] = [$a[$k], null];
                $tipo = 'movimiento';
                return null;

            case 'compararAux':
                [$k, $j] = [$orden['k'] ?? null, $orden['j'] ?? null];
                if (! $this->existe($a, $k) || ! $this->existe($p, $j)) {
                    return 'error de índice, esa posición no existe.';
                }
                if ($a[$k] === null || $p[$j] === null) {
                    return 'no hay caja en esa posición.';
                }
                $tipo = 'comparacion';
                return null;
        }

        return 'orden desconocida.';
    }

    private function existe(array $repisa, $posicion): bool
    {
        return is_int($posicion) && $posicion >= 0 && $posicion < count($repisa);
    }
}
