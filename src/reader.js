// Lee PDFs, fotos y texto en el navegador. Nada se sube a ningún servidor.
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const MAX_OCR_PAGES = 6

async function ocr(images, onProgress) {
  const { createWorker } = await import('tesseract.js')
  let current = 0
  const worker = await createWorker('spa', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.(`Leyendo la imagen ${current + 1} de ${images.length}… ${Math.round(m.progress * 100)}%`)
      } else if (m.status?.includes('loading')) {
        onProgress?.('Preparando el lector de fotos (la primera vez tarda un poco)…')
      }
    },
  })
  let text = ''
  for (current = 0; current < images.length; current++) {
    const { data } = await worker.recognize(images[current])
    text += data.text + '\n'
  }
  await worker.terminate()
  return text
}

async function readPdf(file, onProgress) {
  onProgress?.('Abriendo el PDF…')
  const buf = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: buf }).promise
  let text = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.(`Leyendo página ${i} de ${pdf.numPages}…`)
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    text += content.items.map((it) => ('str' in it ? it.str : '') + (it.hasEOL ? '\n' : ' ')).join('') + '\n'
  }
  if (text.replace(/\s/g, '').length > 80) return text

  // PDF escaneado: lo pasamos a imagen y lo leemos como foto
  const canvases = []
  const pages = Math.min(pdf.numPages, MAX_OCR_PAGES)
  for (let i = 1; i <= pages; i++) {
    onProgress?.(`El PDF es una imagen escaneada. Preparando página ${i}…`)
    const page = await pdf.getPage(i)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
    canvases.push(canvas)
  }
  return ocr(canvases, onProgress)
}

export async function readFiles(files, onProgress) {
  const list = Array.from(files)
  let text = ''
  const images = []
  for (const file of list) {
    const name = file.name.toLowerCase()
    if (file.type === 'application/pdf' || name.endsWith('.pdf')) {
      text += (await readPdf(file, onProgress)) + '\n'
    } else if (file.type.startsWith('image/')) {
      images.push(file)
    } else if (file.type.startsWith('text/') || name.endsWith('.txt')) {
      text += (await file.text()) + '\n'
    } else {
      throw new Error(`No podemos leer "${file.name}". Probá con un PDF, una foto o pegando el texto.`)
    }
  }
  if (images.length) text += await ocr(images, onProgress)
  return text
}
