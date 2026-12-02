'use client'
import { useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import type { Fields } from '@/lib/model'
import { mutate, type SavedDraft } from './regulation-mutations'

export function RevisionSubmission({ fields, draft, base, editHref }: { fields: Fields; draft: SavedDraft; base: string; editHref: string }) {
  const [reason, setReason] = useState('')
  const [pr, setPr] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (busy || pr) return
    setBusy(true)
    setError('')
    try {
      const result = await mutate<{ url: string }>({ action: 'submit', fields, base, draft, reason })
      setPr(result.url)
    } catch (error) {
      setError(error instanceof Error ? error.message : '改定を申請できませんでした。')
    } finally { setBusy(false) }
  }
  return <section className="panel submission" aria-label="改定申請">
    {error && <p className="notice error" role="alert">{error}</p>}
    {pr ? <p className="submission-result" role="status"><Check size={17} />改定申請を作成しました。</p> : <>
      <label htmlFor="revision-reason">改定理由 <span className="quiet">任意</span>
        <textarea id="revision-reason" value={reason} disabled={busy} onChange={event => setReason(event.target.value)} rows={3} />
      </label>
      <p className="quiet">申請すると、GitHub に確認用の Pull Request が作成されます。</p>
    </>}
    <div className="action-bar">
      <a className="button" href={editHref}>編集に戻る</a>
      {pr ? <a className="button primary" href={pr} target="_blank" rel="noreferrer">GitHub で改定申請を開く<ExternalLink size={15} /></a> :
        <button className="button primary" onClick={() => void submit()} disabled={busy}>{busy ? '申請中…' : '改定を申請'}</button>}
    </div>
  </section>
}
