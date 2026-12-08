<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CasoPrueba extends Model
{
    protected $table = 'casos_prueba';

    protected $fillable = ['pedido_id', 'tipo', 'cajas', 'tip'];

    protected $casts = ['cajas' => 'array'];

    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class);
    }
}
