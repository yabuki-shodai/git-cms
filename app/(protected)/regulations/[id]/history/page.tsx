import { notFound } from 'next/navigation'
import Breadcrumbs from '@/components/breadcrumbs'
import { withRegulations } from '@/lib/regulation-pages'
import { regulationUrl } from '@/lib/regulation-urls'
import { versionDate, versionSummary } from '@/lib/regulation-display'

export default async function History({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^REG-[0-9]{3,}$/.test(id)) notFound()
  const { current, versions } = await withRegulations(async store => {
    const [current, versions] = await Promise.all([store.current(id), store.history(id)])
    return { current, versions }
  })
  if (!current.document && !versions.length) notFound()
  const href = regulationUrl(id)
  return <>
    <Breadcrumbs current="変更履歴" parent={{ label: id, href }} />
    <div className="heading"><div><h1>変更履歴</h1><p>{current.document?.title ?? id}</p></div></div>
    <div className="panel history-panel">
      {versions.length ? <table className="history-table" aria-label="変更履歴">
        <thead><tr><th scope="col">変更概要</th><th scope="col">変更者</th><th scope="col">変更日時（日本時間）</th><th scope="col"><span className="sr-only">操作</span></th></tr></thead>
        <tbody>{[...versions].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).map(version => <tr key={version.sha}>
          <td><strong>{versionSummary(version.message)}</strong></td><td>{version.author.trim() || '未設定'}</td>
          <td><time dateTime={version.date || undefined}>{versionDate(version.date)}</time></td>
          <td><a className="button" href={`${href}/history/${version.sha}`} aria-label={`${versionDate(version.date)} の版を閲覧`}>過去版を閲覧</a></td>
        </tr>)}</tbody>
      </table> : <p className="empty">変更履歴はありません。</p>}
    </div>
  </>
}
