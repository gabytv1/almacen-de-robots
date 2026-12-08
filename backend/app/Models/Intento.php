<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Intento extends Model
{
    protected $table = 'intentos';

    protected $fillable = [
        'usuario_id', 'pedido_id', 'numero', 'codigo', 'ordenes', 'comparaciones', 'intercambios',
        'bateria_usada', 'pistas_usadas', 'resultado', 'mensaje_error', 'estrellas', 'casos_fallidos',
    ];

    protected $casts = [
        'ordenes' => 'array',
        'casos_fallidos' => 'array',
    ];

    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class);
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(Usuario::class);
    }
}
