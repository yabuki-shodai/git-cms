'use client'
import { useEffect, useRef, useState } from 'react'
import { Crepe } from '@milkdown/crepe'

export default function Editor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const root = useRef<HTMLDivElement>(null)
  const initial = useRef(value)
  const change = useRef(onChange)
  const [error, setError] = useState(false)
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
    } })
    crepe.on(listener => listener.markdownUpdated((_context, markdown) => {
      if (active) change.current(markdown)
    }))
    const ready = crepe.create().catch(() => { if (active) setError(true) })
    return () => {
      active = false
      host.remove()
      void ready.then(() => crepe.destroy()).catch(() => {})
    }
  }, [])
  return <div className="editor">{error && <p role="alert">エディターを読み込めませんでした。</p>}<div ref={root} /></div>
}
