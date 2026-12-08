<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('progresos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('usuario_id')->constrained('usuarios')->cascadeOnDelete();
            $table->foreignId('pedido_id')->constrained('pedidos')->cascadeOnDelete();
            $table->unsignedTinyInteger('mejor_estrellas');
            $table->unsignedSmallInteger('mejor_bateria');   // batería usada en el mejor intento
            $table->foreignId('mejor_intento_id')->nullable()->constrained('intentos')->nullOnDelete();
            $table->timestamp('logrado_en');                 // cuándo se logró ese mejor resultado
            $table->timestamps();
            $table->unique(['usuario_id', 'pedido_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('progresos');
    }
};
