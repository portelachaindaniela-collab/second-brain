// Analizador local: todo corre en el navegador, el documento no se envía a ningún servidor.

const TYPES = {
  alquiler: {
    label: 'Contrato de alquiler',
    words: [/locador/gi, /locatari/gi, /inquilin/gi, /alquiler/gi, /locaci[oó]n/gi, /inmueble/gi, /expensas/gi],
  },
  poliza: {
    label: 'Póliza de seguro',
    words: [/asegurad/gi, /asegurador/gi, /p[oó]liza/gi, /siniestro/gi, /prima/gi, /franquicia/gi, /cobertura/gi],
  },
  laboral: {
    label: 'Contrato de trabajo',
    words: [/empleador/gi, /trabajador/gi, /remuneraci[oó]n/gi, /jornada/gi, /per[ií]odo de prueba/gi, /salario/gi, /puesto/gi],
  },
}

// level: 'ojo' (mirá bien) · 'info' (bueno saberlo)
const RULES = [
  // ---------- Alquiler ----------
  {
    id: 'ajuste', types: ['alquiler'], level: 'ojo',
    re: /(ajust|actualiz|aument)\w*[^.;]{0,160}?(mensual|bimestral|trimestral|cuatrimestral|semestral|anual|cada\s+\w+\s+meses|ICL|IPC|[ií]ndice|CAC|casa propia)/i,
    title: 'Cómo aumenta el alquiler',
    explain: (m) => `El precio se actualiza (${m[2]}). No mires solo lo que pagás el primer mes: calculá cuánto vas a pagar dentro de un año.`,
  },
  {
    id: 'dolares', types: ['alquiler', 'poliza', 'laboral'], level: 'ojo',
    re: /(d[oó]lares|USD|U\$S|u\$d|moneda extranjera)/i,
    title: 'Hay montos en dólares',
    explain: () => 'Si cobrás en pesos y pagás en dólares, cualquier salto del tipo de cambio te pega directo. Fijate qué cotización usan (oficial, MEP, blue).',
  },
  {
    id: 'expensas-extra', types: ['alquiler'], level: 'ojo',
    re: /expensas\s+extraordinarias[^.;]{0,180}?(locatari|inquilin)/i,
    title: 'Te cargan expensas extraordinarias',
    explain: () => 'Las extraordinarias (arreglos grandes del edificio, obras) suelen corresponderle al dueño. Es un punto para negociar.',
  },
  {
    id: 'expensas', types: ['alquiler'], level: 'info',
    re: /expensas/i,
    title: 'Expensas',
    explain: () => 'Sumalas al alquiler para saber el costo real por mes, y preguntá cuánto vinieron las últimas.',
  },
  {
    id: 'rescision', types: ['alquiler'], level: 'ojo',
    re: /(rescind\w*|rescisi[oó]n|resolver anticipadamente|resoluci[oó]n anticipada)[^.;]{12,220}/i,
    title: 'Qué pasa si te querés ir antes',
    explain: () => 'Mirá desde cuándo podés irte y cuánto pagás de penalidad. Es lo que más sorprende a la gente cuando necesita mudarse.',
  },
  {
    id: 'deposito', types: ['alquiler'], level: 'info',
    re: /(dep[oó]sito en garant[ií]a|dep[oó]sito)[^.;]{12,160}/i,
    title: 'Depósito',
    explain: () => 'Fijate cuánto es, en qué moneda se devuelve y en qué plazo. Sacá fotos del estado del lugar al entrar.',
  },
  {
    id: 'garantia', types: ['alquiler'], level: 'info',
    re: /(fiador|garante|seguro de cauci[oó]n|garant[ií]a propietaria|recibo de sueldo)/i,
    title: 'Garantía',
    explain: () => 'Revisá qué tipo de garantía piden y si aceptan alternativas (seguro de caución, recibos de sueldo). El garante suele responder por todo lo que debas.',
  },
  {
    id: 'reparaciones', types: ['alquiler'], level: 'ojo',
    re: /(reparaci[oó]n|reparaciones|arreglos?|mantenimiento)[^.;]{0,200}?(a cargo de(?:l| la)|por cuenta de(?:l| la)|abonar[aá](?: el| la))\s+(locatari|inquilin)/i,
    title: 'Arreglos a tu cargo',
    explain: () => 'Separá lo que es desgaste por uso (tuyo) de lo estructural o de instalaciones (normalmente del dueño). Si dice "todas las reparaciones", conviene negociarlo.',
  },
  {
    id: 'plazo', types: ['alquiler'], level: 'info',
    re: /(plazo|t[eé]rmino|duraci[oó]n)[^.;]{0,100}?(\d+|uno|un|dos|tres|cuatro|seis|doce|veinticuatro|treinta y seis)\s*\(?\d*\)?\s*(años|año|meses)/i,
    title: 'Cuánto dura',
    explain: (m) => `Duración: ${m[2]} ${m[3]}. Anotate la fecha de vencimiento y desde cuándo tenés que avisar si no renovás.`,
  },
  {
    id: 'subalquiler', types: ['alquiler'], level: 'info',
    re: /(subalquil|sublocar|sublocaci[oó]n|ceder el contrato|cesi[oó]n)/i,
    title: 'Subalquilar o ceder',
    explain: () => 'Suele estar prohibido. Si pensás compartir el lugar o que alguien más viva ahí, aclaralo antes de firmar.',
  },
  {
    id: 'mascotas', types: ['alquiler'], level: 'info',
    re: /(mascota|animales)/i,
    title: 'Mascotas',
    explain: () => 'El contrato menciona animales. Si tenés perro o gato, que quede escrito que está permitido.',
  },
  // ---------- Póliza ----------
  {
    id: 'franquicia', types: ['poliza'], level: 'ojo',
    re: /(franquicia|deducible)[^.;]{0,160}/i,
    title: 'Franquicia: la parte que pagás vos',
    explain: () => 'Si hay un siniestro, el seguro paga solo lo que supere este monto. Una franquicia alta abarata la cuota pero te deja más expuesta.',
  },
  {
    id: 'exclusiones', types: ['poliza'], level: 'ojo',
    re: /(exclusi[oó]n|exclusiones|quedan excluid|se excluye|no cubre|no cubrir[aá]|no indemnizar[aá]|no estar[aá]n cubiert)[^.;]{0,200}/i,
    title: 'Lo que NO cubre',
    explain: () => 'Las exclusiones son donde se cae la mayoría de los reclamos. Leelas con lo que más te preocupa en mente (robo, granizo, inundación, conductor no habilitado…).',
  },
  {
    id: 'carencia', types: ['poliza'], level: 'ojo',
    re: /(carencia|per[ií]odo de espera)[^.;]{0,160}/i,
    title: 'Período de carencia',
    explain: () => 'Durante ese tiempo desde que contratás, algunas coberturas todavía no funcionan.',
  },
  {
    id: 'denuncia', types: ['poliza'], level: 'ojo',
    re: /(denunci|comunic|notific)\w*[^.;]{0,120}?(\d+|tres|cinco|diez)\s*\(?\d*\)?\s*(d[ií]as|horas)/i,
    title: 'Plazo para avisar un siniestro',
    explain: (m) => `Tenés ${m[2]} ${m[3]} para avisar. Si te pasás, te pueden rechazar el reclamo. Guardalo en el celular.`,
  },
  {
    id: 'suma', types: ['poliza'], level: 'info',
    re: /suma asegurada[^.;]{0,160}/i,
    title: 'Suma asegurada',
    explain: () => 'Es el máximo que te pueden pagar. Si quedó desactualizada con la inflación, ante un siniestro total cobrás de menos.',
  },
  {
    id: 'renovacion', types: ['poliza', 'alquiler', 'laboral'], level: 'ojo',
    re: /(renovaci[oó]n autom[aá]tica|se renovar[aá] autom[aá]ticamente|renueva autom[aá]ticamente|t[aá]cita reconducci[oó]n)/i,
    title: 'Se renueva solo',
    explain: () => 'Si no avisás a tiempo, sigue corriendo (y cobrando). Fijate con cuánta anticipación hay que dar de baja.',
  },
  {
    id: 'prima-ajuste', types: ['poliza'], level: 'info',
    re: /(prima|cuota|premio)[^.;]{0,100}?(ajust|actualiz|modific)/i,
    title: 'La cuota puede cambiar',
    explain: () => 'La póliza permite modificar lo que pagás. Preguntá cada cuánto y con qué criterio.',
  },
  {
    id: 'subrogacion', types: ['poliza'], level: 'info',
    re: /subroga/i,
    title: 'Subrogación',
    explain: () => 'Después de pagarte, la aseguradora puede reclamarle al responsable en tu nombre. No hace falta que hagas nada, pero no firmes acuerdos con el tercero sin avisarle.',
  },
  // ---------- Laboral ----------
  {
    id: 'prueba', types: ['laboral'], level: 'info',
    re: /per[ií]odo de prueba[^.;]{0,160}/i,
    title: 'Período de prueba',
    explain: () => 'Durante ese tiempo te pueden desvincular más fácil. Fijate cuánto dura y que esté registrado desde el primer día.',
  },
  {
    id: 'monotributo', types: ['laboral'], level: 'ojo',
    re: /(monotribut|factura|locaci[oó]n de servicios|prestador independiente)/i,
    title: 'Te contratan como independiente',
    explain: () => 'Si tenés horario fijo, jefe y trabajás solo para ellos pero facturás, puede ser una relación de dependencia encubierta: sin aguinaldo, vacaciones pagas ni indemnización.',
  },
  {
    id: 'nocompetencia', types: ['laboral'], level: 'ojo',
    re: /(no competencia|exclusividad|abstenerse de prestar)[^.;]{0,160}/i,
    title: 'Exclusividad o no competencia',
    explain: () => 'Te puede limitar para trabajar en otro lado, incluso después de irte. Mirá cuánto dura y si te pagan algo a cambio.',
  },
  {
    id: 'jornada', types: ['laboral'], level: 'info',
    re: /(jornada|horas extra|horario)[^.;]{0,160}/i,
    title: 'Horario y horas extra',
    explain: () => 'Confirmá cuántas horas son y cómo se pagan las extra. "Disponibilidad total" es una alarma.',
  },
  {
    id: 'confidencialidad', types: ['laboral'], level: 'info',
    re: /confidencial/i,
    title: 'Confidencialidad',
    explain: () => 'Es común. Solo fijate que no te impida contar tu experiencia laboral en general.',
  },
  // ---------- Para todos ----------
  {
    id: 'punitorios', types: ['alquiler', 'poliza', 'laboral'], level: 'ojo',
    re: /(punitori|inter[eé]s(es)?\s+moratori|multa diaria|multa de)[^.;]{0,160}/i,
    title: 'Multas o intereses por atraso',
    explain: () => 'Si te atrasás, esto se acumula rápido. Fijate el porcentaje y si es diario o mensual.',
  },
  {
    id: 'renuncia', types: ['alquiler', 'poliza', 'laboral'], level: 'ojo',
    re: /renuncia[^.;]{0,60}?(derecho|reclam|acci[oó]n)/i,
    title: 'Renunciás a algún derecho',
    explain: () => 'Una cláusula que te hace renunciar a reclamar merece que la mire una abogada. Algunas ni siquiera son válidas.',
  },
  {
    id: 'jurisdiccion', types: ['alquiler', 'poliza', 'laboral'], level: 'info',
    re: /(jurisdicci[oó]n|tribunales)[^.;]{0,160}/i,
    title: 'Dónde se resuelve un conflicto',
    explain: () => 'Si los tribunales que ponen quedan lejos de donde vivís, reclamar te va a costar más.',
  },
]

