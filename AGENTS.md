# RouteWeaver プロジェクト運用ルール

## 変更反映とデプロイ（GitHub）
- このプロジェクト（`KOKOROmd/route-weaver`）は `main` ブランチへの push により `.github/workflows/deploy.yml` で GitHub Pages（`https://kokoromd.github.io/route-weaver/`）へ自動デプロイされる。
- コード変更・不具合修正・機能追加を完了したら、ローカル変更のまま終了せず、以下まで一貫して行うこと（ユーザーから「コミットしない」「ローカルのみ」等の明示的な指示がある場合を除く）：
  1. `npm run build` で型チェックおよびビルドが通ることを確認する。
  2. 変更内容を適切なコミットメッセージで `main` ブランチにコミットする。
  3. `origin main` へ push し、GitHub Pages の自動デプロイを起動する。
  4. push 完了後、コミットハッシュと反映先（GitHub Pages）を簡潔に報告する。
