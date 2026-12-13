/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  BATTLE（クラス対抗ランキング）の公開用データ
 * -------------------------------------------------------------
 * 生徒用の TRAINING BATTLE（pages/training-battle.html）は、このファイルのデータを表示します。
 * 入っているのは「クラスごとの人数・問題数」と「学年全体の集計」だけです。
 * 生徒の名前・番号・ID・個人の成績は入れません。
 *
 * ■ 更新のしかた（JavaScript を直接書きかえる必要はありません）
 *   1. ローカル教員ツール（_teacher-local）の「BATTLE MANAGEMENT」で CSV を読み込み、集計を確認
 *   2. 「公開用ファイルを書き出す」で battle-data.js を保存
 *   3. このファイル（js/battle-data.js）を、保存したファイルで置き換える
 *   4. サイトを公開し直す（GitHub に上げ直す）と、生徒の BATTLE に反映されます
 *
 * ※ current が null のあいだは、生徒の画面に「BATTLE START!!」（初回発表前）の表示が出ます。
 * ============================================================= */
window.BATTLE_DATA =
{
  "format": "tdx-startup-battle",
  "version": 1,
  "updated": "",
  "year": 2026,
  "grade": 2,
  "current": null,
  "previous": null
};
