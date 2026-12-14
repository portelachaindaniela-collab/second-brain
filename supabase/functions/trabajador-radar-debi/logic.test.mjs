import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  claveOferta, fechaNavent, lugarSimple, leerListaLinkedin, leerDetalleLinkedin, ofertaNavent, textoFichaNavent,
  descartePorTitulo, descartePorRequisitos, leerVeredicto, areaPorPalabras, combinarFilas, fila, mailCrudo, cuerpoMail,
  asuntoMail, leerParametros, mailValido, urlPermisoMail, SCOPE_MAIL,
} from './logic.mjs'

const TARJETA = `<li>
  <div class="base-card relative base-search-card job-search-card" data-entity-urn="urn:li:jobPosting:4500153618">
    <a class="base-card__full-link absolute top-0" href="https://ar.linkedin.com/jobs/view/analista-de-fraude-y-riesgo-at-s-interio-limited-4500153618?position=1&amp;pageNum=0">
      <span class="sr-only">Analista de Fraude y Riesgo</span></a>
    <div class="base-search-card__info">
      <h3 class="base-search-card__title">
        Analista de Fraude y Riesgo
      </h3>
      <h4 class="base-search-card__subtitle"><a class="hidden-nested-link" href="https://www.linkedin.com/company/x">
        S-Interio Limited
      </a></h4>
      <div class="base-search-card__metadata">
        <span class="job-search-card__location">
          Cordoba, Córdoba, Argentina
        </span>
        <time class="job-search-card__listdate" datetime="2026-12-11">3 days ago</time>
</div></div></li>
<li><div class="base-card"><a class="base-card__full-link" href="https://ar.linkedin.com/jobs/view/fraud-investigations-senior-analyst-at-accenture-argentina-4495347372?trk=x"></a>
<h3 class="base-search-card__title">Fraud Investigations Senior Analyst</h3><h4 class="base-search-card__subtitle">Accenture Argentina</h4>
<span class="job-search-card__location">Buenos Aires, Buenos Aires Province, Argentina</span><time datetime="2026-12-14">hoy</time></div></li>`

test('LinkedIn: lee las tarjetas de la lista', () => {
  const [a, b] = leerListaLinkedin(TARJETA)
  assert.deepEqual(a, { portal: 'Linkedin', id: '4500153618', link: 'https://ar.linkedin.com/jobs/view/analista-de-fraude-y-riesgo-at-s-interio-limited-4500153618', titulo: 'Analista de Fraude y Riesgo', empresa: 'S-Interio Limited', lugar: 'Cordoba, Córdoba, Argentina', fecha: '2026-12-11' })
  assert.equal(b.titulo, 'Fraud Investigations Senior Analyst')
  assert.equal(b.empresa, 'Accenture Argentina')
  assert.equal(leerListaLinkedin('<html>nada</html>').length, 0)
})

test('LinkedIn: detalle, cerrada y página sin descripción (frenó las consultas)', () => {
  const d = leerDetalleLinkedin('<div class="description__text"><div class="show-more-less-html__markup relative">Requisitos:<br><ul><li>Estudiante avanzado de Abogacía</li></ul></div></div>')
  assert.equal(d.cerrada, false)
  assert.match(d.descripcion, /Estudiante avanzado de Abogacía/)
  assert.equal(leerDetalleLinkedin('<html><script>var x</script></html>'), null)
  assert.equal(leerDetalleLinkedin('<figure class="closed-job">No longer accepting applications</figure>').cerrada, true)
})

test('claveOferta: misma oferta, mismo número, aunque cambie el link', () => {
  assert.equal(claveOferta('https://ar.linkedin.com/jobs/view/fraud-investigations-senior-analyst-at-accenture-argentina-4495347372'), 'li:4495347372')
  assert.equal(claveOferta('https://www.linkedin.com/jobs/view/4495347372/?trk=1'), 'li:4495347372')
  assert.equal(claveOferta('https://www.bumeran.com.ar/empleos/administrativo-de-legales-confidencial-1118429186.html'), 'nv:1118429186')
  assert.equal(claveOferta('https://www.zonajobs.com.ar/empleos/otro-slug-1118429186.html'), 'nv:1118429186')
  assert.equal(claveOferta('https://ar.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-analista-en-retiro-B9BBED4AC1BBD0CF61373E686DCF3405'), 'ct:B9BBED4AC1BBD0CF61373E686DCF3405')
})

