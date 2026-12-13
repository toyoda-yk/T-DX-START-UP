/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  サイト設定ファイル
 * -------------------------------------------------------------
 * 年度・学習期間・お知らせ・メニューのリンク・差し替え画像は
 * すべてこのファイルで変更できます。HTMLを触る必要はありません。
 *
 * ※ 文字列は "（ダブルクォート）で囲み、行の最後の ,（カンマ）を
 *    消さないように注意してください。
 * ============================================================= */
window.SITE_CONFIG = {

  /* ---------- サイトの基本情報 ---------- */
  site: {
    name: "T-DX Lab｜情報Ⅰ START UP",
    subtitle: "高校2年生から始める情報Ⅰ受験対策",
    owner: "T-DX Lab",
    // サイトの正式な公開URL（GitHub Pages：オーナー toyoda-yk／リポジトリ T-DX-START-UP／main ブランチの一番上のフォルダ）。
    // 配付資料・スライドのQRコードと、URLの表示はここから自動で作られます（大文字・小文字もこのとおりに）。
    url: "https://toyoda-yk.github.io/T-DX-START-UP/",
    // iPad のホーム画面に追加したときのアイコンの下の名前（各ページの <meta name="apple-mobile-web-app-title"> と同じにする）
    homeName: "情報Ⅰ START UP",
  },

  /* ---------- iPad のホーム画面に追加する方法（START UP GUIDE・HELP!!・スライドに表示） ----------
   * Safari の画面のボタンの名前・位置が変わったときは、ここを直してください。
   */
  homescreen: {
    title: "iPadのホーム画面に追加しよう！",
    lead: "ホーム画面に追加すると、毎回検索しなくても、アイコンをタップするだけでSTART UPサイトを開けます。",
    steps: [
      { icon: "safari", text: "配信されたURLまたはQRコードから、<b>Safari</b>でサイトを開く" },
      { icon: "share",  text: "画面右上の<b>共有アイコン</b>（四角から上向きの矢印が出ているアイコン）を押す" },
      { icon: "add",    text: "<b>「ホーム画面に追加」</b>を選ぶ" },
      { icon: "ok",     text: "確認画面で<b>「追加」</b>を押す" },
      { icon: "app",    text: "ホーム画面に追加された<b>アイコン</b>から、サイトが開けることを確認する" },
    ],
    note: "Teamsなどのアプリの中でURLを開いたときは、「ホーム画面に追加」が出ないことがあります。Safariで開き直してから追加してください。",
  },

  /* ---------- 年度・対象・学習期間（毎年ここを更新） ---------- */
  schoolYear: 2026,          // 年度（例：2026 → 「2026年度」と表示）
  target: "高校2年生",       // 対象
  term: {
    start: "2026-12",        // 学習期間の開始（年-月）
    end: "2027-03",          // 学習期間の終了（年-月）
  },

  /* ---------- INFOバーに流れるお知らせ ---------- */
  news: [
    "冬休みから情報Ⅰの受験対策がスタート！",
    "ドリルで弱点を見つけて、レッスンで克服しよう！",
    "共通テスト模試の配信日・受験期限は SCHEDULE でチェック！",
    "学年集会のスライドは PRESENTATION からいつでも見返せます！",
    "分からないことは、Teams「80回生★情報ⅠSTART UP」の「質問（先生へ）」チャネルへ！ 必ず＠メンションで豊田先生を選んで質問しよう！",
  ],

  /* ---------- 困ったときの質問方法（HELP!!） ----------
   * HELP!! のページ（pages/help.html）・ほかのページの短い案内・スライド・配付資料の「HELP!!」に表示されます。
   * 冬休み中だけでなく、これからの情報Ⅰの学習全般の質問・連絡・お知らせは、すべてこのチームにまとめます。
   * ※ Teams のチームのURLは載せていません（URLは提供されていないので、架空のURLは作らない）。
   *   team    … チームの正式な名前
   *   channel … 質問を書き込むチャネルの名前
   *   where   … 文章の中で使う「どこに書き込むか」
   */
  help: {
    title: "困ったときはTeamsで質問しよう！",
    team: "80回生★情報ⅠSTART UP",
    channel: "質問（先生へ）",
    where: "Teams「80回生★情報ⅠSTART UP」チームの「質問（先生へ）」チャネル",
    mention: "豊田先生",   // ＠を入力して選ぶ先生の名前
    cheer: "一人で悩まず、積極的に質問しよう！！",
    example: "AIドリルのプログラミングの問題で、繰り返し処理の部分が分かりません。",
  },

  /* ---------- メニュー（トップページのメニューカード・ヘッダーのナビ・スマホ用メニュー・フッター・パンくずに使われます） ----------
   * id      … ページの名前。各ページの <body data-page="…"> と同じにすると、そのページでメニューが強調表示されます
   * href    … リンク先（サイトの一番上のフォルダから書く。pages/ の中のページでは自動で直します）
   * status の種類
   *   "open"     … リンクが有効
   *   "external" … 外部サイト（新しいタブで開く）
   *   "soon"     … 準備中（「COMING SOON」を表示。href があれば準備中のページへ、空欄なら押すと「準備中」のお知らせ）
   * color の種類 … "yellow" / "red" / "cyan" / "blue" / "green" / "purple" / "orange"
   * sticker … メニューカードの右上に貼るシール（\n で改行。空欄なら貼らない）
   * icon    … 差し替え画像のパス。空欄 "" なら仮アイコンを表示
   */
  menu: [
    {
      id: "guide",
      title: "START UP GUIDE",
      sub: "学習の進め方",
      desc: "最初にやること・攻略サイクル・冬休みのミッション・3月までの学習方針。",
      href: "pages/guide.html",
      status: "open",
      color: "yellow",
      sticker: "まずは\nここから!",
      icon: "",
    },
    {
      id: "presentation",
      title: "PRESENTATION",
      sub: "学年集会スライド",
      desc: "学年集会で紹介する学習方針のスライドを、いつでも見返せます。",
      href: "pages/presentation.html",
      status: "open",
      color: "red",
      icon: "",
    },
    {
      id: "schedule",
      title: "SCHEDULE",
      sub: "学習カレンダー",
      desc: "冬休みから3月までの予定と、1日に解く問題数を確認しよう。",
      href: "pages/schedule.html",
      status: "open",
      color: "cyan",
      icon: "",
    },
    {
      id: "study",
      title: "LET'S STUDY!",
      sub: "学習スタート",
      desc: "AIドリル・共通テスト模試とレッスンの入口。ログインはここから！",
      href: "pages/study.html",   // AIドリル・共通テスト模試／レッスンのリンク先は presentation.links
      status: "open",
      color: "blue",
      icon: "",
    },
    {
      id: "battle",
      title: "BATTLE",
      sub: "みんなの取り組み",
      desc: "AIドリルの学習量ランキング（クラス対抗）をチェック！",
      href: "pages/training-battle.html",  // TRAINING BATTLE（AIドリル 学習量ランキング：js/battle-data.js）。模試の結果はサイトに公開しない（各クラスに掲示）
      status: "open",
      color: "green",
      icon: "",
    },
    {
      id: "help",
      title: "HELP!!",
      sub: "困ったときは",
      desc: "分からないことは Teams で質問！ ＠メンションのしかたもここで。",
      href: "pages/help.html",
      status: "open",
      color: "purple",
      icon: "",
    },
  ],

  /* ---------- 仮ロゴの「情報Ⅰ」のデザイン ----------
   *   "A" … 今までのロゴをベースに、フチを細くして読みやすくした案
   *   "B" … 「情報Ⅰ」を1文字ずつ色ブロックに乗せた案（この部分だけ画像に差し替えできる）← 採用
   * ページのアドレスの最後に ?logo=A または ?logo=B を付けると、一時的に切り替えて確認できます。
   * 比較ページ：tools/logo-compare.html
   */
  logoVariant: "B",

  /* ---------- 学年集会スライド（pages/presentation.html） ----------
   * showVendorScreens … Life is Tech の資料から切り出した操作画面を表示するか
   *   "local" … このPCで開いたとき（tools/preview.bat）だけ表示。公開サイト（GitHub Pages）では表示しない ← 今の設定
   *   true    … いつも表示する（掲載の許諾を確認できてから）
   *   false   … 表示しない
   *   表示しないときは、画像の代わりに「どの画面か」を文字で出します。
   *   ※ 画像ファイル（assets/slides/screens/）は、公開専用フォルダ _publish にはコピーしません（tools/make-publish.ps1）。
   *      使っている画像の一覧：docs/slide-assets.md
   * links … 学習サービスのリンク先（サイト全体で使います。URLはここだけで管理）
   *   drillLogin  … 「AIドリル・共通テスト模試」のログインページ（LET'S STUDY!・カレンダー・スライドのQRコード・配付資料）
   *   lessonLogin … 「レッスン」のログインページ（LET'S STUDY!・スライドのレッスンのボタン）
   *   lessonSite  … Life is Tech Lesson 公式サイト（スライド「QRコードが読めないとき」の案内だけで使用）
   *   ※ AIドリルとレッスンはログインページが別です。入れかえないように注意してください。
   */
  presentation: {
    showVendorScreens: "local",
    vendorCredit: "画面：Life is Tech ! Lesson（ライフイズテック株式会社）",
    links: {
      drillLogin: "https://member-drill.lifeistech-lesson.jp/login",   // AIドリル・共通テスト模試のログインページ
      lessonLogin: "https://member.lifeistech-lesson.jp/login",        // レッスンのログインページ
      lessonSite: "https://lifeistech-lesson.jp/",                       // Life is Tech Lesson 公式サイト
      seniorSite: "https://toyoda-yk.github.io/Life-is-Tech/#top",       // 3年生向けサイト（参考。2年生の BATTLE ができたので、今はスライドでは使っていません）
    },

    /* --- 学年集会ダイジェスト版（教員メニューから開く・約10分） ---
     * 完全版のスライドの中から、ここに並べたものだけを、この順番で表示します（スライドを複製しない）。
     *   id    … pages/presentation.html の各スライドに付いている data-slide="…" の名前
     *   title … 教員用進行表に出るスライド名（画面の文字は presentation.html で変更）
     *   sec   … 説明時間の目安（秒）。教員用進行表の時間になります
     *   memo  … 教員用進行表に出る「話すこと・操作」のメモ
     * 「d-」で始まるスライドはダイジェスト版だけで使うスライドです（完全版には出ません）。
     * title・memo の {test:md} などは、js/schedule-data.js の日程に自動で置きかわります（書き方は js/plan.js の説明）。
     */
    digest: {
      parts: [
        { no: "01", title: "空白の1年、覚えていますか？", color: "#FFE53B", slides: [
          { id: "title",        title: "タイトル",                       sec: 15, memo: "あいさつ。今日から情報Ⅰの受験対策をスタートする" },
          { id: "q-intro",      title: "1年生最後の授業で、ある質問を",   sec: 10, memo: "1年生最後の情報Ⅰの授業を思い出してもらう" },
          { id: "q-board",      title: "空白の1年を、どう過ごしますか？", sec: 20, memo: "質問を読み上げて、少し間をとる" },
          { id: "q-answers",    title: "みなさんの回答（例）",           sec: 35, memo: "当時の回答例を2つ紹介 →（タップ）「などなど…」" },
          { id: "q-really",     title: "本当にやってますか？",           sec: 15, memo: "2秒間は次へ進まない。会場に問いかける" },
          { id: "q-result",     title: "その成果が試される時が来ました", sec: 15, memo: "（タップ）「楽しみです！」。テンポよく次へ" },
        ] },
        { no: "02", title: "いよいよ始まる共通テスト対策", color: "#EE3445", slides: [
          { id: "exam-test",    title: "情報Ⅰ 実力考査（{test:md}）",      sec: 30, memo: "{test:jmdw}{test:time}。共通テストと同じ問題構成で出題。2月の共通テスト模試に向けて、今の実力を確認する機会" },
          { id: "exam-mock",    title: "情報Ⅰ 共通テスト模試（{kyotsu-feb:pair-md}）", sec: 25, memo: "{kyotsu-feb:pair-jmdw} 情報Ⅰ 共通テスト模試＝大きな目標。※ {benesse-jan:pair-md} はベネッセ総合学力テスト（記述模試）で、情報Ⅰの共通テスト模試ではない" },
          { id: "no-class",     title: "2年生は情報Ⅰの授業がない",       sec: 20, memo: "2年生は情報Ⅰの授業がない →（タップ）「0コマ」" },
          { id: "lesson-intro", title: "Life is Tech ! Lesson",         sec: 20, memo: "だから Life is Tech ! Lesson で、各自で学習を進める" },
        ] },
        { no: "03", title: "Life is Tech Lessonで学習スタート！", color: "#5ED6F5", slides: [
          { id: "d-learn",      title: "学習の流れ（5ステップ）",         sec: 50, memo: "学習の流れ5つ。初回診断テストは学年集会のあと、各自で受ける" },
        ] },
        { no: "04", title: "冬休みの2大ミッション", color: "#2F95F2", slides: [
          { id: "m1",           title: "MISSION 01 練習問題完全制覇",     sec: 15, memo: "MISSION 01 の発表：練習問題 全{num:drillTotal}問" },
          { id: "m1-table",     title: "{num:drillTotal}問の内訳",       sec: 35, memo: "内訳。実践問題{num:jissenTotal}問は別枠（余裕がある人の追加チャレンジ）。診断・確認テスト・模試は含まない" },
          { id: "m1-goal",      title: "目的は弱点を見つけること",         sec: 20, memo: "全問正解が目的ではない。全範囲に取り組んで弱点を見つける" },
          { id: "m1-69",        title: "冬休みから始めると…1日{perday:winter}問",  sec: 15, memo: "冬休みから始めると1日{perday:winter}問" },
          { id: "m1-39",        title: "今日から始めると…1日{perday:assembly}問",  sec: 25, memo: "今日から始めれば1日{perday:assembly}問 →（タップ）1日{gap:winter|assembly}問も少なくなる" },
          { id: "m1-bars",      title: "始める日で、こんなに変わる",       sec: 30, memo: "開始日による比較 →（タップ）{drill:jmd}に始めると1日{num:drillTotal}問（GAME OVER）" },
          { id: "m2",           title: "MISSION 02 共通テスト模試",       sec: 30, memo: "MISSION 02 共通テスト模試 全{num:mockCount}回分。第1回 {mock1:flow}、第2回 {mock2:flow}（どちらも期間内に受験）。第2回の期限 {mock2.end:md} は、練習問題の期限 {drill:md} とは別の日" },
        ] },
        { no: "05", title: "3年生になる前に", color: "#FF86A8", slides: [
          { id: "phases",       title: "時期ごとのテーマ（冬休み〜4月）",  sec: 35, memo: "冬休み＝弱点発見／1月＝弱点克服・実力考査で実力確認／2月＝共通テスト模試（{kyotsu-feb:pair-md}）に挑戦・結果を分析／3月＝弱点克服を継続・受験生になる準備／4月＝3年生としてスタート" },
          { id: "ups",          title: "結果に一喜一憂しない",             sec: 25, memo: "実力考査・共通テスト模試の結果に一喜一憂しない。3月まで続けることが大事" },
          { id: "d-site",       title: "START UPサイト・完全版の紹介",     sec: 40, memo: "START UPサイトと完全版の紹介、家に帰ったらやること。BATTLE（クラス対抗ランキング）は{weekly:battle}に公開・クラスに掲示" },
          { id: "help",         title: "困ったときは Teams で質問！",      sec: 25, memo: "分からないこと・困ったことは、Teams「80回生★情報ⅠSTART UP」チームの「質問（先生へ）」チャネルへ（冬休みだけでなく、これからの情報Ⅰの質問・連絡はすべてここ）。必ず＠メンションで豊田先生を選ぶ。一人で悩まず質問しよう" },
        ] },
        { no: "06", title: "今日やること！！", color: "#FF9A1F", slides: [
          { id: "d-today",      title: "今日やること！！（作業指示）",      sec: 40, memo: "作業開始の合図。この画面を出したまま初期設定の作業時間へ（自動では切り替わりません）" },
          { id: "home",         title: "ホーム画面に追加（作業中に表示）",  sec: 10, memo: "初期設定が終わった人から、QRコード（配付資料にもある）で START UPサイトを開き、iPadのホーム画面に追加。説明は一言だけ、作業中はこの画面を出しておく（自動では切り替わりません）" },
        ] },
      ],
    },
  },

  /* ---------- 学習の日程・問題数 ----------
   * 日程（学年集会・冬休み・共通テスト模試・課題の期限・考査・模試）と問題数は、
   * js/schedule-data.js にまとめています（学習カレンダー・スライド・配付資料で共通）。
   * 変更は、教員メニューの「SCHEDULE MANAGEMENT」で行い、書き出したファイルで置き換えます。
   * 1日あたりの問題数は「練習問題の数 ÷ 期限までの日数（始める日と期限の日をふくむ）」で自動計算します。
   */

  /* ---------- TRAINING BATTLE（AIドリル 学習量ランキング：pages/training-battle.html） ----------
   * ランキングの数字は js/battle-data.js（教員用 管理ツール pages/teacher-tool.html の BATTLE MANAGEMENT で書き出す）にあります。
   * fields      … 練習問題の6分野の名前。Life is Tech Lesson の CSV の「1.」〜「6.」の順番に対応します
   * metricLabel … 「問題数の定義」の初期値（教員メニューで変更できます）
   */
  battle: {
    fields: [
      "情報社会の問題解決",
      "コミュニケーションと情報デザイン",
      "コンピュータ",
      "プログラミング",
      "情報通信ネットワーク",
      "データの活用",
    ],
    metricLabel: "練習問題（6分野）の取組問題数の合計（CSV取得日までの累計）",
  },

  /* ---------- 2年生のクラス（BATTLE・共通テスト模試の受験率・未提出者管理で共通の初期設定） ----------
   * grade … 学年（4けたの出席番号「学年1けた＋組1けた＋番号2けた」の先頭）
   * no    … 組の番号（1〜9）
   * enrolled … 在籍人数。教員用 管理ツール（pages/teacher-tool.html）の CLASS SETTINGS で変更できます
   * ※ ここに書くのはクラス全体の人数だけです（生徒の名前・番号は書きません）。
   */
  classes: [
    { name: "2年1組", grade: 2, no: 1, enrolled: 30 },
    { name: "2年2組", grade: 2, no: 2, enrolled: 35 },
    { name: "2年3組", grade: 2, no: 3, enrolled: 35 },
    { name: "2年4組", grade: 2, no: 4, enrolled: 41 },
    { name: "2年5組", grade: 2, no: 5, enrolled: 41 },
  ],

  /* ---------- 共通テスト模試の集計（教員用 管理ツールの EXAM MANAGEMENT・掲示用PDF） ----------
   * ※ 模試の結果は、サイトには公開しません。掲示用PDF（RESULT CHECK・LEVEL UP REPORT）にして各クラスに掲示します。
   *    集計は教員用の「分析履歴」ファイル（非公開。GitHub に置かない）に残します。
   * cohort    … 分析履歴のファイル名の先頭（例：80回生_共通テスト模試_分析履歴_20270206.json）
   * minCount  … 受験者がこの人数より少ないクラス・学年の平均点などは、掲示用PDFに出しません（個人の得点が分からないように）。
   *             学校の方針に合わせて変更できます（5 より小さくしないことをおすすめします）。
   * full・questions … 満点と大問の配点（CSVの見出しとちがうときは、管理ツールで注意を出します）
   */
  exam: {
    cohort: "80回生",
    minCount: 5,
    full: 100,
    questions: [
      { label: "第1問", full: 20 },
      { label: "第2問", full: 30 },
      { label: "第3問", full: 25 },
      { label: "第4問", full: 25 },
    ],
    // 生徒用ページ・掲示用PDFに出すメッセージ（指導方針）
    //   posted … 生徒用ページ（GUIDE・SCHEDULE・TRAINING BATTLE）の「模試の結果の掲示」の案内（data-config="examPosted"）
    messages: {
      volume: "AIドリルは学習量の指標。",
      result: "共通テスト模試は学習成果の指標。",
      posted: "共通テスト模試は学習成果の指標です。模試の結果は各クラスに掲示します。自分の結果と比較し、今後の学習に活用してください！",
      next: "自分の学習成果を確認し、次の学習につなげよう！",
      advice: "模試は受けて終わりではありません。自分の弱点を確認して、次の学習につなげよう！",
    },
  },

  /* ---------- 教員メニュー（pages/teacher.html） ----------
   * ※ 静的なサイトなので、このパスワードは「生徒がうっかり開かないため」の簡易的なものです。
   *    本格的な認証ではありません。教員メニューには個人情報や機密情報を置かないでください。
   */
  teacher: {
    passcode: "9999",
    // 配付資料のPDF（教員メニューの「PDFをダウンロード」）。空欄なら「印刷画面からPDFに保存」の案内を出します。
    handoutPdf: "assets/documents/today-mission_2026-12-15.pdf",
  },

  /* ---------- 画像の差し替え ----------
   * ChatGPTなどで作った画像を assets/images/ 以下に置き、パスを書くと差し替わります。
   * 空欄 "" のときは、仮デザイン（HTML/CSS/SVGで描いたもの）が表示されます。
   */
  images: {
    titleLogo: "",        // 例："assets/images/logo/title-logo.png"（ロゴ全体を1枚の画像にする場合）
    titleLogoJoho: "",    // B案のときだけ使用：「情報Ⅰ」の部分だけの画像　例："assets/images/logo/joho.png"
    mascotLeft: "",       // 例："assets/images/characters/mascot-left.png"
    mascotRight: "",      // 例："assets/images/characters/mascot-right.png"
    heroBackground: "",   // 例："assets/images/backgrounds/hero-bg.png"
    // ↓ 学年集会スライドで使うキャラクターの表情（空欄なら仮キャラ）
    mascotHappy: "",      // キラキラ目（「楽しみです！」）
    mascotDizzy: "",      // 目を回す（「1日897問」）
    drillQR: "",          // AIドリルのQRコード画像（空欄なら presentation.links.drillLogin から自動で作成）
    siteQR: "",           // 配付資料に載せる START UPサイトのQRコード画像（空欄なら site.url から自動で作成）
  },
};
