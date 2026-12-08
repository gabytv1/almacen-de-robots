<?php

use App\Http\Controllers\AccesoController;
use App\Http\Controllers\IntentoController;
use Illuminate\Support\Facades\Route;

// Ingreso con nombre de usuario (devuelve el nombre que se envía luego en el encabezado X-Usuario)
Route::post('/ingresar', [AccesoController::class, 'ingresar']);

Route::middleware('usuario')->group(function () {

    // ---- César Balladares: intentos ----
    Route::post('/pedidos/{pedido}/intentos', [IntentoController::class, 'store']);
    Route::get('/pedidos/{pedido}/intentos', [IntentoController::class, 'index']);
    Route::get('/intentos/{intento}', [IntentoController::class, 'show']);
});
