import { Extension } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { diferencias } from '../correccion.mjs'

// Las correcciones propuestas, subrayadas en la hoja. Siguen a su texto mientras se escribe; si ese texto cambia, se van.
const clave = new PluginKey('correcciones')
const NINGUNA = []
const textoEntre = (doc, desde, hasta) => doc.textBetween(desde, hasta, '\n', '\n')
let proximoId = 1

export const Correcciones = Extension.create({
  name: 'correcciones',
  addProseMirrorPlugins: () => [new Plugin({
    key: clave,
    state: {
      init: () => NINGUNA,
      apply(tr, lista) {
        const accion = tr.getMeta(clave)
        let nueva = lista
        if (tr.docChanged) nueva = nueva.map(c => ({ ...c, desde: tr.mapping.map(c.desde, 1), hasta: tr.mapping.map(c.hasta, -1) })).filter(c => c.desde < c.hasta && textoEntre(tr.doc, c.desde, c.hasta) === c.antes)
        if (accion?.sacar) nueva = nueva.filter(c => !accion.sacar.includes(c.id))
        if (accion?.poner) nueva = [...nueva.filter(c => !accion.poner.some(n => n.desde < c.hasta && c.desde < n.hasta)), ...accion.poner].sort((a, b) => a.desde - b.desde)
        return nueva.length ? nueva : NINGUNA
      },
    },
    props: {
      decorations: estado => DecorationSet.create(estado.doc, clave.getState(estado).map(c => Decoration.inline(c.desde, c.hasta, { class: 'correccion', title: `Corregir: ${c.despues}` }))),
    },
  })],
})

export const correccionesDe = editor => clave.getState(editor.state) ?? NINGUNA

// Los párrafos para revisar: los de la selección o, si no hay nada seleccionado, todos.
export function parrafosDe(editor) {
  const { doc, selection } = editor.state
  const parrafos = []
  const sumar = (nodo, pos) => {
    if (nodo.isTextblock && nodo.type.name !== 'codeBlock') parrafos.push({ pos: pos + 1, texto: textoEntre(nodo, 0, nodo.content.size) })
  }
  if (selection.empty) doc.descendants(sumar)
  else doc.nodesBetween(selection.from, selection.to, sumar)
  return parrafos
}

// La IA tarda: mientras tanto se pudo escribir. Se busca dónde quedó el trozo; si cambió, no se marca nada.
export function proponer(editor, trozo, corregido) {
  const lugares = []
  editor.state.doc.descendants((nodo, pos) => {
    if (!nodo.isTextblock) return
    const texto = textoEntre(nodo, 0, nodo.content.size)
    for (let i = texto.indexOf(trozo.texto); i >= 0; i = texto.indexOf(trozo.texto, i + 1)) lugares.push(pos + 1 + i)
  })
  if (!lugares.length) return
  const base = lugares.reduce((mejor, l) => Math.abs(l - trozo.pos) < Math.abs(mejor - trozo.pos) ? l : mejor)
  const poner = diferencias(trozo.texto, corregido).map(c => ({
    id: proximoId++, desde: base + c.desde, hasta: base + c.hasta, antes: c.antes, despues: c.despues,
    partes: c.partes.map(p => ({ desde: p.desde - c.desde, hasta: p.hasta - c.desde, despues: p.despues })),
  }))
  if (poner.length) editor.view.dispatch(editor.state.tr.setMeta(clave, { poner }))
}

export function aplicar(editor, ids) {
  const tr = editor.state.tr
  for (const c of correccionesDe(editor).filter(c => ids.includes(c.id)).reverse()) {
    for (const p of [...c.partes].reverse()) {
      if (p.despues) tr.insertText(p.despues, c.desde + p.desde, c.desde + p.hasta)
      else tr.delete(c.desde + p.desde, c.desde + p.hasta)
    }
  }
  editor.view.dispatch(tr.setMeta(clave, { sacar: ids }))
}

export const descartar = (editor, ids) => editor.view.dispatch(editor.state.tr.setMeta(clave, { sacar: ids }))

export function mostrar(editor, c) { editor.chain().setTextSelection({ from: c.desde, to: c.hasta }).scrollIntoView().run() }
