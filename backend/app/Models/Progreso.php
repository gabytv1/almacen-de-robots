<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Progreso extends Model
{
    protected $table = 'progresos';

    protected $fillable = ['usuario_id', 'pedido_id', 'mejor_estrellas', 'mejor_bateria', 'mejor_intento_id', 'logrado_en'];

    protected $casts = ['logrado_en' => 'datetime'];

    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class);
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(Usuario::class);
    }
}
