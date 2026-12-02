import { BookOpen, LogOut } from 'lucide-react'
import { pageSession } from '@/lib/regulation-pages'

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { login } = await pageSession()
  return <>
    <header className="masthead"><div className="masthead-inner">
      <a className="brand" href="/"><BookOpen size={21} />規程管理</a>
      <div className="account">
        <span className="account-name" title={login}>{login}</span>
        <form method="post" action="/api/auth/logout">
          <button type="submit" className="text-button"><LogOut size={16} />ログアウト</button>
        </form>
      </div>
    </div></header>
    <main className="container">{children}</main>
  </>
}
