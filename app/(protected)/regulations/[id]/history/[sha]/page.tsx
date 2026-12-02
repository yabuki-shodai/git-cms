import { notFound } from 'next/navigation'
import RegulationDetail from '@/components/regulation-detail'
import { withRegulations } from '@/lib/regulation-pages'

export default async function PastVersion({ params }: { params: Promise<{ id: string; sha: string }> }) {
  const { id, sha } = await params
  if (!/^REG-[0-9]{3,}$/.test(id) || !/^[a-f0-9]{40}$/.test(sha)) notFound()
  const { document, past } = await withRegulations(store => store.historical(id, sha))
  return <RegulationDetail document={document} past={past} />
}
