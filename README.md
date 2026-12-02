# 規程管理

GitHub アカウントでログインし、Private リポジトリにある規程の閲覧・改定を行うアプリです。規程の正本は [regulations-PoC](https://github.com/yabuki-shodai/regulations-PoC) の `documents/REG-*.md` に置きます。

## 初回セットアップ

1. GitHub の **Settings → Developer settings → GitHub Apps** で専用の GitHub App を作成します。Homepage URL は `http://localhost:3000`、Callback URL は `http://localhost:3000/api/auth/callback` に設定します。Webhook は無効で構いません。
2. リポジトリ権限の **Contents** と **Pull requests** を **Read and write** にし、規程リポジトリだけに App をインストールします。
3. `.env.example` を `.env.local` にコピーし、GitHub App の **Client ID** と **Client secret** を設定します。`SESSION_SECRET` は次のコマンドで生成した値を使います。
4. 規程リポジトリのデフォルトブランチに、Pull Request を必須とする保護ルールを設定します。

```sh
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

```sh
pnpm install --frozen-lockfile
pnpm dev --hostname 127.0.0.1
```

[http://localhost:3000](http://localhost:3000) を開き、GitHub でログインします。別のオリジンを使う場合は `APP_ORIGIN` と GitHub App の Callback URL を合わせます。ループバック以外では HTTPS が必要です。

## 規程の閲覧と改定

- 規程リポジトリの閲覧権限がある GitHub ユーザーがログインできます。下書き保存と改定申請には書き込み権限が必要です。
- 一覧で規程名と本文を横断検索できます。詳細からブラウザの印刷機能で PDF を保存できます。変更履歴・過去の差分は、詳細の操作メニューから GitHub で確認できます。
- 下書きは GitHub 上の `revision/*` ブランチに保存します。同じブラウザから保存した下書きを再開できます。
- 差分を確認して改定申請し、部門内確認とコンプライアンス確認を GitHub 上で行います。マージ後に一覧を開き直すと規程に反映されます。
- GitHub API はログインユーザー本人の GitHub App ユーザートークンで呼び出します。トークンはサーバーが復号する暗号化済み HttpOnly Cookie に格納し、セッションは最長7時間です。
- アプリでの変更反映と正式決裁・公布・施行は別の手続きです。

## 開発時の確認

```sh
pnpm lint
pnpm typecheck
pnpm build
```
