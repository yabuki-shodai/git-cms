import { diffArrays, diffChars } from 'diff'
import Markdown from 'react-markdown'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import { unified } from 'unified'
import { parse } from 'yaml'
import type { Fields } from '@/lib/model'

const metadata = [
  ['id', '規程ID'], ['title', '規程名'], ['department', '主管部門'], ['category', 'カテゴリ'],
] as const

function splitDocument(markdown: string | null, id: string): Fields {
  const empty = { id: '', title: '', department: '', category: '', body: '' }
  if (markdown === null) return empty
  const header = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(markdown)
  const hasHeader = header?.index === 0
  let values: Partial<Fields> = {}
  if (hasHeader) {
    try {
      values = parse(header[1], { maxAliasCount: 0 }) ?? {}
    } catch {
      // The API validates front matter before a regulation can be edited.
    }
  }
  const body = (hasHeader ? markdown.slice(header[0].length) : markdown).trim()
  return {
    id,
    title: String(values.title ?? body.match(/^# +(.+)$/m)?.[1].trim() ?? id),
    department: String(values.department ?? ''),
    category: String(values.category ?? ''),
    body: body.replace(/\r\n/g, '\n'),
  }
}

const parser = unified().use(remarkParse).use(remarkGfm)
type Block = { markdown: string; plainText?: string }

function documentBlocks(body: string): Block[] {
  const nodes = parser.parse(body).children
  const sourceOf = (node: typeof nodes[number]) => body.slice(node.position?.start.offset ?? 0, node.position?.end.offset ?? 0)
  const definitions = nodes.filter(node => node.type === 'definition' || node.type === 'footnoteDefinition')
  return nodes.flatMap(node => {
    if (node.type === 'definition' || node.type === 'footnoteDefinition') return []
    const source = sourceOf(node)
    if (!source.replace(/<br\s*\/?>/gi, '').trim()) return []
    const references = new Set<string>()
    function findReferences(value: unknown) {
      if (!value || typeof value !== 'object') return
      const node = value as { type?: string; identifier?: string; children?: unknown[] }
      if (node.type?.endsWith('Reference') && node.identifier) references.add(node.identifier)
      node.children?.forEach(findReferences)
    }
    findReferences(node)
    // Follow references nested in footnote definitions as well.
    for (let size = -1; size !== references.size;) {
      size = references.size
      for (const definition of definitions) {
        if ('identifier' in definition && references.has(definition.identifier)) findReferences(definition)
      }
    }
    const related = definitions.filter(definition => 'identifier' in definition && references.has(definition.identifier))
    const markdown = [source, ...related.map(sourceOf)].join('\n\n')
    const plainText = node.type === 'paragraph' && node.children.every(child => child.type === 'text')
      ? node.children.map(child => child.type === 'text' ? child.value : '').join('') : undefined
    return [{ markdown, plainText }]
  })
}

function compareRows(before: string, after: string) {
  const changes = diffArrays(documentBlocks(before), documentBlocks(after), {
    comparator: (a, b) => a.markdown === b.markdown,
  })
  const rows: { before?: Block; after?: Block; changed: boolean }[] = []
  let removals: Block[] = []
  let additions: Block[] = []
  const flush = () => {
    for (let index = 0; index < Math.max(removals.length, additions.length); index++) {
      rows.push({ before: removals[index], after: additions[index], changed: true })
    }
    removals = []
    additions = []
  }
  for (const change of changes) {
    if (change.removed) removals.push(...change.value)
    else if (change.added) additions.push(...change.value)
    else {
      flush()
      for (const block of change.value) rows.push({ before: block, after: block, changed: false })
    }
  }
  flush()
  return rows
}

export function Comparison({ id, before, after }: { id: string; before: string | null; after: string }) {
  const original = splitDocument(before, id)
  const revised = splitDocument(after, id)
  const rows = compareRows(original.body, revised.body)
  return <div className="comparison">
    <section aria-labelledby="compare-metadata">
      <h2 id="compare-metadata">基本情報</h2>
      <table className="compare-table metadata-comparison">
        <thead><tr><th scope="col">項目</th><th scope="col">改定前</th><th scope="col">改定後</th></tr></thead>
        <tbody>{metadata.map(([key, label]) => {
          const changed = original[key] !== revised[key]
          return <tr key={key}><th scope="row">{label}</th>
            <td className={changed && original[key] ? 'removed' : undefined}>{changed && original[key] ? <><small>削除</small><del>{original[key]}</del></> : original[key] || '—'}</td>
            <td className={changed && revised[key] ? 'added' : undefined}>{changed && revised[key] ? <><small>追加</small><ins>{revised[key]}</ins></> : revised[key] || '—'}</td>
          </tr>
        })}</tbody>
      </table>
    </section>
    <section aria-labelledby="compare-body">
      <h2 id="compare-body">規程本文</h2>
      {rows.some(row => row.changed) ? <table className="compare-table body-comparison">
        <thead><tr><th scope="col">改定前</th><th scope="col">改定後</th></tr></thead>
        <tbody>{rows.map((row, index) => {
          const parts = row.changed && row.before?.plainText && row.after?.plainText &&
            row.before.plainText !== row.after.plainText
            ? diffChars(row.before.plainText, row.after.plainText, { maxEditLength: 240 }) : undefined
          return <tr key={index}>{(['before', 'after'] as const).map(side => {
            const block = row[side]
            const removed = side === 'before'
            return <td key={side} className={row.changed && block ? removed ? 'removed' : 'added' : undefined}>
              {row.changed && block && <small className="change-label">{removed ? '削除' : '追加'}</small>}
              {block && <div className="comparison-markdown">
                {parts ? <p>{parts.map((part, partIndex) => {
                  if (removed && part.added || !removed && part.removed) return null
                  if (part.removed) return <del key={partIndex}>{part.value}</del>
                  if (part.added) return <ins key={partIndex}>{part.value}</ins>
                  return part.value
                })}</p> : <Markdown remarkPlugins={[remarkGfm]} remarkRehypeOptions={{ clobberPrefix: `comparison-${side}-${index}-` }}>{block.markdown}</Markdown>}
              </div>}
            </td>
          })}</tr>
        })}</tbody>
      </table> : <p className="comparison-empty">本文に表示上の変更はありません。</p>}
    </section>
  </div>
}
