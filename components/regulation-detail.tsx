import { EllipsisVertical, History } from 'lucide-react'
import Breadcrumbs from './breadcrumbs'
import DocumentReader from './document-reader'
import PrintButton from './print-button'
import { EditLink } from './saved-drafts'
import type { Regulation } from '@/lib/model'

export default function RegulationDetail({ document, login, historyUrl }: { document: Regulation; login?: string; historyUrl: string }) {
  return <>
    <Breadcrumbs current={document.id} />
    <div className="heading document-heading">
      <h1>{document.title}</h1>
      <details className="actions detail-actions">
        <summary className="button" aria-label="操作メニュー" title="操作メニュー"><EllipsisVertical size={20} aria-hidden="true" /></summary>
        <div className="detail-actions-panel">
          <a className="detail-action" href={historyUrl}><History size={16} aria-hidden="true" />GitHub で変更履歴を確認</a>
          <PrintButton />
          {login && <EditLink id={document.id} login={login} />}
        </div>
      </details>
    </div>
    <dl className="document-meta">
      <div><dt>規程ID</dt><dd>{document.id}</dd></div>
      <div><dt>主管部門</dt><dd>{document.department.trim() || '未設定'}</dd></div>
      <div><dt>カテゴリ</dt><dd>{document.category.trim() || '未設定'}</dd></div>
    </dl>
    <DocumentReader body={document.body} title={document.title} />
  </>
}
