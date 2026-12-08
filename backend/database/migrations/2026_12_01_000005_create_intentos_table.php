<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('intentos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('usuario_id')->constrained('usuarios')->cascadeOnDelete();
            $table->foreignId('pedido_id')->constrained('pedidos')->cascadeOnDelete();
            $table->unsignedSmallInteger('numero');          // intento 1, 2, 3... de este jugador en este pedido
            $table->text('codigo');
            $table->json('ordenes');                         // órdenes que generó el código en el caso principal
            $table->unsignedSmallInteger('comparaciones')->default(0);
            $table->unsignedSmallInteger('intercambios')->default(0);
            $table->unsignedSmallInteger('bateria_usada')->default(0);
            $table->unsignedTinyInteger('pistas_usadas')->default(0);
            $table->string('resultado', 15)->default('pendiente'); // pendiente, entregado, incorrecto, error, sin_bateria
            $table->string('mensaje_error', 255)->nullable();
            $table->unsignedTinyInteger('estrellas')->default(0);
            $table->json('casos_fallidos')->nullable();
            $table->timestamps();
            $table->index(['usuario_id', 'pedido_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('intentos');
    }
};
