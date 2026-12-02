import { notFound } from 'next/navigation'
import RegulationDetail from '@/components/regulation-detail'
import { pageSession, withRegulations } from '@/lib/regulation-pages'

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^REG-[0-9]{3,}$/.test(id)) notFound()
  const [{ login }, result] = await Promise.all([pageSession(), withRegulations(async store => ({
    ...await store.current(id), canWrite: store.canWrite, historyUrl: store.githubHistoryUrl(id),
  }))])
  if (!result.document) notFound()
  return <RegulationDetail document={result.document} historyUrl={result.historyUrl} login={result.canWrite ? login : undefined} />
}
