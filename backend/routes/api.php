<?php

use App\Http\Controllers\AccesoController;
use Illuminate\Support\Facades\Route;

// Ingreso con nombre de usuario (devuelve el nombre que se envía luego en el encabezado X-Usuario)
Route::post('/ingresar', [AccesoController::class, 'ingresar']);

