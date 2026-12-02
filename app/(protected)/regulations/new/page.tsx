import { redirect } from 'next/navigation'
import RegulationEditor from '@/components/regulation-editor'
import { pageSession, withRegulations } from '@/lib/regulation-pages'

export default async function NewRegulation() {
  const [{ login }, { canWrite, nextId, sha }] = await Promise.all([pageSession(), withRegulations(store => store.list())])
  if (!canWrite) redirect('/')
  const fields = { id: nextId, title: '', department: '', category: '', body: '## 第1章 総則\n\n### 第1条（目的）\n\n' }
  return <RegulationEditor initial={fields} base={sha} login={login} />
}
