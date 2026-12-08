<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PistaVista extends Model
{
    protected $table = 'pistas_vistas';

    protected $fillable = ['usuario_id', 'pedido_id', 'orden'];
}
