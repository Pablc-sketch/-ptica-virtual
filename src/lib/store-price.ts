// Precio inicial que muestra la tienda para los lentes ópticos: marco + cristales con antirreflejo.
// La base guarda el par básico ($28.000); el antirreflejo suma $10.000 y da los $38.000 de la prueba.
// Para volver a mostrar el par básico basta con dejar STARTING_EXTRA_CLP en 0.
export const STARTING_EXTRA_CLP = 10000;
export const PRICES = { optical: 38000, blueLight: 48000, screens: 38000, sun: 28000 } as const;
