import 'server-only'
import { randomUUID } from 'node:crypto'
import type { Octokit } from '@octokit/rest'
import matter from 'gray-matter'
import { regulationRepository, RequestError } from './github'
import type { Fields, Regulation, Version } from './model'

const idPattern = /^REG-[0-9]{3,}$/
const shaPattern = /^[a-f0-9]{40}$/

function pathFor(id: string) {
  if (!idPattern.test(id)) throw new RequestError('規程 ID は REG-001 の形式で入力してください。')
  return `documents/${id}.md`
}
function validateSha(sha: string) {
  if (!shaPattern.test(sha)) throw new RequestError('改定元のバージョンが無効です。')
}
function validateBranch(id: string, branch: string) {
  if (!new RegExp(`^revision/${id}-[a-f0-9-]{36}$`).test(branch)) throw new RequestError('改定ブランチが無効です。')
}
function parse(id: string, markdown: string): Regulation {
  const source = markdown.replace(/^\uFEFF/, '')
  if (source.startsWith('---') && !/^---[ \t]*\r?\n/.test(source)) {
    throw new RequestError(`${id} の Front Matter は YAML で記述してください。`, 422)
  }
  const { data, content } = matter(source)
  return { id, title: String(data.title ?? content.match(/^# +(.+)$/m)?.[1].trim() ?? id), department: String(data.department ?? ''),
    category: String(data.category ?? ''), body: content.trim(), markdown }
}
function render(fields: Fields) {
  if (!fields.title.trim() || !fields.department.trim() || !fields.category.trim() || !fields.body.trim()) {
    throw new RequestError('規程名・主管部門・カテゴリ・本文を入力してください。')
  }
  if (Object.values(fields).some(value => Buffer.byteLength(value) > 500_000)) throw new RequestError('入力が長すぎます。')
  return matter.stringify('\n' + fields.body.trim() + '\n', {
    id: fields.id, title: fields.title.trim(), department: fields.department.trim(), category: fields.category.trim()
  })
}
export async function regulations(github: Octokit) {
  const { target, branch, canWrite } = await regulationRepository(github)
  async function snapshot() {
    return { branch, canWrite, sha: await head(branch) }
  }
  async function head(ref: string) {
    return (await github.git.getRef({ ...target, ref: `heads/${ref}` })).data.object.sha
  }
  async function raw(path: string, sha: string): Promise<string | null> {
    try {
      const { data } = await github.repos.getContent({ ...target, path, ref: sha })
      if (!Array.isArray(data) && data.type === 'file' && data.encoding === 'base64') {
        return Buffer.from(data.content, 'base64').toString('utf8')
      }
      throw new RequestError('規程ファイルを読み込めません。', 502)
    } catch (error) {
      if ((error as { status?: number }).status === 404) return null
      throw error
    }
  }
  async function list() {
    const { sha, canWrite } = await snapshot()
    let names: string[]
    try {
      const { data } = await github.repos.getContent({ ...target, path: 'documents', ref: sha })
      names = Array.isArray(data) ? data.filter(entry => entry.type === 'file').map(entry => entry.name) : []
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error
      names = []
    }
    const documents = await Promise.all(names.map(name => name.replace(/\.md$/, ''))
      .filter((id, index) => names[index] === `${id}.md` && idPattern.test(id))
      .sort().map(async id => parse(id, (await raw(pathFor(id), sha)) ?? '')))
    const next = Math.max(0, ...documents.map(doc => Number(doc.id.slice(4)))) + 1
    return { documents, sha, nextId: `REG-${String(next).padStart(3, '0')}`, canWrite }
  }
  async function current(id: string) {
    const path = pathFor(id)
    const { sha } = await snapshot()
    const markdown = await raw(path, sha)
    return { sha, document: markdown === null ? null : parse(id, markdown) }
  }
  function githubHistoryUrl(id: string) {
    const path = [target.owner, target.repo, 'commits', ...branch.split('/'), ...pathFor(id).split('/')]
    return 'https://github.com/' + path.map(encodeURIComponent).join('/')
  }
  async function history(id: string): Promise<Version[]> {
    const path = pathFor(id)
    const { sha } = await snapshot()
    const commits = await github.paginate(github.repos.listCommits, { ...target, path, sha, per_page: 100 })
    return commits.map(({ sha, commit }) => ({
      sha, message: commit.message, date: commit.author?.date ?? '', author: commit.author?.name ?? ''
    }))
  }
  async function historical(id: string, sha: string) {
    validateSha(sha)
    const past = (await history(id)).find(version => version.sha === sha)
    if (!past) throw new RequestError('過去版が見つかりません。', 404)
    const markdown = await raw(pathFor(id), sha)
    if (!markdown) throw new RequestError('この版には規程本文がありません。', 404)
    return { document: parse(id, markdown), past }
  }
  async function version(id: string, sha: string) {
    return (await historical(id, sha)).document
  }
  async function unchanged(path: string, base: string, latest: string) {
    validateSha(base)
    if (base !== latest && await raw(path, base) !== await raw(path, latest)) {
      throw new RequestError('公開版が更新されています。一覧を開き直して最新の本文を確認してください。', 409)
    }
  }
  async function save(fields: Fields, base: string, draft?: { branch: string; sha: string }) {
    const path = pathFor(fields.id)
    const markdown = render(fields)
    const current = await snapshot()
    if (!current.canWrite) throw new RequestError('規程の改定には GitHub の書き込み権限が必要です。', 403)
    await unchanged(path, base, current.sha)
    const branch = draft?.branch ?? `revision/${fields.id}-${randomUUID()}`
    validateBranch(fields.id, branch)
    if (branch === current.branch) throw new RequestError('デフォルトブランチは直接変更できません。', 409)
    const parent = draft?.sha ?? current.sha
    validateSha(parent)
    if (draft && await head(branch) !== parent) throw new RequestError('下書きが更新されています。', 409)
    const before = await raw(path, current.sha)
    const previous = await raw(path, parent)
    if (previous && Object.entries(parse(fields.id, previous)).every(([key, value]) =>
      key === 'markdown' || value === fields[key as keyof Fields].trim())) {
      return { branch: draft ? branch : '', sha: parent, before, markdown: previous }
    }
    const message = `${fields.id} ${before ? '改定' : '新規作成'}`
    const commit = (await github.git.getCommit({ ...target, commit_sha: parent })).data
    const tree = (await github.git.createTree({ ...target, base_tree: commit.tree.sha,
      tree: [{ path, mode: '100644', type: 'blob', content: markdown }] })).data
    const sha = (await github.git.createCommit({ ...target, message, tree: tree.sha, parents: [parent] })).data.sha
    if (!draft) await github.git.createRef({ ...target, ref: `refs/heads/${branch}`, sha })
    else {
      try {
        await github.git.updateRef({ ...target, ref: `heads/${branch}`, sha, force: false })
      } catch (error) {
        if ((error as { status?: number }).status === 422) throw new RequestError('下書きが更新されています。', 409)
        throw error
      }
    }
    return { branch, sha, before, markdown }
  }
  async function submit(fields: Fields, base: string, draft: { branch: string; sha: string }, reason: string) {
    const path = pathFor(fields.id)
    validateBranch(fields.id, draft.branch)
    validateSha(draft.sha)
    const current = await snapshot()
    if (!current.canWrite) throw new RequestError('改定申請には GitHub の書き込み権限が必要です。', 403)
    await unchanged(path, base, current.sha)
    const saved = await raw(path, draft.sha)
    if (!saved || await head(draft.branch) !== draft.sha ||
        render(parse(fields.id, saved)) !== render(fields)) {
      throw new RequestError('申請前に差分を保存し直してください。', 409)
    }
    if (await raw(path, current.sha) === await raw(path, draft.sha)) throw new RequestError('申請できる変更がありません。')
    const query = { ...target, head: `${target.owner}:${draft.branch}`, base: current.branch, state: 'open' as const }
    const title = `[${fields.id}] ${fields.title.trim()}`
    const body = `## 改定理由\n\n${reason.trim() || '（未記入）'}\n\n## レビュー\n\n- [ ] 部門内確認\n- [ ] コンプライアンス確認（部門内確認後）\n\n正式決裁・公布・施行は既存の手続きで行います。`
    const existing = (await github.pulls.list(query)).data[0]
    if (existing) return { url: existing.html_url }
    try {
      const { data } = await github.pulls.create({ ...target, title, body, head: draft.branch, base: current.branch })
      return { url: data.html_url }
    } catch (error) {
      if ((error as { status?: number }).status !== 422) throw error
      const concurrent = (await github.pulls.list(query)).data[0]
      if (!concurrent) throw error
      return { url: concurrent.html_url }
    }
  }
  async function resume(id: string, ref: string, base: string) {
    const path = pathFor(id)
    validateBranch(id, ref)
    const current = await snapshot()
    if (!current.canWrite) throw new RequestError('下書きへのアクセスには書き込み権限が必要です。', 403)
    const sha = await head(ref)
    const markdown = await raw(path, sha)
    if (!markdown) throw new RequestError('下書きが見つかりません。', 404)
    const before = await raw(path, current.sha)
    if (before !== markdown) await unchanged(path, base, current.sha)
    return { fields: parse(id, markdown), draft: { branch: ref, sha, before, markdown } }
  }
  return { canWrite, current, list, githubHistoryUrl, history, version, save, submit, resume }
}
