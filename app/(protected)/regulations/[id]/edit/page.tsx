import { notFound, redirect } from 'next/navigation'
import RegulationEditor from '@/components/regulation-editor'
import { pageSession, withRegulations } from '@/lib/regulation-pages'
import { queryValue, regulationUrl, type SearchParams } from '@/lib/regulation-urls'

export default async function Edit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, search, { login }] = await Promise.all([params, searchParams, pageSession()])
  if (!/^REG-[0-9]{3,}$/.test(id)) notFound()
  const branch = queryValue(search, 'branch')
  const base = queryValue(search, 'base')
  const result = await withRegulations(async store => {
    if (!store.canWrite) redirect(regulationUrl(id))
    if (branch && base) {
      const resumed = await store.resume(id, branch, base)
      if (resumed.draft.before !== resumed.draft.markdown) {
        return { initial: resumed.fields, base, draft: resumed.draft, existing: resumed.draft.before !== null }
      }
    }
    const { document, sha } = await store.current(id)
    if (!document) notFound()
    return { initial: document, base: sha, existing: true }
  })
  return <RegulationEditor {...result} login={login} />
}
