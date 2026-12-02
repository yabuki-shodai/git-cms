'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import DocumentReader from './document-reader'
import { Comparison } from './regulation-comparison'
import { BookOpen, Check, ChevronRight, ExternalLink, History, LogOut, Pencil, Plus, Printer, Search, X } from 'lucide-react'
import type { Draft, Fields, Regulation, Version } from '@/lib/model'

const Editor = dynamic(() => import('./editor'), { ssr: false, loading: () => <p className="panel">エディターを読み込み中…</p> })
type Catalog = { documents: Regulation[]; sha: string; nextId: string; canWrite: boolean; login: string }
type Saved = Draft & { before: string | null; markdown: string }
type Screen = 'list' | 'detail' | 'edit' | 'diff' | 'history'
type Resume = { base: string; branch: string }
const cacheKey = (login: string, id: string) => `regulations-draft:${login}:${id}`
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' })
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ja')
class SessionExpired extends Error {}
class RequestFailed extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
const fieldLabels = { title: '規程名', department: '主管部門', category: 'カテゴリ', body: '規程本文' } as const
type EditableField = keyof typeof fieldLabels
const snapshot = (fields: Fields) => JSON.stringify([fields.title.trim(), fields.department.trim(), fields.category.trim(), fields.body.trim()])
const display = (value: string) => value.trim() || '未設定'
function versionSummary(message: string) {
  const summary = message.split('\n')[0].replace(/^REG-[0-9]+\s+/, '').trim()
  if (/^Create REG-[0-9]+\.md$/i.test(summary)) return '規程を作成'
  if (/^Update REG-[0-9]+\.md$/i.test(summary)) return '規程を更新'
  return summary || '規程を更新'
}
function versionDate(date: string) {
  return date && Number.isFinite(Date.parse(date)) ? dateFormat.format(new Date(date)) : '日時不明'
}
async function api<T>(query = '', payload?: object): Promise<T> {
  const response = await fetch('/api/regulations' + query, payload ? {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
  } : { cache: 'no-store' })
  const data = await response.json()
  if (response.status === 401) throw new SessionExpired(data.error)
  if (!response.ok) throw new RequestFailed(data.error, response.status)
  return data
}

