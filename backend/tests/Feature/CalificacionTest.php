<?php

namespace Tests\Feature;

use App\Models\Progreso;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PreparaJuego;
use Tests\TestCase;

// Elkin Salazar: calificar y guardar progreso (escritura)
class CalificacionTest extends TestCase
{
    use PreparaJuego;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sembrarPedidos();
    }

    // Guarda un intento con ese límite de ciclo y lo califica
    private function jugarYCalificar($ana, $pedido, string $limite)
    {
        $id = $this->guardarIntento($ana, $pedido, $this->ordenesBurbuja($pedido->cajas, $limite));

        return $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosParaCalificar($pedido, $limite)]);
    }

    public function test_la_solucion_eficiente_gana_3_estrellas_y_guarda_el_progreso(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);

        $this->jugarYCalificar($ana, $pedido, 'n-1-i')
            ->assertOk()
            ->assertJsonPath('intento.resultado', 'entregado')
            ->assertJsonPath('intento.estrellas', 3)
            ->assertJsonPath('intento.bateria_usada', 16)
            ->assertJsonPath('intento.bateria_sobrante', 8)
            ->assertJsonPath('intento.referencia_ordenes', 16)
            ->assertJsonPath('progreso.niveles_superados', 2)
            ->assertJsonPath('progreso.estrellas_totales', 6)
            ->assertJsonPath('progreso.estrellas_maximas', 18)
            ->assertJsonPath('progreso.siguiente_pedido', 3)
            ->assertJsonPath('progreso.algoritmos_desbloqueados', ['burbuja', 'insercion']);

        $this->assertDatabaseHas('progresos', ['usuario_id' => $ana->id, 'pedido_id' => $pedido->id, 'mejor_estrellas' => 3, 'mejor_bateria' => 16]);
    }

    public function test_una_solucion_lenta_gana_1_estrella(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);

        $this->jugarYCalificar($ana, $this->pedido(2), 'n-1')
            ->assertOk()
            ->assertJsonPath('intento.estrellas', 1)
            ->assertJsonPath('intento.bateria_usada', 22)
            ->assertJsonPath('intento.bateria_sobrante', 2);
    }

    public function test_la_tercera_pista_limita_el_maximo_a_2_estrellas(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);
        foreach ([[], [], ['confirmar' => true]] as $cuerpo) {
            $this->como($ana)->postJson("/api/pedidos/{$pedido->id}/pistas/siguiente", $cuerpo)->assertCreated();
        }

        $this->jugarYCalificar($ana, $pedido, 'n-1-i')
            ->assertOk()
            ->assertJsonPath('intento.estrellas', 2)
            ->assertJsonPath('intento.pistas_usadas', 3);
    }

    public function test_un_codigo_que_falla_los_casos_no_gana_estrellas_ni_progreso(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $id = $this->guardarIntento($ana, $pedido, []); // el código no hace nada
        $casos = $pedido->casos()->where('tipo', '!=', 'principal')->get()->map(fn ($c) => ['caso_id' => $c->id, 'ordenes' => []])->all();

        $respuesta = $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $casos])
            ->assertOk()
            ->assertJsonPath('intento.resultado', 'incorrecto')
            ->assertJsonPath('intento.estrellas', 0)
            ->assertJsonPath('progreso.niveles_superados', 0);

        $fallidos = collect($respuesta->json('casos'))->where('paso', false)->pluck('tipo')->all();
        $this->assertContains('principal', $fallidos);
        $this->assertContains('inverso', $fallidos);
        $this->assertNotContains('vacio', $fallidos); // con cero cajas ya está ordenado
        $this->assertDatabaseCount('progresos', 0);
    }

    public function test_el_progreso_guarda_solo_el_mejor_intento(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 2);
        $pedido = $this->pedido(2);

        $this->jugarYCalificar($ana, $pedido, 'n-1');     // 1 estrella
        $this->jugarYCalificar($ana, $pedido, 'n-1-i');   // 3 estrellas
        $this->jugarYCalificar($ana, $pedido, 'n-1');     // peor: no debe reemplazar

        $progreso = Progreso::where('usuario_id', $ana->id)->where('pedido_id', $pedido->id)->first();
        $this->assertSame(3, $progreso->mejor_estrellas);
        $this->assertSame(16, $progreso->mejor_bateria);
        $this->assertSame(1, Progreso::where('pedido_id', $pedido->id)->count());
    }

    public function test_pide_todos_los_casos_de_prueba(): void
    {
        $ana = $this->jugador();
        $id = $this->guardarIntento($ana, $this->pedido(1), []);

        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['casos']);
    }

    public function test_un_intento_no_se_califica_dos_veces(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $id = $this->guardarIntento($ana, $pedido, $this->ordenesBurbuja($pedido->cajas));
        $cuerpo = ['casos' => $this->casosParaCalificar($pedido)];

        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", $cuerpo)->assertOk();
        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", $cuerpo)->assertStatus(409);
    }

    public function test_un_intento_con_error_no_se_puede_calificar(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $id = $this->guardarIntento($ana, $pedido, [], ['error' => 'x is not defined (línea 2)']);

        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => []])->assertStatus(409);
    }

    public function test_no_se_califica_el_intento_de_otra_persona(): void
    {
        $ana = $this->jugador('ana_dev');
        $beto = $this->jugador('beto_dev');
        $pedido = $this->pedido(1);
        $id = $this->guardarIntento($ana, $pedido, $this->ordenesBurbuja($pedido->cajas));

        $this->como($beto)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosParaCalificar($pedido)])->assertForbidden();
    }

    public function test_el_servidor_no_se_deja_enganar_con_ordenes_incompletas(): void
    {
        $ana = $this->jugador();
        $pedido = $this->pedido(1);
        $ordenes = $this->ordenesBurbuja($pedido->cajas);
        $id = $this->guardarIntento($ana, $pedido, array_slice($ordenes, 0, 5)); // solo 5 órdenes: no alcanza a ordenar

        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $this->casosParaCalificar($pedido)])
            ->assertOk()
            ->assertJsonPath('intento.resultado', 'incorrecto')
            ->assertJsonPath('intento.estrellas', 0);
    }

    public function test_merge_sort_con_repisa_auxiliar_tambien_se_califica(): void
    {
        $ana = $this->jugador();
        $this->desbloquearHasta($ana, 5);
        $pedido = $this->pedido(5);
        $referencia = $pedido->solucion_referencia;

        $id = $this->guardarIntento($ana, $pedido, $referencia);
        // Para los casos especiales se reutiliza el generador, como lo haría el código del jugador
        $generador = new \App\Services\GeneradorReferencia();
        $casos = $pedido->casos()->where('tipo', '!=', 'principal')->get()
            ->map(fn ($c) => ['caso_id' => $c->id, 'ordenes' => $generador->generar('merge', $c->cajas)])->all();

        $this->como($ana)->postJson("/api/intentos/{$id}/calificar", ['casos' => $casos])
            ->assertOk()
            ->assertJsonPath('intento.estrellas', 3)
            ->assertJsonPath('progreso.algoritmos_desbloqueados', ['burbuja', 'insercion', 'merge']);
    }
}
