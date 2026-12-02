'use client'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Check } from 'lucide-react'
import Breadcrumbs from './breadcrumbs'
import { mutate, RequestFailed, type SavedDraft } from './regulation-mutations'
import { draftKey, draftUrl, regulationUrl } from '@/lib/regulation-urls'
import type { Fields } from '@/lib/model'

const Editor = dynamic(() => import('./editor'), { ssr: false, loading: () => <p className="panel editor-notice">エディターを読み込み中…</p> })
const fieldLabels = { title: '規程名', department: '主管部門', category: 'カテゴリ', body: '規程本文' } as const
type EditableField = keyof typeof fieldLabels
const keys = Object.keys(fieldLabels) as EditableField[]
const snapshot = (fields: Fields) => JSON.stringify(keys.map(key => fields[key].trim()))

export default function RegulationEditor({ initial, base, login, draft, existing = false }: {
  initial: Fields; base: string; login: string; draft?: SavedDraft; existing?: boolean
}) {
  const [fields, setFields] = useState<Fields>(() => ({
    id: initial.id, title: initial.title, department: initial.department, category: initial.category, body: initial.body,
  }))
  const [savedSnapshot, setSavedSnapshot] = useState(() => snapshot(initial))
  const [savedDraft, setSavedDraft] = useState(draft)
  const [status, setStatus] = useState<'initial' | 'saving' | 'saved' | 'failed'>(draft ? 'saved' : 'initial')
  const [invalid, setInvalid] = useState<EditableField[]>([])
  const [error, setError] = useState('')
  const confirm = useRef<HTMLDialogElement>(null)
  const leaving = useRef(false)
  const dirty = snapshot(fields) !== savedSnapshot
  const busy = status === 'saving'
  const title = existing ? '規程を編集' : '規程を作成'
  const returnTo = existing ? regulationUrl(fields.id) : draft ? '/drafts' : '/'

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      if (leaving.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function update(key: EditableField, value: string) {
    setFields(current => ({ ...current, [key]: value }))
    setInvalid(current => value.trim() && current.includes(key) ? current.filter(field => field !== key) : current)
    if (status === 'failed') setStatus('initial')
  }

  function leave(url: string) {
    leaving.current = true
    window.location.href = url
  }

  async function save(compare: boolean) {
    if (busy) return
    const missing = keys.filter(key => !fields[key].trim())
    setInvalid(missing)
    setError('')
    if (missing.length) {
      setStatus('failed')
      requestAnimationFrame(() => document.getElementById(`regulation-${missing[0]}`)?.focus())
      return
    }
    setStatus('saving')
    try {
      const saved = await mutate<SavedDraft>({ action: 'save', fields, base, draft: savedDraft?.branch ? savedDraft : undefined })
      if (saved.branch) {
        try {
          localStorage.setItem(draftKey(login, fields.id), JSON.stringify({ base, branch: saved.branch }))
        } catch { /* The saved draft remains accessible from its page URL. */ }
      }
      setSavedDraft(saved)
      setSavedSnapshot(snapshot(fields))
      setStatus('saved')
      if (compare) leave(draftUrl(fields.id, 'changes', base, saved.branch))
      else if (saved.branch && !draft?.branch) leave(draftUrl(fields.id, 'edit', base, saved.branch))
    } catch (error) {
      setStatus('failed')
      const message = error instanceof Error ? error.message : '保存できませんでした。'
      setError(error instanceof RequestFailed && error.status === 409 ? `${message} 入力内容はこの画面に残っています。` : message)
    }
  }

  return <>
    <Breadcrumbs current={title} parent={existing ? { label: fields.id, href: regulationUrl(fields.id) } : undefined} />
    <div className="heading"><h1>{title}</h1></div>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section aria-labelledby="metadata-label" className="panel edit-metadata">
      <h2 id="metadata-label">基本情報</h2>
      <div className="form">
        <label htmlFor="regulation-id">規程ID<input id="regulation-id" value={fields.id} readOnly /></label>
        {(['title', 'department', 'category'] as const).map(key => <label key={key} htmlFor={`regulation-${key}`}>
          {fieldLabels[key]}
          <input id={`regulation-${key}`} value={fields[key]} disabled={busy} required
            aria-invalid={invalid.includes(key) || undefined}
            aria-describedby={invalid.includes(key) ? `${key}-error` : undefined}
            onChange={event => update(key, event.target.value)} />
          {invalid.includes(key) && <span className="field-error" id={`${key}-error`}>{fieldLabels[key]}を入力してください。</span>}
        </label>)}
      </div>
    </section>
    <h2 className="section-title" id="body-label">規程本文</h2>
    {invalid.includes('body') && <p className="field-error" id="body-error">規程本文を入力してください。</p>}
    <Editor value={fields.body} disabled={busy} onChange={body => update('body', body)} invalid={invalid.includes('body')} />
    <div className="action-bar edit-actions">
      <span className={status === 'failed' ? 'field-error' : undefined} role="status">
        {busy ? '保存中…' : status === 'failed' ? '保存できませんでした' : dirty ? '未保存の変更があります' : status === 'saved' ? <><Check size={16} />一時保存しました</> : '未保存'}
      </span>
      <div className="actions">
        <a className="button" href={returnTo} onClick={event => {
          if (busy || dirty) {
            event.preventDefault()
            if (!busy) confirm.current?.showModal()
          }
        }}>キャンセル</a>
        <button className="button" disabled={busy} onClick={() => void save(false)}>一時保存</button>
        <button className="button primary" disabled={busy} onClick={() => void save(true)}>差分を確認</button>
      </div>
    </div>
    <dialog ref={confirm} className="confirm-dialog" aria-labelledby="discard-title">
      <h2 id="discard-title">未保存の変更を破棄しますか？</h2>
      <p>一時保存していない入力内容が失われます。</p>
      <div className="actions">
        <button className="button" onClick={() => confirm.current?.close()}>編集を続ける</button>
        <button className="button danger" onClick={() => leave(returnTo)}>変更を破棄して離れる</button>
      </div>
    </dialog>
  </>
}
