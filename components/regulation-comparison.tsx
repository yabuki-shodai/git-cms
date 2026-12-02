import { diffChars, diffLines } from 'diff'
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

function textLines(text: string) {
  return text.replace(/\n$/, '').split('\n')
}

function compareRows(before: string, after: string) {
  const changes = diffLines(before, after, { newlineIsToken: false, ignoreNewlineAtEof: true })
  const rows: { before?: string; after?: string; changed: boolean }[] = []
  let removals: string[] = []
  let additions: string[] = []
  const flush = () => {
    for (let i = 0; i < Math.max(removals.length, additions.length); i++) {
      rows.push({ before: removals[i], after: additions[i], changed: true })
    }
    removals = []
    additions = []
  }
  for (const change of changes) {
    if (change.removed) removals.push(...textLines(change.value))
    else if (change.added) additions.push(...textLines(change.value))
    else {
      flush()
      for (const line of textLines(change.value)) rows.push({ before: line, after: line, changed: false })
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
      <table className="compare-table body-comparison">
        <thead><tr><th scope="col">改定前</th><th scope="col">改定後</th></tr></thead>
        <tbody>{rows.map((row, index) => {
          const parts = row.changed && row.before && row.after
            ? diffChars(row.before, row.after, { maxEditLength: 240 }) : undefined
          return <tr key={index}>
            <td className={row.changed && row.before !== undefined ? 'removed' : undefined}>
              {row.changed && row.before !== undefined && <small>削除</small>}
              <div>{parts ? parts.map((part, i) => part.added ? null : part.removed ? <del key={i}>{part.value}</del> : part.value)
                : row.changed && row.before !== undefined ? <del>{row.before || '（空行）'}</del> : row.before ?? '—'}</div>
            </td>
            <td className={row.changed && row.after !== undefined ? 'added' : undefined}>
              {row.changed && row.after !== undefined && <small>追加</small>}
              <div>{parts ? parts.map((part, i) => part.removed ? null : part.added ? <ins key={i}>{part.value}</ins> : part.value)
                : row.changed && row.after !== undefined ? <ins>{row.after || '（空行）'}</ins> : row.after ?? '—'}</div>
            </td>
          </tr>
        })}</tbody>
      </table>
    </section>
  </div>
}