test('Bumeran: arma la oferta, el link por número y la fecha', () => {
  const o = ofertaNavent({ id: 1118687528, titulo: 'Suscriptor Junior Seguros Patrimoniales', empresa: 'Swiss Medical ', confidencial: false, localizacion: 'Capital Federal, Buenos Aires', fechaPublicacion: '03-12-2026', detalle: 'Buscamos &#x1f4aa; estudiante' }, 'Bumeran')
  assert.equal(o.link, 'https://www.bumeran.com.ar/empleos/suscriptor-junior-seguros-patrimoniales-swiss-medical-1118687528.html')
  assert.equal(o.fecha, '2026-12-03')
  assert.equal(o.empresa, 'Swiss Medical')
  assert.match(o.descripcion, /💪/)
  assert.equal(ofertaNavent({ id: 5, titulo: 'Administrativo de Legales', empresa: 'X', confidencial: true }, 'ZonaJobs').empresa, 'Empresa sin nombre')
  assert.equal(fechaNavent('nada'), '')
})

test('Bumeran: la ficha suma estudios y años del formulario', () => {
  const f = textoFichaNavent({ aviso: { estado: 'activo', descripcion: '<p>Tareas</p>', requisitos: { educacion: { tipoEstudio: { nombre: 'Universitario' }, estadoEstudio: { nombre: 'Graduado' }, excluyente: true }, experiencia: { minimo: 24, excluyente: false } } } })
  assert.match(f.descripcion, /Estudios: Universitario Graduado \(excluyente\)/)
  assert.match(f.descripcion, /2 años de experiencia \(no excluyente\)/)
  assert.equal(f.cerrada, false)
  assert.ok(descartePorRequisitos(f.descripcion))
  assert.equal(textoFichaNavent({}), null)
})

test('lugarSimple: lo deja corto como en la planilla', () => {
  assert.equal(lugarSimple('Capital Federal, Buenos Aires'), 'CABA')
  assert.equal(lugarSimple('Buenos Aires, Buenos Aires Province, Argentina'), 'Buenos Aires')
  assert.equal(lugarSimple('Argentina (Remote)'), 'Remoto')
  assert.equal(lugarSimple('Rosario, Santa Fe'), 'Rosario')
  assert.equal(lugarSimple(''), 'Sin dato')
})

test('título: descarta jefes, ventas, abogados recibidos y otros rubros', () => {
  assert.equal(descartePorTitulo('Gerente Técnico de seguros'), 'es de gerente o jefe')
  assert.equal(descartePorTitulo('Asesor/a comercial seguros- Paraná'), 'es de ventas')
  assert.equal(descartePorTitulo('Ejecutivo de Ventas Seguros'), 'es de ventas')
  assert.equal(descartePorTitulo('Abogado/a Junior'), 'es para abogado/a recibido/a')
  assert.equal(descartePorTitulo('Analista de Infraestructura y Cloud'), 'es de otro rubro')
  assert.equal(descartePorTitulo('Estudiante de Abogacía – Asistente de abogado'), null)
  assert.equal(descartePorTitulo('Analista de Siniestros Sr'), null)
  assert.equal(descartePorTitulo('Paralegal Healthcare LifeScience'), null)
  assert.equal(descartePorTitulo('Administrativo/a Mesa Médico Legal'), null)
  assert.equal(descartePorTitulo('Paid Media Semi Senior'), 'no es de sus búsquedas')
  assert.equal(descartePorTitulo('Analista Junior de Impuestos'), 'no es de sus búsquedas')
  assert.equal(descartePorTitulo('Monitoring & Testing Officer'), null)
  assert.equal(descartePorTitulo('Know Your Customer Associate'), null)
  assert.equal(descartePorTitulo('Analista de Investigación - Mercado Envíos'), null)
  assert.equal(descartePorTitulo('Estudiante de Abogacía – Administración y atención al cliente'), null)
})

test('requisitos: descarta si el título es obligatorio, no si es deseable o acepta estudiantes', () => {
  assert.ok(descartePorRequisitos('Requisitos:\nAbogado/a recibido/a con matrícula en CPACF'))
  assert.ok(descartePorRequisitos("Bachelor's degree in Law required."))
  assert.equal(descartePorRequisitos('Graduado/a o estudiante avanzado de Abogacía'), null)
  assert.equal(descartePorRequisitos('Título de abogado: deseable'), null)
  assert.equal(descartePorRequisitos("Law degree preferred. Strong English."), null)
  assert.equal(descartePorRequisitos('Valoramos título universitario en Derecho.'), null)
  assert.equal(descartePorRequisitos('Experiencia en atención al cliente'), null)
})

