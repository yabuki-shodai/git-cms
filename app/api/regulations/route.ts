import { NextRequest, NextResponse } from 'next/server'
import { regulations } from '@/lib/regulations'
import { getSession, isSameOrigin } from '@/lib/auth'
import { githubClient, RequestError } from '@/lib/github'
import type { Fields } from '@/lib/model'

export const dynamic = 'force-dynamic'

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function failure(error: unknown) {
  if (error instanceof RequestError) return json({ error: error.message }, error.status)
  const status = (error as {status?: number})?.status
  if (status === 401) return json({ error: 'GitHub で再ログインしてください。' }, 401)
  if (status === 403 || status === 404) return json({ error: 'GitHub の規程リポジトリへのアクセス権を確認してください。' }, 403)
  const message = status === 422
    ? 'GitHub が変更を受け付けませんでした。ブランチと PR の状態を確認してください。'
    : '処理に失敗しました。リポジトリの設定と接続を確認してください。'
  return json({ error: message }, 502)
}

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    if (!session) throw new RequestError('GitHub でログインしてください。', 401)
    const { list, version, history, resume } = await regulations(githubClient(session.token))
    const id = request.nextUrl.searchParams.get('id')
    const sha = request.nextUrl.searchParams.get('sha')
    const branch = request.nextUrl.searchParams.get('branch')
    const base = request.nextUrl.searchParams.get('base')
    if (id && branch && base) return json(await resume(id, branch, base))
    return json(sha && id ? await version(id, sha) : id ? await history(id) : { ...await list(), login: session.login })
  } catch (error) { return failure(error) }
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request) ||
        !request.headers.get('content-type')?.startsWith('application/json')) {
      throw new RequestError('同じアプリから操作してください。', 403)
    }
    const session = await getSession()
    if (!session) throw new RequestError('GitHub でログインしてください。', 401)
    const body = await request.json().catch(() => null)
    const fields: Fields | undefined = body?.fields
    if (!fields || !(['id', 'title', 'department', 'category', 'body'] as const).every(key => typeof fields[key] === 'string') ||
        typeof body.base !== 'string' ||
        (body.draft && (typeof body.draft.sha !== 'string' || typeof body.draft.branch !== 'string'))) {
      throw new RequestError('入力内容が無効です。')
    }
    const { save, submit } = await regulations(githubClient(session.token))
    if (body.action === 'save') return json(await save(fields, body.base, body.draft))
    if (body.action === 'submit' && body.draft && typeof body.reason === 'string') {
      return json(await submit(fields, body.base, body.draft, body.reason))
    }
    throw new RequestError('操作が無効です。')
  } catch (error) { return failure(error) }
}
