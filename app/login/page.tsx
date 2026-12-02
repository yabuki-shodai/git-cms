import { BookOpen } from 'lucide-react'

const messages: Record<string, string> = {
  expired: 'セッションの有効期限が切れました。もう一度ログインしてください。',
  configuration: 'GitHub App の設定が見つかりません。README の設定手順を確認してください。',
  private: '規程リポジトリを Private に設定してください。',
  access: '規程リポジトリへのアクセス権がありません。',
  oauth: 'GitHub ログインに失敗しました。もう一度お試しください。',
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const message = error && Object.hasOwn(messages, error) ? messages[error] : null
  return <main className="login">
    <section className="panel login-panel">
      <div className="brand-mark"><BookOpen size={20} /></div>
      <h1>規程管理</h1>
      {message && <p role="alert" className="notice error">{message}</p>}
      <a className="button primary" href="/api/auth/github">GitHub でログイン</a>
    </section>
  </main>
}
