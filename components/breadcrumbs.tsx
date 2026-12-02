import { ChevronRight } from 'lucide-react'

export default function Breadcrumbs({ current, parent }: { current: string; parent?: { label: string; href: string } }) {
  return <nav className="breadcrumbs" aria-label="パンくずリスト">
    <a className="text-button" href="/">規程一覧</a><ChevronRight size={14} aria-hidden="true" />
    {parent && <><a className="text-button" href={parent.href}>{parent.label}</a><ChevronRight size={14} aria-hidden="true" /></>}
    <span aria-current="page">{current}</span>
  </nav>
}
