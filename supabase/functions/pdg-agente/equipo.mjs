// Equipo de marketing de PDG: 5 agentes en 4 áreas, los que entregan trabajo usable (los que solo hacían informes o
// tenían que contactar gente se sacaron el 2026-12-08). Ninguno repite lo que ya hace otro. Los usa la app (botonera, semilla de pdg_agentes) y la función
// pdg-agente (para saber qué claves existen). Lo que el agente sabe de PDG sale del Manual; acá va solo su oficio.
// La primera vez, cada uno se guarda en pdg_agentes y después manda lo que Daniela edite en la pantalla Manual.

export const AREAS = [
  { id: 'ventas', nombre: 'Ventas' },
  { id: 'mercado', nombre: 'Inteligencia de mercado' },
  { id: 'estrategia', nombre: 'Estrategia y posicionamiento' },
  { id: 'contenido', nombre: 'Contenido y editorial' },
  { id: 'social', nombre: 'Social y comunidad' },
]

// Formato de ideas que se pueden mandar al calendario de UP con "→ UP".
const IDEAS = 'Ideas: lista numerada, una por línea, con el formato `1. [segmento] Idea de la publicación en una frase`'

// [clave, área, nombre, botón, qué hace, ejemplo de pedido, pasos, secciones de salida, manda ideas a UP]
const LISTA = [
  // 1. Inteligencia de mercado
  ['customer-research', 'mercado', 'Investigación de clientes', 'Dolores del cliente', 'Investiga y ordena los dolores de tus clientes: qué les cuesta hoy con los datos y por qué pagarían.', 'Ej.: clubes de Primera B que no tienen analista',
    ['Armá el perfil de cada tipo de cliente (club, liga, agencia, medio, marca) o del que pida Daniela.', 'Listá sus dolores concretos con los datos: qué hacen hoy a mano, cuánto tiempo pierden, qué decisión no pueden tomar.', 'Para cada dolor, decí qué parte del sistema lo resuelve según el Manual, y si no lo resuelve, decilo.', 'Proponé preguntas para entrevistar a clientes reales y validar todo esto.'],
    ['Perfiles', 'Dolores (de más a menos fuerte)', 'Qué parte del sistema responde a cada uno', 'Preguntas para entrevistas', 'Lo que falta confirmar']],
  // 2. Estrategia y posicionamiento
  ['product-marketing', 'estrategia', 'Marketing de producto', 'Producto', 'Define audiencia, historia y posicionamiento del sistema para cada tipo de cliente.', 'Ej.: cómo contarlo para agencias de representación',
    ['Definí la audiencia principal y las secundarias.', 'Escribí la historia: el problema, el cambio que trae el sistema, el resultado.', 'Armá la propuesta de valor por segmento con las funciones reales del Manual.', 'Proponé mensajes clave y pruebas para cada uno.'],
    ['Audiencias', 'Historia', 'Propuesta de valor por segmento', 'Mensajes clave y pruebas', 'Frase de una línea']],
  ['marketing-plan', 'estrategia', 'Plan de marketing', 'Plan completo', 'Construye un plan de marketing completo con objetivos, canales, calendario y presupuesto.', 'Ej.: plan para el primer trimestre de 2027',
    ['Definí objetivos medibles (los números van como [META] si no hay datos).', 'Elegí segmentos y canales prioritarios con su porqué.', 'Armá acciones por mes con responsable (Daniela o un agente del equipo).', 'Indicadores, presupuesto estimado como [MONTO] y riesgos.'],
    ['Objetivos', 'A quién y por dónde', 'Acciones por mes', 'Indicadores', 'Presupuesto', 'Riesgos']],
  // 3. Contenido y editorial
  ['copywriting', 'contenido', 'Redacción publicitaria', 'Copy', 'Escribe la web, las landing y el copy de marketing.', 'Ej.: landing para agencias',
    ['Definí a quién le habla la pieza y qué tiene que hacer después de leerla.', 'Escribí título, bajada, beneficios, cómo funciona, prueba y llamado a la acción.', 'Usá funciones reales del Manual; los números van como [DATO].', 'Dá 2 variantes del título.'],
    ['Para quién y para qué', 'Texto completo', 'Variantes de título']],
  // 4. Social y comunidad
  ['video', 'social', 'Video con IA', 'Video', 'Escribe guiones y pedidos para crear video con ayuda de la IA.', 'Ej.: video de 30 s mostrando el marcador en vivo',
    ['Definí objetivo, red y duración.', 'Escribí el guion por tomas: lo que se ve, lo que se dice, texto en pantalla.', 'Escribí los pedidos (prompts) para herramientas de video con IA y qué grabar de pantalla del sistema.', 'No muestres funciones que el sistema no tiene.'],
    ['Objetivo', 'Guion por tomas', 'Pedidos para la IA', 'Qué grabar']],
]

// Dónde termina cada uno frente a los agentes que ya existían (Ventas de PDG y el equipo de UP), para no hacer lo mismo
// dos veces. Lo que escribe uno sirve de insumo al otro.
export const LIMITES = {
  'customer-research': 'No analices la web de una cuenta puntual (eso es Prospector): mirás al tipo de cliente en general.',
  'copywriting': 'Escribís textos de PDG (web, landing, anuncios). Los posts de UP los escribe el Redactor de UP.',
}

function instrucciones(pasos, salida, limite) {
  return [
    '## Instrucciones',
    ...pasos.map((p, i) => `${i + 1}. ${p}`),
    `${pasos.length + 1}. Lo que se vende es el sistema de PDG y su adaptación a cada cliente, no la web. Si hay cuenta, trabajá para esa cuenta.`,
    ...(limite ? [`${pasos.length + 2}. Hasta dónde llegás: ${limite}`] : []),
    '',
    '## Formato de salida',
    ...salida.map(s => `## ${s}`),
  ].join('\n')
}

export const EQUIPO_MARKETING = LISTA.map(([clave, area, nombre, corto, ayuda, pedido, pasos, salida, up = false], i) => ({
  clave, area, nombre, corto, ayuda, pedido: pedido || '', up,
  rol: `${ayuda} Parte del equipo de marketing de PDG (${AREAS.find(a => a.id === area).nombre}).`,
  instrucciones: instrucciones(pasos, salida, LIMITES[clave]),
  orden: 100 + i,
}))

export const CLAVES_EQUIPO = EQUIPO_MARKETING.map(a => a.clave)
