const shortcuts = [
  ['Ctrl / Cmd + F (または K)', '検索（カード・線ラベル / Enterで次へ巡回）'],
  ['Ctrl / Cmd + A', '表示中の全ノードを選択'],
  ['S', '範囲選択モードの ON / OFF'],
  ['Shift + ドラッグ', '範囲選択（囲んで複数選択）'],
  ['Ctrl / Shift + クリック', '選択を追加・解除'],
  ['Ctrl / Cmd + Z', '元に戻す'],
  ['Ctrl / Cmd + Y', 'やり直す'],
  ['Delete', '選択を削除'],
  ['Ctrl / Cmd + C', '選択ノードをコピー'],
  ['Ctrl / Cmd + V', 'キャンバス中央に貼り付け'],
  ['Ctrl / Cmd + D', '選択ノードを複製'],
  ['F2 / ダブルクリック', 'カード・枠のタイトルや概要、線ラベルを編集'],
  ['ハンドルを空白へドロップ', 'その場に新規ノードを作成して接続'],
  ['Alt + カードドラッグ', '自動整列ガイド（吸着）を一時オフ'],
  ['Tab / Shift + Tab', '下 / 右に子を追加（爆速作成）'],
  ['Enter', '兄弟ノードを追加（爆速作成）'],
  ['N / Shift + N', '下 / 右に子を追加'],
  ['B / Shift + B', '下 / 右に分岐を追加'],
  ['?', 'この一覧を開閉'],
  ['Escape', 'モード終了 / 選択解除 / モーダルを閉じる'],
];

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  return (
    <div
      data-modal-open="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/60"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ショートカット"
        onClick={(e) => e.stopPropagation()}
        className="theme-surface max-h-[90vh] overflow-y-auto rounded-xl bg-slate-900 p-5 text-sm text-slate-100 shadow-xl"
      >
        <h2 className="mb-3 font-bold">ショートカット</h2>
        <dl className="grid grid-cols-2 gap-2">
          {shortcuts.map(([key, action]) => (
            <div className="contents" key={key}>
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
