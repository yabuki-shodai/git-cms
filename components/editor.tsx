'use client'
import { useEffect, useRef, useState } from 'react'
import { Crepe } from '@milkdown/crepe'
import { editorViewCtx } from '@milkdown/kit/core'
import { toggleStrongCommand, turnIntoTextCommand, wrapInBulletListCommand, wrapInHeadingCommand, wrapInOrderedListCommand } from '@milkdown/kit/preset/commonmark'
import { insertTableCommand } from '@milkdown/kit/preset/gfm'
import { callCommand } from '@milkdown/kit/utils'
import { Bold, Heading2, Heading3, List, ListOrdered, Pilcrow, Table2 } from 'lucide-react'

const formatting = [
  { label: '段落', icon: Pilcrow, command: callCommand(turnIntoTextCommand.key) },
  { label: '章の見出し', icon: Heading2, command: callCommand(wrapInHeadingCommand.key, 2) },
  { label: '条の見出し', icon: Heading3, command: callCommand(wrapInHeadingCommand.key, 3) },
  { label: '太字', icon: Bold, command: callCommand(toggleStrongCommand.key) },
  { label: '箇条書き', icon: List, command: callCommand(wrapInBulletListCommand.key) },
  { label: '番号付きリスト', icon: ListOrdered, command: callCommand(wrapInOrderedListCommand.key) },
  { label: '表を挿入', icon: Table2, command: callCommand(insertTableCommand.key, { row: 3, col: 3 }) },
]

export default function Editor({ value, onChange, invalid, disabled }: {
  value: string; onChange: (value: string) => void; invalid?: boolean; disabled?: boolean
}) {
  const root = useRef<HTMLDivElement>(null)
  const initial = useRef(value)
  const change = useRef(onChange)
  const editor = useRef<Crepe>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => { change.current = onChange }, [onChange])
  useEffect(() => {
    if (!root.current) return
    const host = document.createElement('div')
    root.current.appendChild(host)
    let active = true
    const crepe = new Crepe({ root: host, defaultValue: initial.current, features: {
      [Crepe.Feature.ImageBlock]: false,
      [Crepe.Feature.Latex]: false,
      [Crepe.Feature.CodeMirror]: false,
    }, featureConfigs: { [Crepe.Feature.Placeholder]: { text: '規程本文を入力', mode: 'block' } } })
    crepe.on(listener => listener.markdownUpdated((_context, markdown) => {
      if (active) change.current(markdown)
    }))
    const ready = crepe.create().then(() => {
      if (!active) return
      editor.current = crepe
      const editable = crepe.editor.action(ctx => ctx.get(editorViewCtx).dom)
      editable.setAttribute('role', 'textbox')
      editable.setAttribute('aria-multiline', 'true')
      editable.setAttribute('aria-labelledby', 'body-label')
      editable.id = 'regulation-body'
      setStatus('ready')
    }).catch(() => { if (active) setStatus('failed') })
    return () => {
      active = false
      editor.current = null
      host.remove()
      void ready.then(() => crepe.destroy()).catch(() => {})
    }
  }, [])
  useEffect(() => {
    if (status !== 'ready' || !editor.current) return
    const editable = editor.current.editor.action(ctx => ctx.get(editorViewCtx).dom)
    editable.setAttribute('aria-invalid', String(Boolean(invalid)))
    if (invalid) editable.setAttribute('aria-describedby', 'body-error')
    else editable.removeAttribute('aria-describedby')
  }, [invalid, status])

  return <div className="editor" inert={disabled || undefined}>
    <div className="editor-tools" role="group" aria-label="本文の書式">
      {formatting.map(({ label, icon: Icon, command }) => <button type="button" key={label} className="icon-button"
        aria-label={label} title={label} disabled={status !== 'ready'} onMouseDown={event => event.preventDefault()} onClick={() => {
          editor.current?.editor.action(ctx => {
            command(ctx)
            ctx.get(editorViewCtx).focus()
          })
        }}><Icon size={18} /></button>)}
    </div>
    {status === 'failed' && <p className="editor-notice" role="alert">本文エディターを読み込めませんでした。</p>}
    {status === 'loading' && <p className="editor-notice" role="status">本文エディターを読み込み中…</p>}
    <div ref={root} />
  </div>
}
