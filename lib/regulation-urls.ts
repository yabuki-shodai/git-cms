export type SearchParams = Record<string, string | string[] | undefined>

export function queryValue(params: SearchParams, key: string) {
  const value = params[key]
  return typeof value === 'string' ? value : ''
}
export function regulationUrl(id: string) {
  return `/regulations/${encodeURIComponent(id)}`
}
export function draftUrl(id: string, screen: 'edit' | 'changes', base: string, branch: string) {
  const params = new URLSearchParams({ base })
  if (branch) params.set('branch', branch)
  return `${regulationUrl(id)}/${screen}?${params}`
}
export const draftKey = (login: string, id: string) => `regulations-draft:${login}:${id}`
