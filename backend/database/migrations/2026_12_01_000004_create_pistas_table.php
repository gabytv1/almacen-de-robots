<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pistas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('pedido_id')->constrained('pedidos')->cascadeOnDelete();
            $table->unsignedTinyInteger('orden'); // 1, 2 o 3
            $table->string('texto', 250);
            $table->timestamps();
            $table->unique(['pedido_id', 'orden']);
        });

        // Qué pistas ha abierto cada jugador en cada pedido
        Schema::create('pistas_vistas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('usuario_id')->constrained('usuarios')->cascadeOnDelete();
            $table->foreignId('pedido_id')->constrained('pedidos')->cascadeOnDelete();
            $table->unsignedTinyInteger('orden');
            $table->timestamps();
            $table->unique(['usuario_id', 'pedido_id', 'orden']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pistas_vistas');
        Schema::dropIfExists('pistas');
    }
};
