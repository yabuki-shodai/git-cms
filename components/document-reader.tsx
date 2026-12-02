'use client'
import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export default function DocumentReader({ body, title }: { body: string; title: string }) {
  const article = useRef<HTMLElement>(null)
  const [headings, setHeadings] = useState<{ id: string; label: string; level: number }[]>([])
  const firstLine = body.split('\n', 1)[0]
  const content = firstLine.replace(/^#\s+/, '').trim() === title && firstLine.startsWith('# ')
    ? body.slice(firstLine.length).trimStart() : body

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const nodes = article.current?.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')
      setHeadings(Array.from(nodes ?? [], (node, index) => {
        const id = `regulation-heading-${index + 1}`
        node.id = id
        node.tabIndex = -1
        return { id, label: node.textContent?.trim() || '見出し', level: Number(node.tagName.slice(1)) }
      }))
    })
    return () => cancelAnimationFrame(frame)
  }, [content])

  const firstLevel = Math.min(...headings.map(heading => heading.level))
  return <div className={headings.length ? 'reader reader-with-toc' : 'reader'}>
    {headings.length > 0 && <nav className="document-toc" aria-label="目次">
      <p>目次</p>
      <ol>{headings.map(heading => <li key={heading.id} style={{ paddingInlineStart: Math.min(3, heading.level - firstLevel) * 12 }}>
        <a href={`#${heading.id}`} onClick={event => {
          const target = document.getElementById(heading.id)
          if (!target) return
          event.preventDefault()
          target.focus({ preventScroll: true })
          target.scrollIntoView({ block: 'start' })
        }}>{heading.label}</a>
      </li>)}</ol>
    </nav>}
    <article ref={article} className="document panel" aria-label="規程本文">
      <Markdown remarkPlugins={[remarkGfm]} components={{
        table: ({ children }) => <div className="document-table"><table>{children}</table></div>,
      }}>{content}</Markdown>
    </article>
  </div>
}
