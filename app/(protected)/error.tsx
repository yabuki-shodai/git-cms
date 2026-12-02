'use client'

export default function ErrorPage() {
  return <>
    <div className="heading"><h1>ページを読み込めませんでした</h1></div>
    <div className="notice error" role="alert">時間をおいて再試行してください。</div>
    <div className="actions"><button className="button" onClick={() => window.location.reload()}>再読み込み</button><a className="button" href="/">規程一覧へ戻る</a></div>
  </>
}
