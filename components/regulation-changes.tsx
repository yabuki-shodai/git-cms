import Breadcrumbs from './breadcrumbs'
import { Comparison } from './regulation-comparison'
import { RevisionSubmission } from './revision-submission'
import type { Fields } from '@/lib/model'
import type { SavedDraft } from './regulation-mutations'
import { draftUrl, regulationUrl } from '@/lib/regulation-urls'

export default function RegulationChanges({ fields, draft, base }: { fields: Fields; draft?: SavedDraft; base: string }) {
  const edited = Boolean(draft && draft.before !== draft.markdown)
  const href = regulationUrl(fields.id)
  const editHref = draft?.branch ? draftUrl(fields.id, 'edit', base, draft.branch) : `${href}/edit`
  return <>
    <Breadcrumbs current="新旧差分" parent={draft?.before === null ? undefined : { label: fields.id, href }} />
    <div className="heading"><div><h1>新旧差分</h1><p>{fields.title} <span className="quiet">{fields.id}</span></p></div></div>
    {draft && edited ? <Comparison id={fields.id} before={draft.before} after={draft.markdown} /> : <p className="panel empty">変更はありません。</p>}
    {draft && edited ? <RevisionSubmission fields={fields} draft={draft} base={base} editHref={editHref} /> :
      <div className="submission"><a className="button" href={editHref}>編集に戻る</a></div>}
  </>
}