const MISSING = {
  alquiler: [
    { needs: 'ajuste', title: 'No encontramos cómo aumenta', explain: 'Preguntá por escrito cada cuánto se actualiza el precio y con qué índice.' },
    { needs: 'rescision', title: 'No encontramos cómo irte antes', explain: 'Pedí que quede escrito desde cuándo y con qué penalidad podés rescindir.' },
  ],
  poliza: [
    { needs: 'exclusiones', title: 'No encontramos las exclusiones', explain: 'Suelen estar en las condiciones generales, un anexo aparte. Pedilo: es lo más importante de la póliza.' },
    { needs: 'denuncia', title: 'No encontramos el plazo para avisar un siniestro', explain: 'Preguntalo y anotalo: si avisás tarde te pueden rechazar.' },
  ],
  laboral: [
    { needs: 'jornada', title: 'No encontramos el horario', explain: 'Pedí que figure la jornada y cómo se pagan las horas extra.' },
  ],
}

function clean(text) {
  return text.replace(/\s+/g, ' ').trim()
}

function snippetAround(text, index, length) {
  while (index + length < text.length && /[\p{L}\p{N}]/u.test(text[index + length])) length++
  let start = index
  let end = index + length
  const stops = /[.;\n]/
  let steps = 0
  while (start > 0 && !stops.test(text[start - 1]) && steps < 160) { start--; steps++ }
  steps = 0
  while (end < text.length && !stops.test(text[end]) && steps < 220) { end++; steps++ }
  const before = clean(text.slice(start, index))
  const hit = clean(text.slice(index, index + length))
  const after = clean(text.slice(index + length, end + 1))
  return {
    before: (start > 0 && steps >= 160 ? '…' : '') + before,
    hit,
    after,
  }
}

