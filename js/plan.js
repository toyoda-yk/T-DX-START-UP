/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  plan.js（学習スケジュールのしくみ）
 * -------------------------------------------------------------
 * js/schedule-data.js の日程・問題数を、すべてのページで同じように使うためのプログラムです。
 *   1. 設定データの読み込み
 *      ・ふだんは js/schedule-data.js（公開中のデータ）を使います
 *      ・アドレスに ?preview=1 が付いているときだけ、教員メニューで編集中の下書き
 *        （この端末のブラウザに保存）を表示します。生徒の画面には影響しません。
 *   2. 日付の表示（曜日は自動）・1日あたりの問題数の計算（小数点以下は切り上げ）
 *      ・「今日」は日本時間の日付です（端末の時計の時間帯に関係なく、日本の日付で計算）
 *   3. 定期イベント（recurring）… 例：毎週水曜日の「BATTLEランキング公開日」
 *      ・曜日・はじまりの日・おわりの日から、日付を自動で作ります（1件ずつ入力しない）
 *      ・changes で、日ごとの「中止（cancel）」「日付の変更（to）」ができます
 *      ・これは「公開予定日」です。実際にランキングが更新されたかどうかは表しません
 *   4. カウントダウン（countdown）… 例：3学期修了式まで「NEXT STAGE!! 残り○日！！」
 *      ・基準の日は予定（target の id）の日付から自動。修了式の日付を変えると、節目の日もいっしょに変わります
 *      ・残り日数 ＝ 基準の日 − 今日（3/23 なら残り1日）
 *   5. ページの文字へのあてはめ
 *      HTML に data-tpl="{test:mdw}{test:time}" のように書くと、設定データの値に置きかわります。
 *      （値が見つからないときは、HTML に書いてある文字のまま表示します）
 *        {予定のid}            … 日にち（例：1/12（火）6限／12/28（月）〜12/31（木）／2月（日程未定））
 *        {予定のid:書式}        … md=1/12  mdw=1/12（火）  jmdw=1月12日（火）  ymdw=2027年1月12日（火）
 *                                 dot=2026.12.15  d=12  mon=JAN  w=火  range=期間  pair=2日間（2/6（土）・7（日））
 *                                 days=日数  time=時限など  label=月の表示  flow=12/28配信→12/31まで
 *        {予定のid.end:書式}    … 終わりの日（模試なら受験期限）
 *        {num:drillTotal}      … 問題数など（numbers の値）
 *        {perday:assembly}     … その予定の日から練習問題の目標期限までに、1日に解く問題数
 *        {days:assembly}       … その予定の日から目標期限までの日数（両方の日をふくむ）
 *        {gap:winter|assembly} … 1日に解く問題数の差
 *        {weekly:battle}       … 定期イベントの曜日（例：毎週水曜日）
 * このファイルは基本的に触らなくてOKです。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || (window.SITE_CONFIG = {});
  var DRAFT_KEY = "tdx-startup-schedule-draft";
  var FORMAT = "tdx-startup-schedule";

  /* -----------------------------------------------------------
   * 予定の種類（色・名前）。カレンダーの色分けや教員メニューで使います。
   * ----------------------------------------------------------- */
  var TYPES = {
    study: { label: "学習の予定",            legend: "学習スタート・弱点克服", color: "#4CCF6A", deep: "#1E8A3C", light: "#DDF6E3", mini: "学習" },
    "break": { label: "冬休み",              legend: "冬休み（期間）",         color: "#5ED6F5", deep: "#127FA0", light: "#D9F4FD", mini: "冬休み", band: true },
    mock:  { label: "共通テスト模試（Life is Tech）", legend: "Life is Tech 共通テスト模試", color: "#FF9A1F", deep: "#B35600", light: "#FFE9CC", mini: "模試", band: true },
    drill: { label: "AIドリルの課題期限",     legend: "AIドリルの期限",          color: "#EE3445", deep: "#B51E30", light: "#FFE3E7", mini: "ドリル" },
    test:  { label: "情報Ⅰ 実力考査",        legend: "情報Ⅰ 実力考査",         color: "#14298D", deep: "#0B1A66", light: "#E3E8FA", mini: "考査" },
    marks: { label: "情報Ⅰ 共通テスト模試",  legend: "情報Ⅰ 共通テスト模試",   color: "#2F95F2", deep: "#1C5FB8", light: "#DCEEFF", mini: "模試" },
    school: { label: "学校行事",             legend: "学校行事",               color: "#A77BF3", deep: "#6B3FC4", light: "#EFE6FF", mini: "行事" },
    battle: { label: "BATTLE ランキング公開日", legend: "BATTLE 公開日（毎週）", color: "#2DBE5C", deep: "#178A3E", light: "#DDF7E5", mini: "BATTLE", recurring: true },
    other: { label: "その他の予定",          legend: "その他",                 color: "#FFE53B", deep: "#8A6A00", light: "#FFF8C4", mini: "予定" }
  };
  // スライド・配付資料・カウントダウンで使う予定（教員メニューでは削除できない。日付・名前は変更できる）
  var CORE = ["assembly", "winter", "mock1", "mock2", "drill", "test", "kyotsu-feb", "overcome", "closing", "grade3"];
  var CORE_TYPES = { assembly: "study", winter: "break", mock1: "mock", mock2: "mock", drill: "drill", test: "test", "kyotsu-feb": "marks", overcome: "study", closing: "school", grade3: "study" };
  // 以前の（まちがっていた）日程の id。古い下書きに残っていても使わない
  var LEGACY = ["marks-jan", "marks-feb"];
  var NUMBERS = {
    drillTotal: { label: "AIドリル 練習問題の数", def: 897, min: 1 },
    diagnosticTotal: { label: "初回診断テストの問題数", def: 20, min: 1 },
    mockCount: { label: "共通テスト模試（Life is Tech）の回数", def: 2, min: 0 },
    jissenTotal: { label: "実践問題の数（練習問題とは別）", def: 40, min: 0 }
  };
  var DEFAULT_COUNTDOWN = { target: "closing", title: "NEXT STAGE!!", sub: "受験生への準備期間", milestones: [50, 40, 30, 20, 10, 7, 5, 1], topFrom: "" };
  // 模試マスター（Life is Tech Lesson の共通テスト模試の正式な名前）。古いデータに exams がないときに使う
  var DEFAULT_EXAMS = [
    { id: "2026-1", year: 2026, round: 1 }, { id: "2026-2", year: 2026, round: 2 }, { id: "2026-3", year: 2026, round: 3 },
    { id: "2025-1", year: 2025, round: 1 }, { id: "2025-2", year: 2025, round: 2 }, { id: "2025-3", year: 2025, round: 3 }
  ].map(function (x) { x.name = examNameOf(x.year, x.round); x.active = true; return x; });
  function examNameOf(year, round) { return year + "年度 第" + round + "回 共通テスト模試"; }

  /* -----------------------------------------------------------
   * 日付
   * ----------------------------------------------------------- */
  var WEEK = "日月火水木金土";
  var MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parse(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 ? d : null; // 2月30日 などは無効
  }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function isISO(s) { return !!parse(s); }
  function isMonth(s) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || "")); }
  function addDays(s, n) { var d = parse(s); if (!d) return ""; d.setDate(d.getDate() + n); return iso(d); }
  // from から to まで（両方の日をふくむ）の日数。to が前なら 0 以下
  function daysBetween(from, to) {
    var a = parse(from), b = parse(to);
    if (!a || !b) return 0;
    return Math.round((b - a) / 86400000) + 1;
  }
  function wd(d) { return "（" + WEEK.charAt(d.getDay()) + "）"; }
  function fmtDate(s, f) {
    var d = parse(s);
    if (!d) return "";
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    switch (f) {
      case "md": return m + "/" + day;
      case "jmd": return m + "月" + day + "日";
      case "jmdw": return m + "月" + day + "日" + wd(d);
      case "ymd": return y + "年" + m + "月" + day + "日";
      case "ymdw": return y + "年" + m + "月" + day + "日" + wd(d);
      case "dot": return y + "." + pad(m) + "." + pad(day);
      case "d": return String(day);
      case "m": return String(m);
      case "mon": return MON[m - 1];
      case "w": return WEEK.charAt(d.getDay());
      case "iso": return iso(d);
      default: return m + "/" + day + wd(d); // mdw
    }
  }
  function monthLabel(ym) {
    if (!isMonth(ym)) return "";
    return Number(ym.slice(5)) + "月";
  }
  // 今日（日本時間の日付）。確認用に ?today=2026-12-20 のように日付を指定することもできます
  function todayJST() {
    var t = new Date(Date.now() + 9 * 3600000); // 日本時間（UTC+9。夏時間はありません）
    return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate());
  }
  function today() {
    var m = /[?&]today=(\d{4}-\d{2}-\d{2})\b/.exec(location.search);
    if (m && isISO(m[1])) return m[1];
    return todayJST();
  }

  /* -----------------------------------------------------------
   * 1. 設定データの読み込み・整理
   * ----------------------------------------------------------- */
  function str(v) { return v == null ? "" : String(v).trim(); }
  function weekdayOf(v) { var n = Number(v); return isFinite(n) && n >= 0 && n <= 6 && Math.round(n) === n ? n : -1; }
  function normRecurring(r, i) {
    if (!r || typeof r !== "object") return null;
    var out = {
      id: str(r.id) || "rec-" + i,
      type: TYPES[r.type] ? r.type : "battle",
      title: str(r.title),
      short: str(r.short),
      memo: str(r.memo),
      weekday: weekdayOf(r.weekday),
      start: isISO(r.start) ? str(r.start) : "",
      end: isISO(r.end) ? str(r.end) : "",
      handout: !!r.handout,
      changes: []
    };
    var seen = {};
    (Array.isArray(r.changes) ? r.changes : []).forEach(function (c) {
      if (!c || !isISO(c.date) || seen[c.date]) return;
      seen[c.date] = true;
      var ch = { date: str(c.date) };
      if (c.cancel) ch.cancel = true;
      else if (isISO(c.to) && c.to !== c.date) ch.to = str(c.to);
      if (str(c.note)) ch.note = str(c.note);
      if (ch.cancel || ch.to || ch.note) out.changes.push(ch);
    });
    out.changes.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }
  function normCountdown(c) {
    var src = c && typeof c === "object" ? c : DEFAULT_COUNTDOWN;
    var ms = (Array.isArray(src.milestones) ? src.milestones : []).map(Number)
      .filter(function (n) { return isFinite(n) && n >= 1 && n <= 365 && Math.round(n) === n; });
    ms = ms.filter(function (n, i) { return ms.indexOf(n) === i; }).sort(function (a, b) { return b - a; });
    return {
      target: str(src.target) || "closing",
      title: str(src.title) || DEFAULT_COUNTDOWN.title,
      sub: str(src.sub),
      milestones: ms,
      topFrom: isISO(src.topFrom) ? str(src.topFrom) : ""
    };
  }
  // 模試マスター：id・正式な名前・年度・回・使う／使わない
  function intOr(v, def) { var n = Number(v); return isFinite(n) && Math.round(n) === n ? n : def; }
  function normExams(list) {
    var src = Array.isArray(list) ? list : DEFAULT_EXAMS;
    var out = [], seen = {};
    src.forEach(function (x, i) {
      if (!x || typeof x !== "object") return;
      var year = intOr(x.year, 0), round = intOr(x.round, 0);
      var id = str(x.id).replace(/[^\w-]/g, "") || (year && round ? year + "-" + round : "exam-" + (i + 1));
      if (seen[id]) id = id + "-" + (i + 1);
      seen[id] = true;
      out.push({ id: id, name: str(x.name) || (year && round ? examNameOf(year, round) : ""), year: year, round: round, active: x.active !== false });
    });
    return out;
  }
  function normalize(src) {
    var d = src && typeof src === "object" ? src : {};
    var cal = d.calendar || {};
    var out = {
      format: FORMAT,
      version: 2,
      updated: isISO(d.updated) ? d.updated : "",
      calendar: { start: isMonth(cal.start) ? cal.start : "2026-12", end: isMonth(cal.end) ? cal.end : "2027-03" },
      numbers: {},
      events: [],
      recurring: [],
      countdown: normCountdown(d.countdown),
      exams: normExams(d.exams)
    };
    var nums = d.numbers || {};
    Object.keys(NUMBERS).forEach(function (k) {
      var n = Number(nums[k]);
      out.numbers[k] = isFinite(n) && n >= NUMBERS[k].min ? Math.round(n) : NUMBERS[k].def;
    });
    (Array.isArray(d.events) ? d.events : []).forEach(function (e, i) {
      if (!e || typeof e !== "object") return;
      if (LEGACY.indexOf(str(e.id)) >= 0) return;
      var ev = {
        id: str(e.id) || "ev-" + i,
        type: TYPES[e.type] && !TYPES[e.type].recurring ? e.type : "other",
        title: str(e.title),
        short: str(e.short),
        sub: str(e.sub),
        memo: str(e.memo),
        start: isISO(e.start) ? str(e.start) : "",
        end: isISO(e.end) ? str(e.end) : "",
        time: str(e.time),
        month: isMonth(e.month) ? e.month : "",
        label: str(e.label),
        tbd: !!e.tbd,
        important: !!e.important,
        handout: !!e.handout,
        exam: str(e.exam) // 共通テスト模試（Life is Tech）の配信で使う模試（模試マスターの id）。未設定は ""
      };
      if (ev.type !== "mock") ev.exam = "";
      if (ev.end && ev.start && ev.end < ev.start) ev.end = "";
      if (ev.end === ev.start) ev.end = "";
      if (ev.start) { ev.month = ""; ev.tbd = false; }
      out.events.push(ev);
    });
    sortEvents(out.events);
    (Array.isArray(d.recurring) ? d.recurring : []).forEach(function (r, i) {
      var n = normRecurring(r, i);
      if (n) out.recurring.push(n);
    });
    return out;
  }
  function sortKey(ev) {
    if (ev.start) return ev.start;
    if (ev.month) return ev.month + "-99"; // 月だけの予定は、その月の日付のある予定のあと
    return "9999";
  }
  function sortEvents(list) {
    list.sort(function (a, b) { return sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0; });
    return list;
  }

  var published = window.SCHEDULE_DATA ? normalize(window.SCHEDULE_DATA) : null;
  var isPreview = /[?&]preview=1\b/.test(location.search);
  var draftInfo = readDraft();
  var usingDraft = !!(isPreview && draftInfo);
  var data = usingDraft ? draftInfo.data : (published || normalize({}));

  function readDraft() {
    try {
      var raw = window.localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !obj.data) return null;
      var src = obj.data;
      // 定期イベント・カウントダウン・模試マスターがない古い下書きは、公開中のデータで補う
      if (published && !Array.isArray(src.recurring)) src.recurring = published.recurring;
      if (published && (!src.countdown || typeof src.countdown !== "object")) src.countdown = published.countdown;
      if (published && !Array.isArray(src.exams)) src.exams = published.exams;
      return { data: normalize(src), savedAt: str(obj.savedAt), basedOn: str(obj.basedOn) };
    } catch (e) { return null; }
  }

  /* -----------------------------------------------------------
   * 2. 予定の取り出し・計算
   * ----------------------------------------------------------- */
  function get(id) {
    for (var i = 0; i < data.events.length; i++) if (data.events[i].id === id) return data.events[i];
    return null;
  }
  function endOf(ev) { return ev.end || ev.start; }
  function deadline() { var e = get("drill"); return e ? e.start : ""; }
  function total() { return data.numbers.drillTotal; }
  // from の日から目標期限までに、1日に解く問題数（残りの問題数 rest を省略すると全問）
  function perDay(from, rest) {
    var days = daysBetween(from, deadline());
    var n = rest == null ? total() : rest;
    return days > 0 && n > 0 ? Math.ceil(n / days) : 0;
  }
  function perDayOf(id) { var e = get(id); return e && e.start ? perDay(e.start) : 0; }

  /* -----------------------------------------------------------
   * 3. 定期イベント（毎週の予定）
   * ----------------------------------------------------------- */
  // 曜日・はじまり・おわりから作った、もとの日付の一覧
  function baseDates(r) {
    var out = [];
    if (!r || r.weekday < 0 || !isISO(r.start) || !isISO(r.end) || r.end < r.start) return out;
    var d = parse(r.start);
    d.setDate(d.getDate() + (r.weekday - d.getDay() + 7) % 7);
    var end = parse(r.end);
    while (d <= end && out.length < 120) { out.push(iso(d)); d.setDate(d.getDate() + 7); }
    return out;
  }
  // 日ごとの変更（中止・日付の変更）をあてはめた一覧（中止の日もふくむ）
  function occurrences(r) {
    var map = {};
    (r.changes || []).forEach(function (c) { map[c.date] = c; });
    return baseDates(r).map(function (b) {
      var c = map[b] || {};
      return { base: b, date: c.cancel ? "" : (c.to || b), cancel: !!c.cancel, moved: !!(c.to && !c.cancel), note: c.note || "" };
    });
  }
  function getRecurring(id) {
    for (var i = 0; i < data.recurring.length; i++) if (data.recurring[i].id === id) return data.recurring[i];
    return null;
  }
  // カレンダーで使う形（ふつうの予定と同じ形。中止の日は入れない）
  function recurringEvents() {
    var out = [];
    data.recurring.forEach(function (r) {
      occurrences(r).forEach(function (o) {
        if (o.cancel) return;
        out.push({
          id: r.id + "@" + o.base, rid: r.id, recurring: true, type: r.type,
          title: r.title, short: r.short, sub: "", memo: r.memo,
          start: o.date, end: "", time: "", month: "", label: "", tbd: false, important: false, handout: false,
          base: o.base, moved: o.moved, note: o.note
        });
      });
    });
    return sortEvents(out);
  }
  function allEvents() { return sortEvents(data.events.concat(recurringEvents())); }
  // from の日（ふくむ）より後で、いちばん近い日（中止の日はとばす）
  function nextOccurrence(id, from) {
    var r = getRecurring(id);
    if (!r) return "";
    var list = occurrences(r).filter(function (o) { return !o.cancel && o.date >= from; })
      .map(function (o) { return o.date; }).sort();
    return list[0] || "";
  }
  function weeklyText(r) { return r && r.weekday >= 0 ? "毎週" + WEEK.charAt(r.weekday) + "曜日" : ""; }

  /* -----------------------------------------------------------
   * 3-2. 共通テスト模試（Life is Tech）の配信と模試マスター
   *   ・配信＝種類が「共通テスト模試（Life is Tech）」の予定（配信日〜受験期限）。配信順序は配信日の順に自動で決まります
   *   ・それぞれの配信に、模試マスターの模試（正式な名前）を割り当てます（未設定のままでもOK）
   *   ・このサイトの設定で、Life is Tech Lesson の模試が自動で配信されることはありません（配信は教員が行います）
   * ----------------------------------------------------------- */
  function exams() { return data.exams; }
  function getExam(id, list) {
    var src = list || data.exams;
    for (var i = 0; i < src.length; i++) if (src[i].id === id) return src[i];
    return null;
  }
  // 配信の一覧（配信日の順。{ id, no, ev, exam }）
  function deliveries(d) {
    var src = d || data;
    return src.events.filter(function (e) { return e.type === "mock" && isISO(e.start); })
      .slice().sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; })
      .map(function (e, i) { return { id: e.id, no: i + 1, ev: e, exam: e.exam ? getExam(e.exam, src.exams) : null }; });
  }
  function delivery(id) { return deliveries().filter(function (x) { return x.id === id; })[0] || null; }
  // 配信の状況（日本時間の日付 d で判定）：before＝配信予定／open＝配信期間中／closed＝期限終了
  //   受験期限の日は、日本時間 23:59 まで受験期間です
  function deliveryStatus(ev, d) {
    d = d || today();
    if (!ev || !isISO(ev.start)) return "none";
    if (d < ev.start) return "before";
    if (d <= endOf(ev)) return "open";
    return "closed";
  }
  var STATUS_LABEL = { none: "日程未定", before: "配信予定", open: "配信期間中", closed: "期限終了" };

  /* -----------------------------------------------------------
   * 4. カウントダウン（NEXT STAGE!!）
   * ----------------------------------------------------------- */
  function countdownInfo() {
    var cd = data.countdown || normCountdown(null);
    var ev = get(cd.target);
    var target = ev && ev.start ? ev.start : "";
    return {
      title: cd.title, sub: cd.sub, topFrom: cd.topFrom, target: target, event: ev,
      milestones: target ? cd.milestones.map(function (n) { return { left: n, date: addDays(target, -n) }; }) : []
    };
  }
  // その日から基準の日までの残り日数（基準の日の前日＝1、当日＝0、過ぎたら -1 以下）
  function daysLeft(d, target) {
    var t = target || countdownInfo().target;
    if (!isISO(d) || !isISO(t)) return null;
    return daysBetween(d, t) - 1;
  }
  // カレンダーに出す節目（その日が節目なら { left, date }。基準の日は left: 0）
  function milestoneOn(d) {
    var info = countdownInfo();
    if (!info.target) return null;
    if (d === info.target) return { left: 0, date: d };
    for (var i = 0; i < info.milestones.length; i++) if (info.milestones[i].date === d) return info.milestones[i];
    return null;
  }

  function fmtEvent(ev, f, part) {
    if (!ev) return "";
    var s = part === "end" ? endOf(ev) : ev.start;
    var e = endOf(ev);
    f = f || "when";
    switch (f) {
      case "title": return ev.title;
      case "short": return ev.short || ev.title;
      case "sub": return ev.sub;
      case "time": return ev.time;
      // 月だけの予定は「2月」、日にちが決まった予定は「2/6・7」
      case "label": return ev.label || monthLabel(ev.month) || (ev.start ? pair(ev, "pair-md") : "");
      case "days": return ev.start ? String(daysBetween(ev.start, e)) : "";
      case "range": return ev.start ? fmtDate(ev.start, "mdw") + (ev.end ? "〜" + fmtDate(ev.end, "mdw") : "") : "";
      case "range-md": return ev.start ? fmtDate(ev.start, "md") + (ev.end ? " 〜 " + fmtDate(ev.end, "md") : "") : "";
      case "range-jmdw": return ev.start ? fmtDate(ev.start, "jmdw") + (ev.end ? "〜" + fmtDate(ev.end, "jmdw") : "") : "";
      case "flow": return ev.start ? fmtDate(ev.start, "md") + "配信→" + fmtDate(e, "md") + "まで" : "";
      case "pair": case "pair-md": case "pair-jmdw": case "pair-ymdw":
        return pair(ev, f);
      case "when": return when(ev);
      default: return s ? fmtDate(s, f) : "";
    }
  }
  // 2日間の予定：2/6（土）・7（日）（3日以上の期間は「〜」でつなぐ）
  function pair(ev, f) {
    if (!ev.start) return "";
    if (ev.end && daysBetween(ev.start, ev.end) > 2) {
      var b0 = f === "pair-md" ? "md" : f === "pair-jmdw" ? "jmdw" : f === "pair-ymdw" ? "ymdw" : "mdw";
      return fmtDate(ev.start, b0) + "〜" + fmtDate(ev.end, b0);
    }
    var base = f === "pair-md" ? "md" : f === "pair-jmdw" ? "jmdw" : f === "pair-ymdw" ? "ymdw" : "mdw";
    var text = fmtDate(ev.start, base);
    if (!ev.end) return text;
    var a = parse(ev.start), b = parse(ev.end);
    var same = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    var second;
    if (base === "md") second = same ? String(b.getDate()) : fmtDate(ev.end, "md");
    else if (base === "mdw") second = same ? b.getDate() + wd(b) : fmtDate(ev.end, "mdw");
    else second = same ? b.getDate() + "日" + wd(b) : fmtDate(ev.end, "jmdw");
    return text + "・" + second;
  }
  // ふつうの日にちの書き方
  function when(ev) {
    if (!ev.start) {
      var lb = ev.label || monthLabel(ev.month);
      return lb + (ev.tbd ? "（日程未定）" : "");
    }
    var text;
    if (!ev.end) text = fmtDate(ev.start, "mdw");
    else if (daysBetween(ev.start, ev.end) === 2) text = pair(ev, "pair");
    else text = fmtDate(ev.start, "mdw") + "〜" + fmtDate(ev.end, "mdw");
    return text + (ev.time ? " " + ev.time : "");
  }

  /* -----------------------------------------------------------
   * 5. ページの文字へのあてはめ
   * ----------------------------------------------------------- */
  var RE = /\{([A-Za-z0-9_-]+)(?:\.(start|end))?(?::([^}]+))?\}/g;
  function resolve(name, part, f) {
    if (name === "num") return data.numbers[f] != null ? String(data.numbers[f]) : "";
    if (name === "perday") return String(perDayOf(f) || "");
    if (name === "days") { var e = get(f); var n = e && e.start ? daysBetween(e.start, deadline()) : 0; return n > 0 ? String(n) : ""; }
    if (name === "gap") {
      var ids = String(f || "").split("|");
      var a = perDayOf(ids[0]), b = perDayOf(ids[1]);
      return a && b ? String(a - b) : "";
    }
    if (name === "weekly") return weeklyText(getRecurring(f));
    return fmtEvent(get(name), f, part);
  }
  // 置きかえられない部分があれば null（HTMLの文字のまま）
  function tpl(text) {
    var ok = true;
    var out = String(text).replace(RE, function (all, name, part, f) {
      var v = resolve(name, part, f);
      if (!v) { ok = false; return all; }
      return v;
    });
    return ok ? out : null;
  }

  // 「始める日で、こんなに変わる」のグラフ（data-bar-from="予定のid または 日付" data-bar-offset="-1"）
  function bindBars(root) {
    var all = Array.prototype.slice.call(root.querySelectorAll("[data-bar-from]"));
    all.forEach(function (row) {
      var from = row.getAttribute("data-bar-from");
      var ev = get(from);
      var date = ev ? ev.start : from;
      var off = Number(row.getAttribute("data-bar-offset")) || 0;
      if (off) date = addDays(date, off);
      var days = daysBetween(date, deadline());
      if (!isISO(date) || days < 1) return;
      var val = Math.ceil(total() / days);
      var put = function (sel, v) { var el = row.querySelector(sel); if (el) el.textContent = v; };
      put("[data-bar-date]", fmtDate(date, "md"));
      put("[data-bar-days]", days + "日");
      put("[data-bar-val]", String(val));
      // 棒の長さ：1日で全問の行は100%、それ以外は見やすい倍率（最大76%）
      var track = row.querySelector(".bars__track");
      if (track) track.style.setProperty("--w", (days <= 1 ? 100 : Math.min(76, val / total() * 175.4)).toFixed(1) + "%");
    });
  }

  function bind(root) {
    root = root || document;
    Array.prototype.forEach.call(root.querySelectorAll("[data-tpl]"), function (el) {
      var t = tpl(el.getAttribute("data-tpl"));
      if (t != null) el.textContent = t;
    });
    Array.prototype.forEach.call(root.querySelectorAll("[data-title-tpl]"), function (el) {
      var t = tpl(el.getAttribute("data-title-tpl"));
      if (t != null) el.setAttribute("data-title", t);
    });
    bindBars(root);
  }

  // プレビュー中の表示（印刷はされません）
  function previewBar() {
    if (!isPreview) return;
    var bar = document.createElement("p");
    bar.className = "plan-preview";
    bar.setAttribute("role", "status");
    bar.textContent = usingDraft
      ? "プレビュー：教員メニューで編集中の日程です（まだ公開されていません）"
      : "プレビュー：編集中の下書きがないため、公開中の日程を表示しています";
    document.body.appendChild(bar);
  }

  /* -----------------------------------------------------------
   * 教員メニュー（SCHEDULE MANAGEMENT）で使う道具
   * ----------------------------------------------------------- */
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  // 書き出し用（空の項目は省く）
  function compact(d) {
    var src = normalize(d);
    src.events = src.events.map(function (e) {
      var o = { id: e.id, type: e.type, title: e.title, short: e.short, sub: e.sub, memo: e.memo };
      if (e.start) { o.start = e.start; if (e.end) o.end = e.end; }
      else { o.month = e.month; if (e.label) o.label = e.label; if (e.tbd) o.tbd = true; }
      if (e.time) o.time = e.time;
      if (e.important) o.important = true;
      if (e.handout) o.handout = true;
      if (e.type === "mock") o.exam = e.exam || "";
      return o;
    });
    // 定期イベントの「変更」は、今の曜日・期間で作られる日のものだけを残す
    src.recurring = src.recurring.map(function (r) {
      var dates = baseDates(r);
      var o = { id: r.id, type: r.type, title: r.title, short: r.short, memo: r.memo, weekday: r.weekday, start: r.start, end: r.end };
      if (r.handout) o.handout = true;
      o.changes = r.changes.filter(function (c) { return dates.indexOf(c.date) >= 0; });
      return o;
    });
    return src;
  }
  function toJSON(d) { return JSON.stringify(compact(d), null, 2); }
  function toJS(d) {
    return [
      "/* =============================================================",
      " * T-DX Lab｜情報Ⅰ START UP  学習スケジュールの設定データ",
      " * -------------------------------------------------------------",
      " * 学習カレンダー・学年集会スライド・配付資料の「日程」と「問題数」、",
      " * 毎週の定期イベント（BATTLEランキング公開日）、修了式までのカウントダウン、",
      " * 共通テスト模試の模試マスター（exams）と配信（種類 mock の予定）は、",
      " * すべてこのファイルのデータから表示されます。",
      " *",
      " * ■ 変更のしかた（JavaScript を直接書きかえる必要はありません）",
      " *   1. 教員メニュー（TEACHER MENU）の「SCHEDULE MANAGEMENT」（模試は「EXAM MASTER」）で編集",
      " *   2. 「公開用ファイルを書き出す」で schedule-data.js を保存",
      " *   3. このファイル（js/schedule-data.js）を、保存したファイルで置き換える",
      " *   4. 配付資料のPDFを作り直して、サイトを公開し直す",
      " *",
      " * ※ 手で直すときは、\"（ダブルクォート）や ,（カンマ）を消さないように注意してください。",
      " * ============================================================= */",
      "window.SCHEDULE_DATA =",
      toJSON(d) + ";",
      ""
    ].join("\n");
  }
  // 読み込み：schedule-data.js でも JSON でもOK
  function fromText(text) {
    text = String(text || "");
    var a = text.indexOf("{"), b = text.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("設定データが見つかりません。");
    var obj = JSON.parse(text.slice(a, b + 1));
    if (!obj || !Array.isArray(obj.events)) throw new Error("予定（events）が見つかりません。");
    if (obj.format && obj.format !== FORMAT) throw new Error("このサイトの設定データではありません。");
    return normalize(obj);
  }
  // まちがいのチェック（教員メニューで書き出す前に使う）
  //   id が "rec:○○" のものは定期イベント、"countdown" はカウントダウンの設定
  function validate(d) {
    var errs = [];
    function add(id, msg) { errs.push({ id: id || "", msg: msg }); }
    var nums = d.numbers || {};
    Object.keys(NUMBERS).forEach(function (k) {
      var n = Number(nums[k]);
      if (!isFinite(n) || n < NUMBERS[k].min || Math.round(n) !== n) add("", NUMBERS[k].label + "は " + NUMBERS[k].min + " 以上の整数で入力してください。");
    });
    var cal = d.calendar || {};
    if (!isMonth(cal.start) || !isMonth(cal.end) || cal.start > cal.end) add("", "カレンダーで表示する月（はじめ・おわり）を確認してください。");
    var seen = {};
    (d.events || []).forEach(function (e) {
      var name = "「" + (e.title || "名前のない予定") + "」";
      if (!e.title) add(e.id, "予定の名前を入力してください。");
      if (seen[e.id]) add(e.id, name + "の番号（id）が重なっています。");
      seen[e.id] = true;
      if (e.start || !e.month) {
        if (!isISO(e.start)) add(e.id, name + "の日付を入力してください。");
        if (e.end && !isISO(e.end)) add(e.id, name + "の終わりの日を確認してください。");
        if (isISO(e.start) && isISO(e.end) && e.end < e.start) add(e.id, name + "の終わりの日が、はじまりの日より前になっています。");
        if (e.type === "mock" && !isISO(e.end)) add(e.id, name + "の受験期限を入力してください。");
      } else if (!isMonth(e.month)) {
        add(e.id, name + "の月を入力してください。");
      }
    });
    ["assembly", "winter", "drill"].forEach(function (id) {
      var e = (d.events || []).filter(function (x) { return x.id === id; })[0];
      if (!e || !isISO(e.start)) add(id, "「" + (e ? e.title : id) + "」の日付は、1日あたりの問題数の計算に使うので必ず入力してください。");
    });
    // 定期イベント
    (d.recurring || []).forEach(function (r) {
      var id = "rec:" + r.id;
      var name = "定期イベント「" + (r.title || "名前のない定期イベント") + "」";
      if (!r.title) add(id, "定期イベントの名前を入力してください。");
      if (weekdayOf(r.weekday) < 0) add(id, name + "の曜日を選んでください。");
      if (!isISO(r.start)) add(id, name + "のはじまりの日を入力してください。");
      if (!isISO(r.end)) add(id, name + "のおわりの日を入力してください。");
      if (isISO(r.start) && isISO(r.end) && r.end < r.start) add(id, name + "のおわりの日が、はじまりの日より前になっています。");
      var rr = normRecurring(r, 0);
      if (rr && isISO(rr.start) && isISO(rr.end) && rr.weekday >= 0) {
        var dates = baseDates(rr);
        if (!dates.length) add(id, name + "の期間に、その曜日の日がありません。");
        var used = {};
        occurrences(rr).forEach(function (o) {
          if (o.cancel) return;
          if (used[o.date]) add(id, name + "の " + fmtDate(o.date, "mdw") + " が2回になっています（日付の変更を確認してください）。");
          used[o.date] = true;
        });
      }
      (r.changes || []).forEach(function (c) {
        if (c && !c.cancel && c.to !== undefined && c.to !== "" && !isISO(c.to)) add(id, name + "の " + fmtDate(c.date, "mdw") + " の変更後の日付を確認してください。");
      });
    });
    // 模試マスター・配信への割り当て（id が "exam:○○" は模試マスター、配信の予定は予定の id）
    var ex = Array.isArray(d.exams) ? d.exams : [];
    var exIds = {}, exNames = {};
    ex.forEach(function (x) {
      var id = "exam:" + x.id;
      if (!str(x.name)) add(id, "模試マスターの正式な名前を入力してください。");
      if (exIds[x.id]) add(id, "模試マスターの番号（id）「" + x.id + "」が重なっています。");
      exIds[x.id] = x;
      var nm = str(x.name);
      if (nm && exNames[nm]) add(id, "模試マスターに同じ名前の模試が2つあります（" + nm + "）。");
      exNames[nm] = true;
      var y = Number(x.year), r = Number(x.round);
      if (!(y >= 2000 && y <= 2100 && Math.round(y) === y)) add(id, "「" + (nm || x.id) + "」の年度を4けたの数字で入力してください。");
      if (!(r >= 1 && r <= 20 && Math.round(r) === r)) add(id, "「" + (nm || x.id) + "」の模試回を1以上の数字で入力してください。");
    });
    var usedExam = {};
    (d.events || []).forEach(function (e) {
      if (e.type !== "mock" || !str(e.exam)) return;
      var x = exIds[e.exam];
      var name = "「" + (e.title || "名前のない予定") + "」";
      if (!x) add(e.id, name + "に割り当てた模試が、模試マスターにありません。");
      else if (x.active === false) add(e.id, name + "に割り当てた「" + x.name + "」は「使用しない」になっています。");
      if (usedExam[e.exam]) add(e.id, "同じ模試（" + (x ? x.name : e.exam) + "）が2つの配信に割り当てられています。");
      usedExam[e.exam] = true;
    });
    // カウントダウン
    var cd = d.countdown;
    if (cd) {
      var t = (d.events || []).filter(function (x) { return x.id === cd.target; })[0];
      if (!t || !isISO(t.start)) add("countdown", "カウントダウンの基準にする予定を選んでください（日付が決まっている予定）。");
      var bad = (Array.isArray(cd.milestones) ? cd.milestones : []).some(function (n) { n = Number(n); return !isFinite(n) || n < 1 || n > 365 || Math.round(n) !== n; });
      if (bad) add("countdown", "カウントダウンの節目（残り日数）は、1〜365 の整数をカンマで区切って入力してください。");
      if (cd.topFrom && !isISO(cd.topFrom)) add("countdown", "カウントダウンをトップのお知らせに出しはじめる日を確認してください。");
      if (!str(cd.title)) add("countdown", "カウントダウンの見出しを入力してください。");
    }
    return errs;
  }

  /* -----------------------------------------------------------
   * 公開
   * ----------------------------------------------------------- */
  var api = {
    DRAFT_KEY: DRAFT_KEY,
    TYPES: TYPES,
    CORE: CORE,
    CORE_TYPES: CORE_TYPES,
    LEGACY: LEGACY,
    NUMBERS: NUMBERS,
    WEEK: WEEK,
    data: data,
    published: published,
    isPreview: isPreview,
    usingDraft: usingDraft,
    readDraft: readDraft,
    // 日付
    parse: parse, iso: iso, isISO: isISO, isMonth: isMonth, addDays: addDays,
    daysBetween: daysBetween, fmtDate: fmtDate, monthLabel: monthLabel, today: today, todayJST: todayJST,
    // 予定
    get: get, endOf: endOf, events: function () { return data.events; },
    num: function (k) { return data.numbers[k]; },
    deadline: deadline, total: total, perDay: perDay, perDayOf: perDayOf,
    fmtEvent: fmtEvent, when: when, tpl: tpl, bind: bind,
    // 定期イベント・カウントダウン
    recurring: function () { return data.recurring; }, getRecurring: getRecurring,
    baseDates: baseDates, occurrences: occurrences, recurringEvents: recurringEvents, allEvents: allEvents,
    nextOccurrence: nextOccurrence, weeklyText: weeklyText,
    countdown: countdownInfo, daysLeft: daysLeft, milestoneOn: milestoneOn,
    // 共通テスト模試の配信・模試マスター
    exams: exams, getExam: getExam, deliveries: deliveries, delivery: delivery,
    deliveryStatus: deliveryStatus, STATUS_LABEL: STATUS_LABEL, examNameOf: examNameOf, DEFAULT_EXAMS: DEFAULT_EXAMS,
    // 教員メニュー
    sortEvents: sortEvents, normalize: normalize, normRecurring: normRecurring, normCountdown: normCountdown, normExams: normExams, clone: clone,
    toJSON: toJSON, toJS: toJS, fromText: fromText, validate: validate
  };
  window.TDX_PLAN = api;

  // 以前の書き方（SITE_CONFIG.plan）で使っているプログラム向け
  C.plan = {
    assemblyDate: (get("assembly") || {}).start || "",
    winterStart: (get("winter") || {}).start || "",
    drillDeadline: deadline(),
    drillTotal: data.numbers.drillTotal,
    jissenTotal: data.numbers.jissenTotal,
    diagnosticTotal: data.numbers.diagnosticTotal,
    mockCount: data.numbers.mockCount
  };

  // main.js が縁取り文字（.pop-text）を準備する前に、文字をあてはめる
  function init() { bind(document); previewBar(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
