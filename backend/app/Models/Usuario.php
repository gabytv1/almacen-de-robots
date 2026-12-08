<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Usuario extends Model
{
    protected $table = 'usuarios';

    protected $fillable = ['nombre', 'rol'];

    public function esDocente(): bool
    {
        return $this->rol === 'docente';
    }

    public function intentos(): HasMany
    {
        return $this->hasMany(Intento::class);
    }

    public function progresos(): HasMany
    {
        return $this->hasMany(Progreso::class);
    }
}
