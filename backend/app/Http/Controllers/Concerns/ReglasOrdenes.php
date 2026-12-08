<?php

namespace App\Http\Controllers\Concerns;

use App\Services\SimuladorAlmacen;
use Illuminate\Validation\Rule;

trait ReglasOrdenes
{
    // Reglas de validación para una lista de órdenes del robot, bajo el nombre de campo dado
    protected function reglasOrdenes(string $campo): array
    {
        return [
            $campo => ['present', 'array', 'max:' . config('juego.max_ordenes')],
            "{$campo}.*" => ['array'],
            "{$campo}.*.op" => ['required', 'string', Rule::in(SimuladorAlmacen::ORDENES)],
            "{$campo}.*.i" => ['nullable', 'integer'],
            "{$campo}.*.j" => ['nullable', 'integer'],
            "{$campo}.*.k" => ['nullable', 'integer'],
            "{$campo}.*.origen" => ['nullable', 'integer'],
            "{$campo}.*.destino" => ['nullable', 'integer'],
        ];
    }

    // Las funciones del pedido que son órdenes (se quita "cantidad", que no gasta batería)
    protected function ordenesPermitidas(array $funcionesPermitidas): array
    {
        return array_values(array_intersect($funcionesPermitidas, SimuladorAlmacen::ORDENES));
    }
}
