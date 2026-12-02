import { redirect } from 'next/navigation'
import Breadcrumbs from '@/components/breadcrumbs'
import { SavedDrafts } from '@/components/saved-drafts'
import { pageSession, withRegulations } from '@/lib/regulation-pages'

export default async function Drafts() {
  const [{ login }, list] = await Promise.all([pageSession(), withRegulations(store => store.list())])
  if (!list.canWrite) redirect('/')
  return <>
    <Breadcrumbs current="保存した改定案" />
    <div className="heading"><h1>保存した改定案</h1></div>
    <SavedDrafts login={login} titles={Object.fromEntries(list.documents.map(doc => [doc.id, doc.title]))} />
  </>
}
