<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pedidos', function (Blueprint $table) {
            $table->id();
            $table->unsignedSmallInteger('numero')->unique();
            $table->string('cliente', 60);
            $table->string('oficio', 60);
            $table->string('historia', 200);
            $table->text('mision');
            $table->string('etapa', 15);      // aprendiz, intermedio o experto
            $table->string('algoritmo', 15);  // burbuja, insercion o merge
            $table->text('codigo_inicial')->nullable();
            $table->json('funciones_permitidas');
            $table->json('cajas');
            $table->unsignedSmallInteger('bateria');
            $table->json('solucion_referencia'); // lista de órdenes del robot de referencia
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pedidos');
    }
};
