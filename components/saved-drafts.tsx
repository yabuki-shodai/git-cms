'use client'
import { useSyncExternalStore } from 'react'
import { Pencil } from 'lucide-react'
import { draftKey, draftUrl } from '@/lib/regulation-urls'

function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  return () => window.removeEventListener('storage', update)
}

function listDrafts(login: string) {
  const prefix = draftKey(login, '')
  try {
    return JSON.stringify(Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => {
      const value = JSON.parse(localStorage.getItem(key) ?? 'null')
      return { id: key.slice(prefix.length), base: value?.base, branch: value?.branch }
    }).filter(draft => typeof draft.base === 'string' && typeof draft.branch === 'string'))
  } catch { return '[]' }
}


export function SavedDrafts({ login, titles }: { login: string; titles: Record<string, string> }) {
  const data = useSyncExternalStore(subscribe, () => listDrafts(login), () => '')
  const drafts = data ? JSON.parse(data) as { id: string; branch: string; base: string }[] : []
  return <section className="panel">
    {drafts.map(({ id, branch, base }) => <div key={id} className="draft-row">
      <div><strong>{titles[id] || '新規規程'}</strong><small>{id}</small></div>
      <div className="actions">
        <button className="text-button" aria-label={`${id} を一覧から外す`} onClick={() => {
          localStorage.removeItem(draftKey(login, id))
          window.dispatchEvent(new Event('storage'))
        }}>一覧から外す</button>
        <a className="button" href={draftUrl(id, 'edit', base, branch)}>編集を再開</a>
      </div>
    </div>)}
    {!data ? <p className="empty" role="status">読み込み中…</p> : !drafts.length && <p className="empty">保存した改定案はありません。</p>}
  </section>
}

export function EditLink({ id, login }: { id: string; login: string }) {
  const record = useSyncExternalStore(subscribe, () => localStorage.getItem(draftKey(login, id)), () => null)
  const fallback = `/regulations/${encodeURIComponent(id)}/edit`
  let href = fallback
  if (record) {
    try {
      const { base, branch } = JSON.parse(record)
      if (typeof base === 'string' && typeof branch === 'string') href = draftUrl(id, 'edit', base, branch)
    } catch { /* Ignore stale browser data. */ }
  }
  return <a className="detail-action" href={href}><Pencil size={16} aria-hidden="true" />改定案を作成</a>
}
