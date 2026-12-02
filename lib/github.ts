import 'server-only'
import { Octokit } from '@octokit/rest'

export class RequestError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}

export function githubClient(token: string) {
  return new Octokit({ auth: token })
}

export async function regulationRepository(github: Octokit) {
  const target = {
    owner: process.env.GITHUB_OWNER || 'yabuki-shodai',
    repo: process.env.GITHUB_REPO || 'regulations-PoC',
  }
  const { data } = await github.repos.get(target)
  if (data.visibility !== 'private') throw new RequestError('規程リポジトリを Private に設定してください。', 503)
  return { target, branch: data.default_branch, canWrite: data.permissions?.push === true }
}
