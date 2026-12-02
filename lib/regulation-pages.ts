import 'server-only'
import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { getSession } from './auth'
import { githubClient, RequestError } from './github'
import { regulations } from './regulations'

export const pageSession = cache(async () => {
  const session = await getSession()
  if (!session) redirect('/login')
  return session
})

export async function withRegulations<T>(load: (store: Awaited<ReturnType<typeof regulations>>) => Promise<T>) {
  const { token } = await pageSession()
  try {
    return await load(await regulations(githubClient(token)))
  } catch (error) {
    const status = (error as { status?: number }).status
    if (status === 401) redirect('/login?error=expired')
    if (status === 404 && error instanceof RequestError) notFound()
    if (status === 403 || status === 404) redirect('/login?error=access')
    throw error
  }
}
