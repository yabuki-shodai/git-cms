import { notFound, redirect } from 'next/navigation'
import RegulationChanges from '@/components/regulation-changes'
import { withRegulations } from '@/lib/regulation-pages'
import { queryValue, regulationUrl, type SearchParams } from '@/lib/regulation-urls'

export default async function Changes({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, search] = await Promise.all([params, searchParams])
  if (!/^REG-[0-9]{3,}$/.test(id)) notFound()
  const branch = queryValue(search, 'branch')
  const base = queryValue(search, 'base')
  const result = await withRegulations(async store => {
    if (!store.canWrite) redirect(regulationUrl(id))
    if (branch && base) return store.resume(id, branch, base)
    const { document } = await store.current(id)
    if (!document) notFound()
    return { fields: document }
  })
  return <RegulationChanges {...result} base={base} />
}
