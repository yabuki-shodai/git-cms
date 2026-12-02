export interface Fields {
  id: string
  title: string
  department: string
  category: string
  body: string
}
export interface Regulation extends Fields {
  markdown: string
}
export interface Draft {
  branch: string
  sha: string
}
export interface Version {
  sha: string
  message: string
  date: string
  author: string
}