test('IA: lee el JSON aunque venga con texto alrededor, y cuida el área', () => {
  const o = { titulo: 'Fraud Investigations Senior Analyst' }
  assert.deepEqual(leerVeredicto('Listo:\n{"va": true, "motivo": "Acepta estudiantes", "puesto": "Analista Senior de Investigación de Fraude", "area": "Fraude y compliance"}', o),
    { va: true, motivo: 'Acepta estudiantes', puesto: 'Analista Senior de Investigación de Fraude', area: 'Fraude y compliance' })
  assert.equal(leerVeredicto('{"va": true, "puesto": "", "area": "Otra"}', { titulo: 'Analista de siniestros' }).area, 'Seguros')
  assert.equal(leerVeredicto('{"va": true, "puesto": ""}', o).puesto, o.titulo)
  assert.equal(leerVeredicto('no sé', o), null)
  assert.equal(leerVeredicto('{"va": "quizás"}', o), null)
  assert.equal(areaPorPalabras('Paralegal'), 'Legal')
})

test('planilla: suma lo nuevo, no repite por link, borra lo de más de 30 días y ordena', () => {
  const existentes = [
    ['2026-12-09', 'Analista de Fraude', 'YPF', 'Buenos Aires', 'Linkedin', 'https://ar.linkedin.com/jobs/view/analista-de-fraude-at-ypf-4493885661', 'Fraude y compliance'],
    ['2026-11-01', 'Vieja', 'X', 'CABA', 'Bumeran', 'https://www.bumeran.com.ar/empleos/vieja-111.html', 'Legal'],
    ['', '', '', '', '', '', ''],
  ]
  const nuevas = [
    ['2026-12-14', 'Nueva', 'Y', 'CABA', 'ZonaJobs', 'https://www.zonajobs.com.ar/empleos/nueva-222.html', 'Seguros'],
    ['2026-12-14', 'Repetida', 'YPF', 'CABA', 'Linkedin', 'https://www.linkedin.com/jobs/view/4493885661/', 'Legal'],
  ]
  const { filas, viejas } = combinarFilas(existentes, nuevas, '2026-12-14')
  assert.equal(viejas, 1)
  assert.deepEqual(filas.map(f => f[1]), ['Nueva', 'Analista de Fraude'])
})

test('fila: fecha, puesto simple, dónde corto y área', () => {
  const f = fila({ fecha: '', empresa: '', lugar: 'Capital Federal, Buenos Aires', portal: 'Bumeran', link: 'L' }, { puesto: 'Paralegal', area: 'Legal' }, '2026-12-14')
  assert.deepEqual(f, ['2026-12-14', 'Paralegal', 'Empresa sin nombre', 'CABA', 'Bumeran', 'L', 'Legal'])
})

