// Descripciones propias por marco. Solo dicen lo que se ve en la foto o está en la ficha.
const COPY: Record<string, string> = {
  "cat-eye-ambar": "Negro arriba, ámbar abajo. El color se va aclarando hasta el borde y se enciende con la luz.",
  "cat-eye-mosaico": "Azul, cobre y destellos en las puntas, con el borde de abajo transparente. No hay cómo confundirlo.",
  "optico-bauhaus": "Metal delgado en seis lados, con doble línea sobre la nariz. Se ve ordenado y casi no se nota puesto.",
  "optico-camden": "Bronce arriba y metal fino abajo. Más cálido que el negro, igual de fácil de combinar.",
  "optico-chelsea": "Línea negra arriba, metal fino abajo. El que sirve para una reunión y para el asado.",
  "optico-kensington": "Azul metálico con el borde de abajo casi invisible. Serio, pero no aburrido.",
  "optico-manhattan": "Ceja gruesa arriba y metal abajo: el clásico de los años cincuenta que nunca se fue.",
  "optico-oslo": "Cuadrado suave, con remaches en las puntas. En negro manda; en lila o rosa deja ver tu cara.",
  "optico-perla": "Ojo de gato grueso con brillo de nácar. Es el que te van a preguntar dónde compraste.",
  "ovalo-negro": "Óvalo chico y negro completo. Pocos lentes de sol dicen tanto con tan poco.",
  "sol-amalfi": "Rectángulo suave de metal, con la bisagra trabajada.",
  "sol-azzurra": "Ojo de gato en metal plateado o dorado, con las puntas trabajadas como joya.",
  "sol-brooklyn": "Líneas rectas y varilla ancha. Tapan bien por los lados y se hacen notar.",
  "sol-cannes": "Sin aro: el cristal queda a la vista y se va aclarando hacia abajo.",
  "sol-leone": "Metal de lados marcados, varilla ancha y cristal degradado.",
  "sol-monaco": "Sin aro y en café degradado, con varillas doradas. Liviano a la vista.",
  "sol-pantera": "Rectángulo angosto de metal, con un herraje sobre el puente.",
  "sol-riva": "Óvalo de metal delgado. En celeste o ámbar se llevan de día y de noche.",
  "sol-sicilia": "Redondo dorado con varilla negra. El verde es el de los lentes de sol de toda la vida.",
};
export const frameCopy = (slug: string, fallback: string | null) => COPY[slug] ?? fallback;

/** El nombre en español de cada forma; "Clubmaster" además es marca de otro. */
export const SHAPE_TEXT: Record<string, string> = { "Cat eye": "Ojo de gato", Clubmaster: "Ceja marcada" };
export const shapeText = (v: string | null | undefined) => (v ? SHAPE_TEXT[v] ?? v : v);
