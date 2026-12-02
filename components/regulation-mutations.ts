import type { Draft } from '@/lib/model'

export type SavedDraft = Draft & { before: string | null; markdown: string }
export class RequestFailed extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
export async function mutate<T>(payload: object): Promise<T> {
  const response = await fetch('/api/regulations', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new RequestFailed(data.error, response.status)
  return data
}
