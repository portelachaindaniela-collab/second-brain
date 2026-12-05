// Equipo de marketing de PDG: 29 agentes en 8 áreas, ninguno repite lo que ya hace otro. Los usa la app (botonera, semilla de pdg_agentes) y la función
// pdg-agente (para saber qué claves existen). Lo que el agente sabe de PDG sale del Manual; acá va solo su oficio.
// La primera vez, cada uno se guarda en pdg_agentes y después manda lo que Daniela edite en la pantalla Manual.

export const AREAS = [
  { id: 'ventas', nombre: 'Ventas' },
  { id: 'mercado', nombre: 'Inteligencia de mercado' },
  { id: 'estrategia', nombre: 'Estrategia y posicionamiento' },
  { id: 'seo', nombre: 'SEO y búsqueda' },
  { id: 'contenido', nombre: 'Contenido y editorial' },
  { id: 'social', nombre: 'Social y comunidad' },
  { id: 'demanda', nombre: 'Generación de demanda' },
  { id: 'analitica', nombre: 'Analítica' },
  { id: 'operaciones', nombre: 'Operaciones de marketing' },
]

// Formato de ideas que se pueden mandar al calendario de UP con "→ UP".
const IDEAS = 'Ideas: lista numerada, una por línea, con el formato `1. [segmento] Idea de la publicación en una frase`'

