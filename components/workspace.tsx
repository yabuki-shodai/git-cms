'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { diffLines } from 'diff'
import { ArrowLeft, BookOpen, ChevronRight, FileText, GitBranch, GitPullRequest, History, ListFilter, LogOut, Pencil, Plus, Printer, Search, X } from 'lucide-react'
import type { Draft, Fields, Regulation, Version } from '@/lib/model'

const Editor = dynamic(() => import('./editor'), { ssr: false, loading: () => <p className="panel">エディターを読み込み中…</p> })
type Catalog = { documents: Regulation[]; sha: string; nextId: string; canWrite: boolean; login: string }
type Saved = Draft & { before: string | null; markdown: string }
type Screen = 'list' | 'detail' | 'edit' | 'diff' | 'history'
type Resume = { base: string; branch: string }
const cacheKey = (login: string, id: string) => `regulations-draft:${login}:${id}`
const dateFormat = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'medium', timeZone: 'Asia/Tokyo' })
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ja')
class SessionExpired extends Error {}
async function api<T>(query = '', payload?: object): Promise<T> {
  const response = await fetch('/api/regulations' + query, payload ? {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
  } : { cache: 'no-store' })
  const data = await response.json()
  if (response.status === 401) throw new SessionExpired(data.error)
  if (!response.ok) throw new Error(data.error)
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
  const diff = useMemo(() => draft ? diffLines(draft.before ?? '', draft.markdown) : [], [draft])
  const addedLines = diff.reduce((sum, part) => part.added ? sum + (part.count ?? 0) : sum, 0)
  const removedLines = diff.reduce((sum, part) => part.removed ? sum + (part.count ?? 0) : sum, 0)
  const changed = addedLines > 0 || removedLines > 0
  function navigate(next: Screen) {
    setError('')
    setScreen(next)
    window.scrollTo(0, 0)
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
  function persist(openDiff: boolean) {
    if (!fields || !catalog) return
    void action(async () => {
      const saved = await api<Saved>('', { action: 'save', fields, base, draft: draft?.branch ? draft : undefined })
      setDraft(saved.before !== saved.markdown || openDiff || draft ? saved : undefined)
      if (saved.before !== saved.markdown) {
        localStorage.setItem(cacheKey(catalog.login, fields.id), JSON.stringify({ base, branch: saved.branch }))
        setDraftIds(ids => ids.includes(fields.id) ? ids : [...ids, fields.id])
      }
      if (openDiff) navigate('diff')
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
      <button className="brand" onClick={toList}><span className="brand-mark"><BookOpen size={20} /></span>規程管理</button>
      <div className="account">
        {catalog && <span className="environment"><GitBranch size={15} />{catalog.login}</span>}
        <form method="post" action="/api/auth/logout"><button type="submit"><LogOut size={16} />ログアウト</button></form>
      </div>
    </div></header>
    <div className="workspace-shell">
      <aside className="sidebar">
        <nav aria-label="規程管理">
          <button aria-current={section === 'documents' ? 'page' : undefined} onClick={toList}>
            <BookOpen size={18} /><span>規程一覧</span>{catalog && <small>{catalog.documents.length}</small>}
          </button>
          {catalog?.canWrite && <button aria-current={section === 'drafts' ? 'page' : undefined} onClick={() => {
            setSection('drafts')
            navigate('list')
          }}><GitBranch size={18} /><span>保存した改定案</span><small>{draftIds.length}</small></button>}
        </nav>
      </aside>
      <main className="container">
      {error && <div role="alert" className="notice error">{error} {screen === 'list' && <button className="link" onClick={load}>再読み込み</button>}</div>}
      {screen === 'list' && section === 'documents' && <>
        <div className="heading"><div><h1>規程一覧</h1><p>規程名・本文から探す</p></div>
          {catalog?.canWrite && <button className="primary" disabled={busy} onClick={() => edit()}><Plus size={18} />規程を作成</button>}
        </div>
        <section className="catalog-panel" aria-label="規程の検索結果">
          <div className="filters">
            <div className="search"><Search size={19} /><input type="search" aria-label="規程を検索" placeholder="規程名、本文、規程 ID" value={query} onChange={e => setQuery(e.target.value)} />
              {query && <button className="icon-button" aria-label="検索をクリア" onClick={() => setQuery('')}><X size={17} /></button>}
            </div>
            <div className="category-filter"><ListFilter size={17} /><select aria-label="カテゴリ" value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">すべてのカテゴリ</option>{categories.map(item => <option key={item}>{item}</option>)}
            </select></div>
          </div>
          <p className="count" role="status">{catalog ? `${visible?.length} 件${visible?.length !== catalog.documents.length ? ` / 全 ${catalog.documents.length} 件` : ''}` : error ? '' : '読み込み中…'}</p>
          {catalog && <div className="table">
            <div className="table-head" aria-hidden="true"><span>規程名</span><span>主管部門</span><span>カテゴリ</span><span /></div>
            {visible?.map(doc => <button className="row" key={doc.id} onClick={() => { setActive(doc); setPast(''); navigate('detail') }}>
              <span className="row-title"><span className="file-icon"><FileText size={19} /></span><span><small>{doc.id}</small><strong>{doc.title}</strong></span></span>
              <span className="department">{doc.department || '未設定'}</span><span className="row-category">{doc.category && <span className="tag">{doc.category}</span>}</span>
              <ChevronRight className="row-chevron" size={17} aria-hidden="true" />
            </button>)}
            {!visible?.length && <div className="empty">
              <p>{query || category ? '条件に一致する規程がありません。' : '規程がありません。'}</p>
              {(query || category) && <button className="link" onClick={() => { setQuery(''); setCategory('') }}>絞り込みを解除</button>}
            </div>}
          </div>}
        </section>
      </>}
      {screen === 'list' && section === 'drafts' && <>
        <div className="heading"><div><h1>保存した改定案</h1><p>このブラウザで保存した改定案を再開できます。</p></div></div>
        <section className="panel draft-list">
          {draftIds.map(id => <div key={id} className="draft-row">
            <button className="draft-link" disabled={busy} onClick={() => edit(catalog?.documents.find(doc => doc.id === id), id)}>
              <span className="file-icon"><GitBranch size={18} /></span><span><small>{id}</small><strong>{catalog?.documents.find(doc => doc.id === id)?.title || '新規規程'}</strong></span>
            </button>
            <button className="link subtle" aria-label={`${id} を一覧から外す`} onClick={() => {
              if (!catalog) return
              localStorage.removeItem(cacheKey(catalog.login, id)); setDraftIds(ids => ids.filter(item => item !== id))
            }}>一覧から外す</button>
          </div>)}
          {!draftIds.length && <p className="empty">保存した改定案はありません。</p>}
        </section>
      </>}
      {screen !== 'list' && <button className="back" onClick={() => {
        if (screen === 'diff') navigate('edit')
        else if (screen === 'detail' && past) navigate('history')
        else if (section === 'drafts') { navigate('list'); load() }
        else toList()
      }}><ArrowLeft size={16} />{screen === 'diff' ? '編集に戻る' : screen === 'detail' && past ? '変更履歴に戻る' : section === 'drafts' ? '保存した改定案' : '規程一覧'}</button>}
      {screen === 'detail' && active && <>
        <div className="heading"><div><div className="kicker">{active.id}{past && ` · 過去版 ${past.slice(0, 7)}`}</div><h1>{active.title}</h1>{(active.department || active.category) && <p className="document-meta">{active.department}{active.category && <span className="tag">{active.category}</span>}</p>}</div>
          <div className="actions"><button onClick={() => window.print()}><Printer size={17} />PDF 出力</button>
            {!past && <><button onClick={showHistory} disabled={busy}><History size={17} />変更履歴</button>{catalog?.canWrite && <button className="primary" disabled={busy} onClick={() => edit(active)}><Pencil size={16} />改定案を作成</button>}</>}
          </div></div>
        <article className="document panel"><Markdown remarkPlugins={[remarkGfm]}>{active.body}</Markdown></article>
      </>}
      {screen === 'edit' && fields && <>
        <div className="heading"><div><div className="kicker">{fields.id}</div><h1>規程の編集</h1></div></div>
        <div className="panel form"><label>規程名<input value={fields.title} onChange={e => setFields({ ...fields, title: e.target.value })} /></label>
          <label>主管部門<input value={fields.department} onChange={e => setFields({ ...fields, department: e.target.value })} /></label>
          <label>カテゴリ<input value={fields.category} onChange={e => setFields({ ...fields, category: e.target.value })} /></label></div>
        <h2 className="section-title">規程本文</h2>
        <Editor value={fields.body} onChange={body => setFields(current => current && { ...current, body })} />
        <div className="action-bar"><span role="status">{busy ? '保存中…' : draft ? `下書き保存済み · ${draft.sha.slice(0, 7)}` : ''}</span>
          <div className="actions"><button disabled={busy} onClick={() => persist(false)}>一時保存</button>
            <button className="primary" disabled={busy} onClick={() => persist(true)}>差分を確認</button></div></div>
      </>}
      {screen === 'diff' && fields && draft && <>
        <div className="heading"><div><div className="kicker">{fields.id}</div><h1>改定差分</h1><p>{fields.title}</p></div></div>
        {changed && <div className="diff-summary" aria-label="変更行数"><span className="addition">+{addedLines} 行追加</span><span className="deletion">−{removedLines} 行削除</span></div>}
        <div className="diff panel">{changed ? diff.flatMap((part, index) => part.value.replace(/\n$/, '').split('\n').map((line, row) =>
          <div key={`${index}-${row}`} className={part.added ? 'addition' : part.removed ? 'deletion' : ''}>
            <span>{part.added ? '+' : part.removed ? '−' : '\u00a0'}</span>{line || '\u00a0'}
          </div>)) : <p className="empty">変更はありません。</p>}</div>
        {changed && <div className="panel submission">
          {catalog?.canWrite && <>
            <label>改定理由<textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} /></label>
            <div className="action-bar"><span role="status">{pr && <a href={pr} target="_blank" rel="noreferrer">GitHub で Pull Request を開く</a>}</span>
              <button className="primary" onClick={submit} disabled={busy || !!pr}><GitPullRequest size={17} />改定申請</button></div>
          </>}
        </div>}
      </>}
      {screen === 'history' && active && <>
        <div className="heading"><div><div className="kicker">{active.id}</div><h1>変更履歴</h1><p>{active.title}</p></div></div>
        <div className="panel history">{versions.map(version => <button key={version.sha} disabled={busy} onClick={() => openVersion(version)}>
          <History size={18} /><span><strong>{version.message.split('\n')[0]}</strong><small>{version.author}　{version.sha.slice(0, 7)}</small></span>
          <time dateTime={version.date}>{version.date && dateFormat.format(new Date(version.date))}</time></button>)}
          {!versions.length && <p className="empty">変更履歴はありません。</p>}</div>
      </>}
      </main>
    </div>
  </>
}