test('mail: asunto, cuerpo con link a la planilla y formato de Gmail', () => {
  assert.equal(asuntoMail(1), 'Hay 1 oferta nueva para vos')
  assert.equal(asuntoMail(3), 'Hay 3 ofertas nuevas para vos')
  const html = cuerpoMail([['2026-12-14', 'Analista <Sr>', 'Empresa', 'CABA', 'Linkedin', 'https://x/1', 'Legal']], 'https://docs.google.com/spreadsheets/d/abc')
  assert.match(html, /Analista &lt;Sr&gt;/)
  assert.match(html, /docs\.google\.com\/spreadsheets\/d\/abc/)
  const raw = mailCrudo({ para: 'alguien@ejemplo.com', asunto: 'Hay 1 oferta nueva', html: '<p>Hola ñ</p>' })
  assert.doesNotMatch(raw, /[+/=]/)
  const texto = Buffer.from(raw, 'base64url').toString('utf8')
  assert.match(texto, /^To: alguien@ejemplo\.com\r\nSubject: =\?UTF-8\?B\?/)
  assert.match(Buffer.from(texto.split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8'), /Hola ñ/)
})

test('parámetros y permiso de mail', () => {
  assert.deepEqual(leerParametros({ planilla: ' id ', mail_para: 'a@b.co', max_ia_por_corrida: 500 }), { planilla: 'id', mail_para: 'a@b.co', max_ia_por_corrida: 60 })
  assert.equal(leerParametros(null).max_ia_por_corrida, 25)
  assert.equal(mailValido('a@b.co'), true)
  assert.equal(mailValido(''), false)
  const u = new URL(urlPermisoMail({ clientId: 'c', redirectUri: 'https://r', state: 's' }))
  assert.equal(u.searchParams.get('scope'), SCOPE_MAIL)
  assert.equal(u.searchParams.get('include_granted_scopes'), 'true')
})

test('Computrabajo: lee el listado y la fecha relativa', async () => {
  const { leerListaComputrabajo, fechaRelativa, claveOferta } = await import('./logic.mjs')
  const html = `<article class="box_offer sel " data-id='B9BBED4AC1BBD0CF61373E686DCF3405'>
    <h2 class="fs18 fwB prB"><a class="js-o-link fc_base" href="/ofertas-de-trabajo/oferta-de-trabajo-de-analista-de-fraude-en-retiro-B9BBED4AC1BBD0CF61373E686DCF3405#lc=x">
      Analista de Fraude </a></h2>
    <p class="dFlex vm_fx fs16 fc_base mt5"><span class="fwB">3,8</span><a class="fc_base t_ellipsis" href="x" offer-grid-article-company-url> Solventa </a></p>
    <p class="fs16 fc_base mt5">
        <span class="mr10">Retiro, Capital Federal</span></p>
    <p class="fs13 fc_aux mt15">Hace  2  d&#xED;as</p></article>`
  const [o] = leerListaComputrabajo(html, '2026-12-14')
  assert.equal(o.titulo, 'Analista de Fraude')
  assert.equal(o.empresa, 'Solventa')
  assert.equal(o.lugar, 'Retiro, Capital Federal')
  assert.equal(o.fecha, '2026-12-12')
  assert.equal(claveOferta(o.link), 'ct:B9BBED4AC1BBD0CF61373E686DCF3405')
  assert.equal(fechaRelativa('Ayer', '2026-12-14'), '2026-12-13')
  assert.equal(fechaRelativa('Hace 5 horas', '2026-12-14'), '2026-12-14')
  assert.equal(fechaRelativa('Hace más de 30 días', '2026-12-14'), '')
})

test('Computrabajo: el detalle corta antes de lo que es del sitio', async () => {
  const { leerDetalleComputrabajo } = await import('./logic.mjs')
  const d = leerDetalleComputrabajo(`<div class="mb40" div-link="oferta"><h2>Descripción de la oferta</h2><p>Buscamos estudiante avanzado.</p>
    <ul class="disc mbB"><li>Educación mínima: Universitario</li></ul><p class="fc_aux fs13 mbB mtB">Palabras clave: legal</p><p>Ofertas similares</p></div>`)
  assert.match(d.descripcion, /estudiante avanzado/)
  assert.match(d.descripcion, /Educación mínima/)
  assert.doesNotMatch(d.descripcion, /Palabras clave|similares/)
  assert.equal(leerDetalleComputrabajo('<html>nada</html>'), null)
})

test('solo acepta el token del workflow de BOOCA en master de este repo', async () => {
  const { oidcValido } = await import('./logic.mjs')
  const ok = { repository: 'portelachaindaniela-collab/second-brain', workflow_ref: 'portelachaindaniela-collab/second-brain/.github/workflows/radar-debi.yml@refs/heads/master' }
  assert.equal(oidcValido(ok), true)
  assert.equal(oidcValido({ ...ok, workflow_ref: ok.workflow_ref.replace('master', 'otra') }), false)
  assert.equal(oidcValido({ ...ok, repository: 'otra/second-brain' }), false)
})

test('de lo que manda la Action solo pasan ofertas de los cuatro portales', async () => {
  const { ofertasRecibidas } = await import('./logic.mjs')
  assert.equal(ofertasRecibidas('x'), null)
  const r = ofertasRecibidas([
    { portal: 'Bumeran', id: '1', link: 'https://www.bumeran.com.ar/empleos/analista-1234567.html', titulo: 'Analista', fecha: '2026-12-10', descripcion: 'texto' },
    { portal: 'Otro', link: 'https://malo.com/x' },
    { portal: 'Linkedin', link: 'https://malo.com/jobs/view/123456789' },
    { portal: 'Linkedin', id: '4100000000', link: 'https://www.linkedin.com/jobs/view/4100000000', titulo: 'Paralegal', fecha: 'ayer' },
  ])
  assert.equal(r.length, 2)
  assert.deepEqual(r[0].detalle, { descripcion: 'texto', cerrada: false })
  assert.equal(r[1].detalle, null)
  assert.equal(r[1].fecha, '')
})