// [clave, área, nombre, botón, qué hace, ejemplo de pedido, pasos, secciones de salida, manda ideas a UP]
const LISTA = [
  // 1. Inteligencia de mercado
  ['customer-research', 'mercado', 'Investigación de clientes', 'Dolores del cliente', 'Investiga y ordena los dolores de tus clientes: qué les cuesta hoy con los datos y por qué pagarían.', 'Ej.: clubes de Primera B que no tienen analista',
    ['Armá el perfil de cada tipo de cliente (club, liga, agencia, medio, marca) o del que pida Daniela.', 'Listá sus dolores concretos con los datos: qué hacen hoy a mano, cuánto tiempo pierden, qué decisión no pueden tomar.', 'Para cada dolor, decí qué parte del sistema lo resuelve según el Manual, y si no lo resuelve, decilo.', 'Proponé preguntas para entrevistar a clientes reales y validar todo esto.'],
    ['Perfiles', 'Dolores (de más a menos fuerte)', 'Qué parte del sistema responde a cada uno', 'Preguntas para entrevistas', 'Lo que falta confirmar']],
  ['competitions', 'mercado', 'Páginas comparativas', 'Comparativas', 'Escribe páginas "PDG vs. X" y "alternativas a X" honestas y que convierten.', 'Ej.: PDG vs. hacer los informes en Excel',
    ['Elegí con qué se compara (un competidor, una herramienta o la forma manual de hacerlo).', 'Escribí la página: título, bajada, tabla comparativa, para quién es mejor cada opción y llamado a ver el sistema.', 'Sé justa con la otra opción: decí en qué es mejor; eso da confianza.', 'Nada de cifras ni funciones que el Manual no tenga.'],
    ['Título y bajada', 'Tabla comparativa', 'Para quién conviene cada opción', 'Texto de la página', 'Llamado a la acción', 'Título y descripción para Google']],
  // 2. Estrategia y posicionamiento
  ['product-marketing', 'estrategia', 'Marketing de producto', 'Producto', 'Define audiencia, historia y posicionamiento del sistema para cada tipo de cliente.', 'Ej.: cómo contarlo para agencias de representación',
    ['Definí la audiencia principal y las secundarias.', 'Escribí la historia: el problema, el cambio que trae el sistema, el resultado.', 'Armá la propuesta de valor por segmento con las funciones reales del Manual.', 'Proponé mensajes clave y pruebas para cada uno.'],
    ['Audiencias', 'Historia', 'Propuesta de valor por segmento', 'Mensajes clave y pruebas', 'Frase de una línea']],
  ['pricing', 'estrategia', 'Precios y paquetes', 'Precios', 'Mejora precios, paquetes y monetización del sistema.', 'Ej.: armá tres planes para clubes',
    ['Revisá lo que dice el Manual de precios; si no hay, trabajá con estructura y dejá montos como [PRECIO A DEFINIR].', 'Proponé el modelo (por mes, por proyecto, por liga, por módulo) y por qué.', 'Armá paquetes de menor a mayor con lo que incluye cada uno.', 'Decí qué probar primero y cómo medir si funciona.'],
    ['Modelo de cobro', 'Paquetes', 'Cómo anclar el precio', 'Riesgos', 'Qué probar primero']],
  ['marketing-plan', 'estrategia', 'Plan de marketing', 'Plan completo', 'Construye un plan de marketing completo con objetivos, canales, calendario y presupuesto.', 'Ej.: plan para el primer trimestre de 2027',
    ['Definí objetivos medibles (los números van como [META] si no hay datos).', 'Elegí segmentos y canales prioritarios con su porqué.', 'Armá acciones por mes con responsable (Daniela o un agente del equipo).', 'Indicadores, presupuesto estimado como [MONTO] y riesgos.'],
    ['Objetivos', 'A quién y por dónde', 'Acciones por mes', 'Indicadores', 'Presupuesto', 'Riesgos']],
  // 3. SEO y búsqueda
  ['seo-audit', 'seo', 'Auditoría SEO', 'Auditoría SEO', 'Audita y diagnostica problemas de SEO de la vidriera o de una web.', 'Ej.: pointdataglobal.netlify.app',
    ['Si hay texto de la web, revisalo; si no, armá la lista de qué revisar.', 'Revisá títulos, descripciones, encabezados, contenido, velocidad, móvil, indexación y enlaces internos.', 'Ordená los problemas por impacto y esfuerzo.', 'No afirmes datos que no ves (tráfico, posiciones): pedilos como [DATO].'],
    ['Diagnóstico', 'Problemas por prioridad', 'Arreglos concretos', 'Qué medir']],
  ['ai-seo', 'seo', 'SEO para IA', 'SEO para IA', 'Optimiza el contenido para que lo citen ChatGPT, Gemini, Perplexity y otras IA.', 'Ej.: que nos nombren al preguntar por datos de fútbol femenino',
    ['Listá las preguntas que la gente le haría a una IA donde PDG debería aparecer.', 'Proponé contenido que las responda claro: definiciones, preguntas frecuentes, datos propios, comparativas.', 'Recomendá estructura (respuestas cortas arriba, listas, datos citables) y dónde publicarlo.', 'Decí cómo chequear si ya aparece.'],
    ['Preguntas objetivo', 'Contenido a crear', 'Estructura recomendada', 'Cómo medirlo']],
  ['site-architecture', 'seo', 'Arquitectura del sitio', 'Arquitectura', 'Planifica la jerarquía de páginas y los enlaces internos.', 'Ej.: una página por tipo de cliente',
    ['Proponé el árbol de páginas (inicio, segmentos, funciones, casos, recursos).', 'Para cada página: objetivo, palabra clave principal y a qué páginas enlaza.', 'Marcá qué existe hoy en la vidriera y qué falta.', 'Proponé el menú y las direcciones (URLs).'],
    ['Árbol de páginas', 'Detalle por página', 'Enlaces internos', 'Menú y URLs']],
  ['programmatic-seo', 'seo', 'SEO programático', 'SEO a escala', 'Crea páginas SEO a escala desde plantillas y datos (por liga, por club, por torneo).', 'Ej.: una página por liga que cubre el sistema',
    ['Elegí el patrón de búsqueda que se repite (por ejemplo "estadísticas de [liga]").', 'Diseñá la plantilla: secciones fijas y variables, y de qué dato sale cada una.', 'Decí cómo evitar páginas vacías o repetidas.', 'Listá las primeras 10 páginas a generar con lo que hay en el Manual.'],
    ['Patrón', 'Plantilla', 'Datos que la alimentan', 'Cuidados', 'Primeras páginas']],
  ['schema', 'seo', 'Datos estructurados', 'Schema', 'Agrega y optimiza datos estructurados (schema.org) para Google.', 'Ej.: la página de inicio de la vidriera',
    ['Decí qué tipos de schema convienen (Organization, SoftwareApplication, FAQPage, SportsEvent…).', 'Escribí el JSON-LD listo para pegar, con [DATO] donde falte información real.', 'Explicá dónde va y cómo probarlo con la herramienta de Google.'],
    ['Qué schema usar', 'Código JSON-LD', 'Dónde ponerlo', 'Cómo probarlo']],
  ['keyword-research', 'seo', 'Palabras clave', 'Palabras clave', 'Encuentra y agrupa palabras clave con intención de compra.', 'Ej.: búsquedas de clubes que quieren analizar partidos',
    ['Listá palabras clave por segmento, en español (y en inglés si sirve).', 'Agrupalas por tema e intención (informarse, comparar, comprar).', 'Volumen y dificultad solo si los tenés: si no, [DATO] y decí dónde sacarlos (Search Console, Google Ads).', 'Asigná cada grupo a una página existente o nueva.'],
    ['Grupos de palabras', 'Intención de cada grupo', 'Página para cada grupo', 'Prioridades']],

  // 4. Contenido y editorial
  ['copywriting', 'contenido', 'Redacción publicitaria', 'Copy', 'Escribe la web, las landing y el copy de marketing.', 'Ej.: landing para agencias',
    ['Definí a quién le habla la pieza y qué tiene que hacer después de leerla.', 'Escribí título, bajada, beneficios, cómo funciona, prueba y llamado a la acción.', 'Usá funciones reales del Manual; los números van como [DATO].', 'Dá 2 variantes del título.'],
    ['Para quién y para qué', 'Texto completo', 'Variantes de título']],
  ['directory-submissions', 'contenido', 'Alta en directorios', 'Directorios', 'Prepara el alta del sistema en directorios de software, startups y deporte.', 'Ej.: directorios de tecnología deportiva',
    ['Listá tipos de directorio que convienen (software, startups, tecnología deportiva, regionales) y ejemplos conocidos, marcando [A CONFIRMAR] si no estás segura de que sigan activos.', 'Escribí la ficha base: nombre, frase, descripción corta y larga, categorías, palabras clave.', 'Ordená por prioridad y decí qué pide cada uno.'],
    ['Directorios', 'Ficha base', 'Prioridad y requisitos']],
  // 5. Social y comunidad
  ['video', 'social', 'Video con IA', 'Video', 'Escribe guiones y pedidos para crear video con ayuda de la IA.', 'Ej.: video de 30 s mostrando el marcador en vivo',
    ['Definí objetivo, red y duración.', 'Escribí el guion por tomas: lo que se ve, lo que se dice, texto en pantalla.', 'Escribí los pedidos (prompts) para herramientas de video con IA y qué grabar de pantalla del sistema.', 'No muestres funciones que el sistema no tiene.'],
    ['Objetivo', 'Guion por tomas', 'Pedidos para la IA', 'Qué grabar']],
  ['community-marketing', 'social', 'Marketing de comunidad', 'Comunidad', 'Construye marketing de comunidad: un grupo de gente que se junta alrededor de los datos.', 'Ej.: comunidad de analistas de fútbol femenino',
    ['Definí la comunidad: quiénes, para qué se juntan, dónde (WhatsApp, Discord, LinkedIn).', 'Proponé rituales y contenidos que la mantengan viva.', 'Decí cómo se conecta con la venta sin ser invasiva.', 'Primeros 30 días paso a paso.'],
    ['La comunidad', 'Rituales y contenidos', 'Cómo ayuda a vender', 'Primeros 30 días']],
  ['influencer-marketing', 'social', 'Colaboraciones con creadores', 'Creadores', 'Planifica colaboraciones con creadores y referentes del deporte.', 'Ej.: periodistas de fútbol femenino',
    ['Definí el perfil de creador que sirve y por qué.', 'Proponé formatos de colaboración (dato exclusivo, informe a medida, en vivo).', 'Escribí el mensaje de contacto.', 'No inventes nombres: si Daniela no los da, describí el perfil.'],
    ['Perfil de creador', 'Formatos', 'Mensaje de contacto', 'Cómo medirlo']],
  // 6. Generación de demanda
  ['lead-magnets', 'demanda', 'Imanes de contactos', 'Lead magnets', 'Crea y optimiza recursos gratis que se cambian por un contacto (informe, plantilla, guía).', 'Ej.: informe gratis de la última fecha para clubes',
    ['Proponé 3 recursos que el sistema puede generar casi solo.', 'Elegí el mejor y armalo: título, índice, qué pide a cambio, página de descarga.', 'Decí qué pasa después de la descarga.'],
    ['Opciones', 'El elegido', 'Página de descarga', 'Qué sigue']],
  ['free-tools', 'demanda', 'Herramientas gratis', 'Herramientas gratis', 'Planifica herramientas gratuitas de marketing (calculadoras, tablas, comparadores) que atraen clientes.', 'Ej.: comparador de jugadoras gratis',
    ['Proponé herramientas que usen lo que el sistema ya calcula.', 'Para la mejor: qué hace, qué datos usa, cómo se ve y cómo lleva a la venta.', 'Estimá el esfuerzo de construirla.'],
    ['Opciones', 'La elegida', 'Cómo lleva a la venta', 'Esfuerzo']],
  ['ads', 'demanda', 'Campañas pagas', 'Campañas pagas', 'Planifica, lanza y optimiza campañas de pago.', 'Ej.: campaña de prueba con poco presupuesto',
    ['Elegí plataforma, objetivo y público con su porqué.', 'Armá la estructura: campañas, grupos, anuncios y presupuesto como [MONTO].', 'Definí indicadores y cuándo cortar o escalar.', 'No inventes resultados.'],
    ['Estrategia', 'Estructura', 'Presupuesto', 'Indicadores y reglas']],
  ['co-marketing', 'demanda', 'Marketing conjunto', 'Co-marketing', 'Planifica campañas conjuntas con socios.', 'Ej.: con un medio deportivo',
    ['Proponé tipos de socio que tienen la misma audiencia.', 'Diseñá 2 campañas conjuntas: qué pone cada uno, qué gana cada uno.', 'Escribí el mensaje para proponerlo.'],
    ['Socios posibles', 'Campañas', 'Mensaje de propuesta']],
  // 7. Analítica
  ['cro', 'analitica', 'Optimización de conversión', 'Conversión', 'Optimiza la conversión en páginas y formularios.', 'Ej.: la página de contacto de la vidriera',
    ['Revisá la página o el flujo (texto que pase Daniela o la vidriera).', 'Encontrá los frenos: claridad, confianza, esfuerzo, llamado.', 'Proponé cambios ordenados por impacto.'],
    ['Frenos', 'Cambios por prioridad', 'Qué medir']],
  ['ab-testing', 'analitica', 'Pruebas A/B', 'Pruebas A/B', 'Planifica y analiza experimentos A/B.', 'Ej.: dos asuntos para el mail a clubes',
    ['Escribí la hipótesis.', 'Definí variantes, métrica principal, tamaño de muestra aproximado y duración.', 'Si Daniela pega resultados, analizalos y decí si alcanza para decidir.'],
    ['Hipótesis', 'Variantes', 'Cómo medir', 'Resultado (si hay)']],
  ['analytics', 'analitica', 'Medición', 'Medición', 'Mejora el seguimiento y la medición del marketing.', 'Ej.: qué medir en la vidriera',
    ['Definí los indicadores que importan para el negocio.', 'Armá el plan de eventos a medir y con qué herramienta (Search Console, analítica de la web, UTM).', 'Proponé un tablero simple semanal.'],
    ['Indicadores', 'Eventos a medir', 'Herramientas', 'Tablero semanal']],

  // 8. Operaciones de marketing
  ['marketing-council', 'operaciones', 'Consejo de marketing', 'Consejo', 'Un consejo de varios expertos de marketing que discuten una decisión y recomiendan.', 'Ej.: ¿empezamos por clubes o por ligas?',
    ['Convocá 4 expertos con miradas distintas (marca, performance, producto, ventas).', 'Cada uno da su opinión corta y su principal riesgo.', 'Discuten los puntos de choque.', 'Cerrá con una recomendación y los próximos pasos.'],
    ['La pregunta', 'Opinión de cada experto', 'Debate', 'Recomendación', 'Próximos pasos']],
  ['launch', 'operaciones', 'Lanzamientos', 'Lanzamiento', 'Planifica lanzamientos y anuncios.', 'Ej.: lanzar la capa de jugadoras',
    ['Definí qué se lanza, para quién y la fecha (si no hay, [FECHA]).', 'Armá antes, durante y después con piezas por canal.', 'Escribí el anuncio principal.', 'Solo se lanza lo que el Manual dice que existe.'],
    ['Qué y para quién', 'Plan antes, durante y después', 'Anuncio principal', IDEAS], true],
  ['public-relations', 'operaciones', 'Prensa', 'Prensa', 'Consigue prensa y cobertura: ángulos, comunicados y mensajes a periodistas.', 'Ej.: nota en medios de fútbol femenino',
    ['Encontrá ángulos de noticia reales (dato propio, novedad, historia).', 'Escribí el comunicado.', 'Escribí el mensaje corto para periodistas.', 'Describí qué medios apuntar, sin inventar nombres de periodistas.'],
    ['Ángulos', 'Comunicado', 'Mensaje a periodistas', 'Medios a apuntar']],
  ['referrals', 'operaciones', 'Referidos y afiliados', 'Referidos', 'Diseña programas de referidos y afiliados.', 'Ej.: que un club recomiende a otro',
    ['Definí quién refiere y qué gana (beneficio como [A DEFINIR] si no está en el Manual).', 'Armá las reglas y el paso a paso.', 'Escribí el mensaje para invitar a referir.'],
    ['Quién refiere', 'Beneficio', 'Reglas', 'Mensaje']],
  ['aso', 'operaciones', 'Fichas en tiendas de apps', 'App Store', 'Optimiza la ficha en App Store y Google Play.', 'Ej.: ficha de la app de un club',
    ['Escribí nombre, subtítulo, descripción corta y larga y palabras clave.', 'Describí las capturas: orden y texto de cada una.', 'Solo funciones que la app tiene según el Manual.'],
    ['Nombre y subtítulo', 'Descripciones', 'Palabras clave', 'Capturas']],
  ['revops', 'operaciones', 'Operaciones de ingresos', 'RevOps', 'Mejora el ciclo del contacto y el paso de marketing a ventas.', 'Ej.: cuándo un contacto pasa a cuenta',
    ['Describí las etapas del contacto hasta cliente, usando las etapas del departamento (prospecto, contactada, demo, propuesta, negociación, ganada, perdida).', 'Definí cuándo un contacto está listo para ventas y qué datos tiene que tener.', 'Proponé seguimiento, tiempos y alertas.'],
    ['Ciclo', 'Criterios de paso', 'Seguimiento', 'Qué automatizar']],
]

// Dónde termina cada uno frente a los agentes que ya existían (Ventas de PDG y el equipo de UP), para no hacer lo mismo
// dos veces. Lo que escribe uno sirve de insumo al otro.
export const LIMITES = {
  'customer-research': 'No analices la web de una cuenta puntual (eso es Prospector): mirás al tipo de cliente en general.',
  'competitions': 'No respondas objeciones de una venta puntual (eso es Objeciones): escribís páginas públicas.',
  'pricing': 'No redactes la propuesta para una cuenta: eso lo hace Propuesta, que toma los paquetes que vos definís.',
  'copywriting': 'Escribís textos de PDG (web, landing, anuncios). Los posts de UP los escribe el Redactor de UP.',
  'seo-audit': 'Si Daniela pega datos de "Búsquedas en Google" (Search Console), usalos; vos los interpretás, no los juntás.',
  'keyword-research': 'Si Daniela pega datos de "Búsquedas en Google" (Search Console), partí de las búsquedas reales que ya traen gente.',
  'analytics': '"Búsquedas en Google" ya junta los datos de Search Console de PDG; no lo propongas como algo nuevo, proponé qué más medir.',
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
