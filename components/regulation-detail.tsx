import { EllipsisVertical, History } from 'lucide-react'
import Breadcrumbs from './breadcrumbs'
import DocumentReader from './document-reader'
import PrintButton from './print-button'
import { EditLink } from './saved-drafts'
import type { Regulation, Version } from '@/lib/model'
import { versionDate } from '@/lib/regulation-display'
import { regulationUrl } from '@/lib/regulation-urls'

export default function RegulationDetail({ document, login, past }: { document: Regulation; login?: string; past?: Version }) {
  const href = regulationUrl(document.id)
  return <>
    <Breadcrumbs current={past ? '過去版' : document.id} parent={past ? { label: '変更履歴', href: `${href}/history` } : undefined} />
    {past && <div className="notice past-notice" role="status">
      <div><strong>過去版を表示しています</strong><span>{versionDate(past.date)}</span></div>
      <a className="button" href={href}>現行版を表示</a>
    </div>}
    <div className="heading document-heading">
      <h1>{document.title}</h1>
      <details className="actions detail-actions">
        <summary className="button" aria-label="操作メニュー" title="操作メニュー"><EllipsisVertical size={20} aria-hidden="true" /></summary>
        <div className="detail-actions-panel">
          {!past && <a className="detail-action" href={`${href}/history`}><History size={16} aria-hidden="true" />変更履歴</a>}
          <PrintButton />
          {login && !past && <EditLink id={document.id} login={login} />}
        </div>
      </details>
    </div>
    <dl className="document-meta">
      <div><dt>規程ID</dt><dd>{document.id}</dd></div>
      <div><dt>主管部門</dt><dd>{document.department.trim() || '未設定'}</dd></div>
      <div><dt>カテゴリ</dt><dd>{document.category.trim() || '未設定'}</dd></div>
      {past && <div><dt>版</dt><dd>過去版（{versionDate(past.date)}）</dd></div>}
    </dl>
    <DocumentReader body={document.body} title={document.title} />
  </>
}
