/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  BATTLE（クラス対抗ランキング）の公開用データ
 * -------------------------------------------------------------
 * 生徒用の TRAINING BATTLE（pages/training-battle.html）は、このファイルのデータを表示します。
 * 入っているのは「クラスごとの人数・問題数」と「学年全体の集計」だけです。
 * 生徒の名前・番号・ID・個人の成績は入れません。
 *
 * ■ 更新のしかた（JavaScript を直接書きかえる必要はありません）
 *   1. TEACHER MENU →「教員用 管理ツール」の「BATTLE MANAGEMENT」で CSV を読み込み、集計を確認
 *   2. 「公開用ファイルを書き出す」で battle-data.js を保存
 *   3. GitHub の js フォルダに、保存したファイルをアップロードして上書きする（Commit changes）
 *   4. 1〜数分後に、生徒の BATTLE に反映されます
 *
 * ※ current が null のあいだは、生徒の画面に「BATTLE START!!」（初回発表前）の表示が出ます。
 * ============================================================= */
window.BATTLE_DATA =
{
  "format": "tdx-startup-battle",
  "version": 1,
  "updated": "2026-12-16",
  "year": 2026,
  "grade": 2,
  "current": {
    "year": 2026,
    "date": "2026-12-16",
    "period": {
      "start": "2026-12-15",
      "end": "2026-12-16"
    },
    "metric": "practice6",
    "metricLabel": "練習問題（6分野）の取組問題数の合計（CSV取得日までの累計）",
    "fields": [
      "情報社会の問題解決",
      "コミュニケーションと情報デザイン",
      "コンピュータ",
      "プログラミング",
      "情報通信ネットワーク",
      "データの活用"
    ],
    "classes": [
      {
        "name": "2年1組",
        "enrolled": 30,
        "participants": 13,
        "total": 1572,
        "fields": [
          1062,
          261,
          156,
          93,
          0,
          0
        ]
      },
      {
        "name": "2年2組",
        "enrolled": 35,
        "participants": 10,
        "total": 506,
        "fields": [
          421,
          69,
          0,
          1,
          0,
          15
        ]
      },
      {
        "name": "2年3組",
        "enrolled": 35,
        "participants": 5,
        "total": 449,
        "fields": [
          156,
          133,
          160,
          0,
          0,
          0
        ]
      },
      {
        "name": "2年4組",
        "enrolled": 41,
        "participants": 11,
        "total": 1524,
        "fields": [
          515,
          250,
          256,
          174,
          155,
          174
        ]
      },
      {
        "name": "2年5組",
        "enrolled": 41,
        "participants": 14,
        "total": 762,
        "fields": [
          484,
          0,
          32,
          96,
          0,
          150
        ]
      }
    ]
  },
  "previous": null
};
