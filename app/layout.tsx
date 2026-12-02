import type { Metadata } from 'next'
import './tailwind.css'
import './regulations.css'
import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'

export const metadata: Metadata = { title: '規程管理', description: '規程の閲覧・改定' }

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ja"><body>{children}</body></html>
}
