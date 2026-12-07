<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'proyecto' => 'El almacén de robots',
    'mensaje' => 'API del backend. Las rutas están en /api.',
]));
