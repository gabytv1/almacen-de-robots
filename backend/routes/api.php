<?php

use App\Http\Controllers\AccesoController;
use App\Http\Controllers\CalificacionController;
use App\Http\Controllers\CarreraController;
use App\Http\Controllers\IntentoController;
use App\Http\Controllers\PedidoController;
use App\Http\Controllers\PistaController;
use App\Http\Controllers\RankingController;
use Illuminate\Support\Facades\Route;

// Ingreso con nombre de usuario (devuelve el nombre que se envía luego en el encabezado X-Usuario)
Route::post('/ingresar', [AccesoController::class, 'ingresar']);

Route::middleware('usuario')->group(function () {

    // ---- Fátima Torres: pedidos, pistas y tips ----
    Route::get('/pedidos', [PedidoController::class, 'index']);
    Route::get('/pedidos/{pedido}', [PedidoController::class, 'show']);
    Route::post('/pedidos', [PedidoController::class, 'store'])->middleware('docente');
    Route::get('/pedidos/{pedido}/pistas', [PistaController::class, 'index']);
    Route::post('/pedidos/{pedido}/pistas/siguiente', [PistaController::class, 'siguiente']);
    Route::get('/pedidos/{pedido}/casos/{caso}/tip', [PistaController::class, 'tip']);

    // ---- César Balladares: intentos ----
    Route::post('/pedidos/{pedido}/intentos', [IntentoController::class, 'store']);
    Route::get('/pedidos/{pedido}/intentos', [IntentoController::class, 'index']);
    Route::get('/intentos/{intento}', [IntentoController::class, 'show']);

    // ---- Elkin Salazar: calificación, ranking y carrera ----
    Route::post('/intentos/{intento}/calificar', [CalificacionController::class, 'store']);
    Route::get('/ranking', [RankingController::class, 'index']);
    Route::get('/pedidos/{pedido}/carrera', [CarreraController::class, 'show']);
});