export default function Workspace() {
  const router = useRouter()
  const [catalog, setCatalog] = useState<Catalog>()
  const [screen, setScreen] = useState<Screen>('list')
  const [active, setActive] = useState<Regulation>()
  const [past, setPast] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [section, setSection] = useState<'documents' | 'drafts'>('documents')
  const [fields, setFields] = useState<Fields>()
  const [base, setBase] = useState('')
  const [draft, setDraft] = useState<Saved>()
  const [versions, setVersions] = useState<Version[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [pr, setPr] = useState('')
  const [draftIds, setDraftIds] = useState<string[]>([])
  const [savedSnapshot, setSavedSnapshot] = useState('')
  const [saveState, setSaveState] = useState<'initial' | 'saving' | 'saved' | 'failed'>('initial')
  const [invalidFields, setInvalidFields] = useState<EditableField[]>([])
  const [pastDate, setPastDate] = useState('')
  const [editFromDetail, setEditFromDetail] = useState(false)
  const confirm = useRef<HTMLDialogElement>(null)
  const afterConfirm = useRef<(() => void) | null>(null)
  const logoutConfirmed = useRef(false)
  const dirty = screen === 'edit' && Boolean(fields && snapshot(fields) !== savedSnapshot)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      if (logoutConfirmed.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function confirmLeave(leave: () => void) {
    if (busy) return
    if (!dirty) { leave(); return }
    afterConfirm.current = leave
    confirm.current?.showModal()
  }


  const reportError = useCallback((error: unknown) => {
    if (error instanceof SessionExpired) router.replace('/login?error=expired')
    setError(error instanceof Error ? error.message : '処理に失敗しました。')
  }, [router])
  async function action(work: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await work() }
    catch (error) { reportError(error) }
    finally { setBusy(false) }
  }
  const updateCatalog = useCallback((data: Catalog) => {
    setCatalog(data)
    const prefix = cacheKey(data.login, '')
    setDraftIds(data.canWrite ? Object.keys(localStorage)
      .filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)) : [])
  }, [])
  function load() {
    void action(async () => updateCatalog(await api<Catalog>()))
  }
  useEffect(() => {
    let active = true
    void api<Catalog>().then(
      data => { if (active) updateCatalog(data) },
      error => { if (active) reportError(error) },
    )
    return () => { active = false }
  }, [updateCatalog, reportError])
  const categories = [...new Set(catalog?.documents.map(doc => doc.category).filter(Boolean) ?? [])]
  const visible = catalog?.documents.filter(doc => {
    const haystack = normalize([doc.id, doc.title, doc.body, doc.department, doc.category].join(' '))
    return (!category || category === doc.category) && normalize(query).trim().split(/\s+/).every(term => haystack.includes(term))
  })
  const changed = Boolean(draft && draft.before !== draft.markdown)
  const filtersApplied = Boolean(query || category)
  const documentTitle = screen === 'history' ? '変更履歴' : screen === 'diff' ? '新旧差分' : screen === 'edit'
    ? catalog?.documents.some(doc => doc.id === fields?.id) ? '規程を編集' : '規程を作成'
    : screen === 'detail' ? active?.title : section === 'drafts' ? '保存した改定案' : '規程一覧'

  function navigate(next: Screen) {
    setError('')
    setScreen(next)
    window.scrollTo(0, 0)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true }))
  }
  function toList() {
    navigate('list')
    setSection('documents')
    load()
  }
  function edit(doc?: Regulation, resumeId?: string) {
    if (!catalog?.canWrite) return
    const id = resumeId ?? doc?.id ?? catalog.nextId
    const key = cacheKey(catalog.login, id)
    const record = (doc || resumeId) ? localStorage.getItem(key) : null
    const openEditor = (fields: Fields, base: string, draft?: Saved) => {
      setFields(fields)
      setSavedSnapshot(snapshot(fields))
      setSaveState(draft ? 'saved' : 'initial')
      setInvalidFields([])
      setEditFromDetail(screen === 'detail')
      setBase(base)
      setDraft(draft)
      setPr('')
      setReason('')
      navigate('edit')
    }
    const initial: Fields = doc
      ? { id, title: doc.title, department: doc.department, category: doc.category, body: doc.body }
      : { id, title: '', department: '', category: '', body: '## 第1章 総則\n\n### 第1条（目的）\n\n' }
    if (!record) {
      openEditor(initial, catalog.sha)
      return
    }
    void action(async () => {
      const { base, branch } = JSON.parse(record) as Resume
      const params = new URLSearchParams({ id, base, branch })
      const saved = await api<{ fields: Fields; draft: Saved }>('?' + params)
      if (saved.draft.before === saved.draft.markdown) {
        localStorage.removeItem(key)
        setDraftIds(ids => ids.filter(item => item !== id))
        openEditor(initial, catalog.sha)
      } else {
        openEditor(saved.fields, base, saved.draft)
      }
    })
  }
  function updateField(key: EditableField, value: string) {
    setFields(current => current && { ...current, [key]: value })
    setInvalidFields(current => value.trim() && current.includes(key) ? current.filter(field => field !== key) : current)
  }
  function leaveEditor() {
    confirmLeave(() => {
      if (editFromDetail && active) navigate('detail')
      else { navigate('list'); load() }
    })
  }
  function persist(openDiff: boolean) {
    if (!fields || !catalog || busy) return
    const invalid = (Object.keys(fieldLabels) as EditableField[]).filter(key => !fields[key].trim())
    setInvalidFields(invalid)
    if (invalid.length) {
      setSaveState('failed')
      requestAnimationFrame(() => document.getElementById(`regulation-${invalid[0]}`)?.focus())
      return
    }
    setSaveState('saving')
    void action(async () => {
      try {
        const saved = await api<Saved>('', { action: 'save', fields, base, draft: draft?.branch ? draft : undefined })
        setDraft(saved.before !== saved.markdown || openDiff || draft ? saved : undefined)
        if (saved.before !== saved.markdown) {
          localStorage.setItem(cacheKey(catalog.login, fields.id), JSON.stringify({ base, branch: saved.branch }))
          setDraftIds(ids => ids.includes(fields.id) ? ids : [...ids, fields.id])
        }
        setSavedSnapshot(snapshot(fields))
        setSaveState('saved')
        if (openDiff) navigate('diff')
      } catch (error) {
        setSaveState('failed')
        if (error instanceof RequestFailed && error.status === 409) {
          throw new Error(`${error.message} 入力内容はこの画面に残っています。`)
        }
        throw error
      }
    })
  }
  function showHistory() {
    if (!active) return
    void action(async () => {
      setVersions(await api<Version[]>(`?id=${active.id}`))
      navigate('history')
    })
  }
  function openVersion(version: Version) {
    if (!active) return
    void action(async () => {
      setActive(await api<Regulation>(`?id=${active.id}&sha=${version.sha}`))
      setPast(version.sha)
      setPastDate(version.date)
      navigate('detail')
    })
  }
  function submit() {
    if (!catalog || !fields || !draft) return
    void action(async () => {
      const result = await api<{url: string}>('', { action: 'submit', fields, base, draft, reason })
      setPr(result.url)
    })
  }
  return <>
    <header className="masthead"><div className="masthead-inner">
      <button className="brand" onClick={() => confirmLeave(toList)}><BookOpen size={21} />規程管理</button>
      <div className="account">
        {catalog && <span className="account-name" title={catalog.login}>{catalog.login}</span>}
        <form method="post" action="/api/auth/logout" onSubmit={event => {
          if (dirty || busy) {
            event.preventDefault()
            const form = event.currentTarget
            confirmLeave(() => {
              logoutConfirmed.current = true
              form.submit()
            })
          }
        }}><button type="submit" className="text-button"><LogOut size={16} />ログアウト</button></form>
      </div>
    </div></header>
    <main className={`container screen-${screen}`}>
      {screen !== 'list' && <nav className="breadcrumbs" aria-label="パンくずリスト">
        <button className="text-button" onClick={() => confirmLeave(toList)}>規程一覧</button>
        <ChevronRight size={14} aria-hidden="true" />
        {screen === 'detail' && past ? <><button className="text-button" onClick={() => navigate('history')}>変更履歴</button><ChevronRight size={14} aria-hidden="true" /></> : null}
        <span aria-current="page">{screen === 'detail' ? past ? '過去版' : active?.id : documentTitle}</span>
      </nav>}
      {error && <div role="alert" className="notice error">{error}{screen === 'list' && <button className="text-button" onClick={load}>再読み込み</button>}</div>}

      {screen === 'list' && section === 'documents' && <>
        <div className="heading">
          <h1 tabIndex={-1}>規程一覧</h1>
          {catalog?.canWrite && <button className="button primary" disabled={busy} onClick={() => edit()}><Plus size={18} />規程を作成</button>}
        </div>
        <div className="filters">
          <div className="search">
            <Search size={18} aria-hidden="true" />
            <input type="search" aria-label="規程を検索" placeholder="規程名・本文・規程 ID で検索" value={query} onChange={event => setQuery(event.target.value)} />
            {query && <button className="icon-button" aria-label="検索欄をクリア" onClick={() => setQuery('')}><X size={17} /></button>}
          </div>
          <select aria-label="カテゴリ" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">すべてのカテゴリ</option>{categories.map(item => <option key={item}>{item}</option>)}
          </select>
        </div>
        <div className="list-toolbar">
          <div className="results">
            <span role="status">{catalog ? `${visible?.length ?? 0} 件${filtersApplied ? ` / 全 ${catalog.documents.length} 件` : ''}` : error ? '' : '読み込み中…'}</span>
            {filtersApplied && <button className="text-button" onClick={() => { setQuery(''); setCategory('') }}>条件をクリア</button>}
          </div>
          {catalog?.canWrite && <button className="text-button" onClick={() => { setSection('drafts'); navigate('list') }}>保存した改定案（{draftIds.length}）</button>}
        </div>
        <div className="panel catalog-panel" aria-busy={!catalog && !error}>
          {catalog && visible?.length ? <table className="catalog-table" aria-label="規程一覧">
            <colgroup><col className="name-column" /><col /><col /><col className="open-column" /></colgroup>
            <thead><tr><th scope="col">規程名</th><th scope="col">主管部門</th><th scope="col">カテゴリ</th><th scope="col"><span className="sr-only">詳細</span></th></tr></thead>
            <tbody>{visible.map(doc => <tr key={doc.id}>
              <td>
                <button className="row-open" onClick={() => { setActive(doc); setPast(''); navigate('detail') }}>
                  <strong>{doc.title}</strong>{doc.title.trim() !== doc.id && <small>{doc.id}</small>}
                </button>
              </td>
              <td>{display(doc.department)}</td>
              <td><span className="category-value">{display(doc.category)}</span></td>
              <td><ChevronRight size={17} aria-hidden="true" /></td>
            </tr>)}</tbody>
          </table> : catalog ? <div className="empty">
            <p>{filtersApplied ? '条件に一致する規程がありません。' : '規程がありません。'}</p>
          </div> : !error && <div className="skeleton" aria-hidden="true">{[0, 1, 2, 3].map(row => <div key={row}><span /><span /><span /></div>)}</div>}
        </div>
      </>}

      {screen === 'list' && section === 'drafts' && <>
        <nav className="breadcrumbs" aria-label="パンくずリスト"><button className="text-button" onClick={toList}>規程一覧</button><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">保存した改定案</span></nav>
        <div className="heading"><h1 tabIndex={-1}>保存した改定案</h1></div>
        <section className="panel">
          {draftIds.map(id => <div key={id} className="draft-row">
            <div><strong>{catalog?.documents.find(doc => doc.id === id)?.title || '新規規程'}</strong><small>{id}</small></div>
            <div className="actions">
              <button className="text-button" aria-label={`${id} を一覧から外す`} onClick={() => {
                if (!catalog) return
                localStorage.removeItem(cacheKey(catalog.login, id))
                setDraftIds(ids => ids.filter(item => item !== id))
              }}>一覧から外す</button>
              <button className="button" disabled={busy} onClick={() => edit(catalog?.documents.find(doc => doc.id === id), id)}>編集を再開</button>
            </div>
          </div>)}
          {!draftIds.length && <p className="empty">保存した改定案はありません。</p>}
        </section>
      </>}

      {screen === 'detail' && active && <>
        {past && <div className="notice past-notice" role="status">
          <div><strong>過去版を表示しています</strong><span>{versionDate(pastDate)}</span></div>
          <button className="button" onClick={() => {
            const current = catalog?.documents.find(doc => doc.id === active.id)
            if (current) { setActive(current); setPast(''); navigate('detail') }
            else toList()
          }}>現行版を表示</button>
        </div>}
        <div className="heading document-heading">
          <h1 tabIndex={-1}>{active.title}</h1>
          <div className="actions">
            {!past && <button className="button" onClick={showHistory} disabled={busy}><History size={16} />変更履歴</button>}
            <button className="button" onClick={() => window.print()}><Printer size={16} />PDF 出力</button>
            {!past && catalog?.canWrite && <button className="button primary" disabled={busy} onClick={() => edit(active)}><Pencil size={16} />改定案を作成</button>}
          </div>
        </div>
        <dl className="document-meta">
          <div><dt>規程ID</dt><dd>{active.id}</dd></div>
          <div><dt>主管部門</dt><dd>{display(active.department)}</dd></div>
          <div><dt>カテゴリ</dt><dd>{display(active.category)}</dd></div>
          {past && <div><dt>版</dt><dd>過去版（{versionDate(pastDate)}）</dd></div>}
        </dl>
        <DocumentReader key={`${active.id}:${past}`} body={active.body} title={active.title} />
      </>}

      {screen === 'edit' && fields && <>
        <div className="heading"><h1 tabIndex={-1}>{documentTitle}</h1></div>
        <section aria-labelledby="metadata-label" className="panel edit-metadata">
          <h2 id="metadata-label">基本情報</h2>
          <div className="form">
            <label htmlFor="regulation-id">規程ID<input id="regulation-id" value={fields.id} readOnly /></label>
            {(['title', 'department', 'category'] as const).map(key => <label key={key} htmlFor={`regulation-${key}`}>
              {fieldLabels[key]}
              <input id={`regulation-${key}`} value={fields[key]} disabled={busy} required
                aria-invalid={invalidFields.includes(key) || undefined}
                aria-describedby={invalidFields.includes(key) ? `${key}-error` : undefined}
                onChange={event => updateField(key, event.target.value)} />
              {invalidFields.includes(key) && <span className="field-error" id={`${key}-error`}>{fieldLabels[key]}を入力してください。</span>}
            </label>)}
          </div>
        </section>
        <h2 className="section-title" id="body-label">規程本文</h2>
        {invalidFields.includes('body') && <p className="field-error" id="body-error">規程本文を入力してください。</p>}
        <Editor key={fields.id} value={fields.body} disabled={busy} onChange={body => updateField('body', body)} invalid={invalidFields.includes('body')} />
        <div className="action-bar edit-actions">
          <span className={saveState === 'failed' ? 'field-error' : undefined} role="status">
            {saveState === 'saving' ? '保存中…' : saveState === 'failed' ? '保存できませんでした' : dirty ? '未保存の変更があります' : saveState === 'saved' ? <><Check size={16} />一時保存しました</> : '未保存'}
          </span>
          <div className="actions">
            <button className="button" disabled={busy} onClick={leaveEditor}>キャンセル</button>
            <button className="button" disabled={busy} onClick={() => persist(false)}>一時保存</button>
            <button className="button primary" disabled={busy} onClick={() => persist(true)}>差分を確認</button>
          </div>
        </div>
      </>}

      {screen === 'diff' && fields && draft && <>
        <div className="heading"><div><h1 tabIndex={-1}>新旧差分</h1><p>{fields.title} <span className="quiet">{fields.id}</span></p></div></div>
        {changed ? <Comparison id={fields.id} before={draft.before} after={draft.markdown} /> : <p className="panel empty">変更はありません。</p>}
        <section className="panel submission" aria-label="改定申請">
          {changed && !pr && <label htmlFor="revision-reason">改定理由 <span className="quiet">任意</span>
            <textarea id="revision-reason" value={reason} disabled={busy} onChange={event => setReason(event.target.value)} rows={3} />
          </label>}
          {pr ? <p className="submission-result" role="status"><Check size={17} />改定申請を作成しました。</p> :
            changed && <p className="quiet">申請すると、GitHub に確認用の Pull Request が作成されます。</p>}
          <div className="action-bar">
            <button className="button" disabled={busy} onClick={() => navigate('edit')}>編集に戻る</button>
            {pr ? <a className="button primary" href={pr} target="_blank" rel="noreferrer">GitHub で改定申請を開く<ExternalLink size={15} /></a> :
              <button className="button primary" onClick={submit} disabled={busy || !changed || !catalog?.canWrite}>{busy ? '申請中…' : '改定を申請'}</button>}
          </div>
        </section>
      </>}

      {screen === 'history' && active && <>
        <div className="heading"><div><h1 tabIndex={-1}>変更履歴</h1><p>{active.title} <span className="quiet">{active.id}</span></p></div></div>
        <div className="panel history-panel">
          {versions.length ? <table className="history-table" aria-label="変更履歴">
            <thead><tr><th scope="col">変更概要</th><th scope="col">変更者</th><th scope="col">変更日時（日本時間）</th><th scope="col"><span className="sr-only">操作</span></th></tr></thead>
            <tbody>{[...versions].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).map(version => <tr key={version.sha}>
              <td><strong>{versionSummary(version.message)}</strong></td>
              <td>{display(version.author)}</td>
              <td><time dateTime={version.date || undefined}>{versionDate(version.date)}</time></td>
              <td><button className="button" disabled={busy} onClick={() => openVersion(version)} aria-label={`${versionDate(version.date)} の版を閲覧`}>過去版を閲覧</button></td>
            </tr>)}</tbody>
          </table> : <p className="empty">変更履歴はありません。</p>}
        </div>
      </>}
    </main>
    <dialog ref={confirm} className="confirm-dialog" aria-labelledby="discard-title" onClose={() => { afterConfirm.current = null }}>
      <h2 id="discard-title">未保存の変更を破棄しますか？</h2>
      <p>一時保存していない入力内容が失われます。</p>
      <div className="actions">
        <button className="button" onClick={() => confirm.current?.close()}>編集を続ける</button>
        <button className="button danger" onClick={() => {
          const leave = afterConfirm.current
          confirm.current?.close()
          leave?.()
        }}>変更を破棄して離れる</button>
      </div>
    </dialog>
  </>
}