export function detectType(text) {
  let best = null
  let bestScore = 0
  for (const [key, t] of Object.entries(TYPES)) {
    const score = t.words.reduce((n, re) => n + (text.match(re)?.length ?? 0), 0)
    if (score > bestScore) { best = key; bestScore = score }
  }
  return bestScore >= 2 ? best : null
}

export function analyze(text, forcedType) {
  const type = forcedType || detectType(text)
  if (!type) return { type: null, label: null, flags: [], missing: [] }

  const flags = []
  const found = new Set()
  for (const rule of RULES) {
    if (!rule.types.includes(type)) continue
    const m = rule.re.exec(text)
    if (!m) continue
    // Si ya marcamos expensas extraordinarias, no repetimos la de expensas genérica
    if (rule.id === 'expensas' && found.has('expensas-extra')) continue
    found.add(rule.id)
    flags.push({
      id: rule.id,
      level: rule.level,
      title: rule.title,
      explain: rule.explain(m),
      snippet: snippetAround(text, m.index, m[0].length),
    })
  }
  flags.sort((a, b) => (a.level === b.level ? 0 : a.level === 'ojo' ? -1 : 1))

  const missing = (MISSING[type] || []).filter((x) => !found.has(x.needs))
  return { type, label: TYPES[type].label, flags, missing }
}

