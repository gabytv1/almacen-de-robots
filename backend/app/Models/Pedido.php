<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Pedido extends Model
{
    protected $table = 'pedidos';

    protected $fillable = [
        'numero', 'cliente', 'oficio', 'historia', 'mision', 'etapa', 'algoritmo',
        'codigo_inicial', 'funciones_permitidas', 'cajas', 'bateria', 'solucion_referencia',
    ];

    protected $casts = [
        'funciones_permitidas' => 'array',
        'cajas' => 'array',
        'solucion_referencia' => 'array',
    ];

    public function casos(): HasMany
    {
        return $this->hasMany(CasoPrueba::class);
    }

    public function pistas(): HasMany
    {
        return $this->hasMany(Pista::class)->orderBy('orden');
    }

    public function intentos(): HasMany
    {
        return $this->hasMany(Intento::class);
    }

    // Cuántas órdenes usa el robot de referencia (es la meta de las 3 estrellas)
    public function referenciaOrdenes(): int
    {
        return count($this->solucion_referencia);
    }
}
