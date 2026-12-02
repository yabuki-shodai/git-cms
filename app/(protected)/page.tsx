import { ChevronRight, Plus, Search } from 'lucide-react'
import { withRegulations } from '@/lib/regulation-pages'
import { queryValue, regulationUrl, type SearchParams } from '@/lib/regulation-urls'

const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('ja')

export default async function Home({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams
  const query = queryValue(params, 'q')
  const category = queryValue(params, 'category')
  const { documents, canWrite } = await withRegulations(store => store.list())
  const categories = [...new Set(documents.map(doc => doc.category).filter(Boolean))]
  const visible = documents.filter(doc => {
    const text = normalize([doc.id, doc.title, doc.body, doc.department, doc.category].join(' '))
    return (!category || category === doc.category) && normalize(query).trim().split(/\s+/).every(word => text.includes(word))
  })
  const filtered = Boolean(query || category)
  return <>
    <div className="heading"><h1>規程一覧</h1>{canWrite && <a className="button primary" href="/regulations/new"><Plus size={18} />規程を作成</a>}</div>
    <form className="filters" method="get" action="/">
      <div className="search"><Search size={18} aria-hidden="true" />
        <input type="search" name="q" aria-label="規程を検索" placeholder="規程名・本文・規程 ID で検索" defaultValue={query} />
      </div>
      <select name="category" aria-label="カテゴリ" defaultValue={category}>
        <option value="">すべてのカテゴリ</option>{categories.map(item => <option key={item}>{item}</option>)}
      </select>
      <button className="button" type="submit">検索</button>
    </form>
    <div className="list-toolbar"><div className="results">
      <span>{visible.length} 件{filtered && ` / 全 ${documents.length} 件`}</span>
      {filtered && <a className="text-button" href="/">条件をクリア</a>}
    </div>{canWrite && <a className="text-button" href="/drafts">保存した改定案</a>}</div>
    <div className="panel catalog-panel">
      {visible.length ? <table className="catalog-table" aria-label="規程一覧">
        <colgroup><col className="name-column" /><col /><col /><col className="open-column" /></colgroup>
        <thead><tr><th scope="col">規程名</th><th scope="col">主管部門</th><th scope="col">カテゴリ</th><th scope="col"><span className="sr-only">詳細</span></th></tr></thead>
        <tbody>{visible.map(doc => <tr key={doc.id}>
          <td><a href={regulationUrl(doc.id)} className="row-open"><strong>{doc.title}</strong>{doc.title.trim() !== doc.id && <small>{doc.id}</small>}</a></td>
          <td className={doc.department.trim() ? undefined : "quiet"}>{doc.department.trim() || '未設定'}</td>
          <td><span className={doc.category.trim() ? "category-value" : "quiet"}>{doc.category.trim() || '未設定'}</span></td>
          <td><ChevronRight size={17} aria-hidden="true" /></td>
        </tr>)}</tbody>
      </table> : <p className="empty">{filtered ? '条件に一致する規程がありません。' : '規程がありません。'}</p>}
    </div>
  </>
}