export const TYPE_OPTIONS = Object.entries(TYPES).map(([value, t]) => ({ value, label: t.label }))

export const SAMPLE = `CONTRATO DE LOCACIÓN DE VIVIENDA

Entre el Sr. Juan Pérez, en adelante EL LOCADOR, y la Sra. María Gómez, en adelante LA LOCATARIA, se celebra el presente contrato de locación sujeto a las siguientes cláusulas.

PRIMERA: Objeto. EL LOCADOR da en locación a LA LOCATARIA el inmueble ubicado en la calle Falsa 123, destinado exclusivamente a vivienda.

SEGUNDA: Plazo. El plazo de la locación será de dos (2) años contados desde la firma del presente.

TERCERA: Precio. El precio mensual se fija en la suma de pesos seiscientos mil. El precio se actualizará en forma trimestral conforme la variación del Índice de Precios al Consumidor (IPC) publicado por el INDEC.

CUARTA: Expensas. Las expensas ordinarias y las expensas extraordinarias estarán a cargo de LA LOCATARIA.

QUINTA: Depósito. LA LOCATARIA entrega en este acto la suma equivalente a un mes de alquiler en concepto de depósito en garantía, que será restituido al finalizar la locación.

SEXTA: Garantía. Se constituye como fiador solidario el Sr. Carlos Gómez, quien responde por todas las obligaciones del presente.

SÉPTIMA: Reparaciones. Todas las reparaciones del inmueble, incluidas las de instalaciones, estarán a cargo de la locataria.

OCTAVA: Rescisión. LA LOCATARIA podrá rescindir el contrato transcurridos seis meses, debiendo abonar una indemnización equivalente a un mes de alquiler.

NOVENA: Mora. En caso de atraso en el pago se devengará un interés punitorio del 1% diario.

DÉCIMA: Queda prohibido subalquilar total o parcialmente el inmueble, así como la tenencia de mascotas.

UNDÉCIMA: Las partes se someten a la jurisdicción de los tribunales ordinarios de la Ciudad de Buenos Aires.`
