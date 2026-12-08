<?php

namespace App\Services;

use App\Models\Pedido;
use App\Models\Progreso;
use App\Models\Usuario;

/**
 * Qué pedidos puede jugar cada persona. El primero está disponible y cada uno
 * siguiente se desbloquea cuando se supera el anterior.
 */
class DesbloqueoPedidos
{
    /** @return array<int,array{estado:string,estrellas:int}> indexado por id del pedido */
    public function estados(Usuario $usuario): array
    {
        $progresos = Progreso::where('usuario_id', $usuario->id)->get()->keyBy('pedido_id');
        $estados = [];
        $anteriorSuperado = true;

        foreach (Pedido::orderBy('numero')->get(['id', 'numero']) as $pedido) {
            $progreso = $progresos->get($pedido->id);

            $estado = match (true) {
                $progreso !== null => 'completado',
                $anteriorSuperado => 'disponible',
                default => 'bloqueado',
            };

            $estados[$pedido->id] = ['estado' => $estado, 'estrellas' => $progreso?->mejor_estrellas ?? 0];
            $anteriorSuperado = $progreso !== null;
        }

        return $estados;
    }

    public function estadoDe(Usuario $usuario, Pedido $pedido): string
    {
        return $this->estados($usuario)[$pedido->id]['estado'] ?? 'bloqueado';
    }

    /** Algoritmos que el jugador ya puede practicar (al menos un pedido no bloqueado) */
    public function algoritmosDesbloqueados(Usuario $usuario): array
    {
        $estados = $this->estados($usuario);
        $algoritmos = [];

        foreach (Pedido::orderBy('numero')->get(['id', 'algoritmo']) as $pedido) {
            if (($estados[$pedido->id]['estado'] ?? 'bloqueado') !== 'bloqueado') {
                $algoritmos[$pedido->algoritmo] = true;
            }
        }

        return array_keys($algoritmos);
    }
}
