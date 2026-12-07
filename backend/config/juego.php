<?php

return [
    // Clave que escribe un docente para poder registrar pedidos (se cambia en el .env)
    'clave_docente' => env('CLAVE_DOCENTE', 'docente2026'),

    // Cuántas órdenes extra se permiten sobre la referencia para ganar 2 estrellas (25 %)
    'margen_dos_estrellas' => 0.25,

    // La batería por defecto es la referencia multiplicada por este número
    'factor_bateria' => 1.5,

    // Límites del tablero
    'max_cajas' => 20,
    'max_ordenes' => 5000,
];
