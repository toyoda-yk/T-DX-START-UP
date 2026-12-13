/* =============================================================
 * T-DX Lab｜情報Ⅰ START UP  result-check.js
 * RESULT CHECK（共通テスト模試 学習成果）の表示と、共通の計算
 * -------------------------------------------------------------
 * 1. 公開用データ（js/exam-results.js の window.EXAM_RESULTS）の読み込み・チェック
 * 2. 少人数の結果を非表示にする（suppress）
 *    ・受験者が minCount 人（config.exam.minCount・初期値 5）より少ないクラス・学年は、平均点・大問別を出さない
 *    ・非表示のクラスの受験者の合計が minCount 人より少ないと、学年の平均点との差から逆算できるので、
 *      受験者のいちばん少ないクラスから順に、合計が minCount 人以上になるまで追加で非表示にする
 *    ・前に公開した結果から受験者が少しだけ（minCount 人より少なく）変わったクラスは、書き出すときに非表示にする
 *      （2回の平均点の差から、あとから受けた人の得点が分かってしまうため）。このときは学年も非表示
 * 3. 生徒用ページ（pages/result-check.html の [data-rc-root]）・BATTLE の入口（[data-rc-hub]）の表示
 *    ・配信日が来た配信だけを表示（配信前の配信は「次回の模試」に日程だけ）。結果がないときは「準備中」
 *    ・平均点は受験した人だけで計算した値（未受験の人を0点として入れない）。順位は付けない
 *    ・全回の推移：結果のない回は「未実施／未登録」として、0点の点を描かない
 * 4. ローカル教員ツール・掲示用PDF（_teacher-local）と共通の道具（window.TDX_RESULT）
 * ※ 個人のデータは扱いません。クラスごと・学年全体の集計だけです。
 * ※ アドレスに ?exam-preview=1 が付いているときは、ローカル教員ツールから送られた集計（未公開）を表示します。
 * ============================================================= */
(function () {
  "use strict";

  var C = window.SITE_CONFIG || {};
  var EX = C.exam || {};
  var MSG = EX.messages || {};
  var FORMAT = "tdx-startup-exam-results";
  var DEFAULT_Q = [{ label: "第1問", full: 20 }, { label: "第2問", full: 30 }, { label: "第3問", full: 25 }, { label: "第4問", full: 25 }];
  var MIN_DEFAULT = Number(EX.minCount) >= 1 ? Math.round(Number(EX.minCount)) : 5;

  /* -----------------------------------------------------------
   * 小さな道具
   * ----------------------------------------------------------- */
  function str(v) { return v == null ? "" : String(v).trim(); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function num(v) { if (v === null || v === "" || v === undefined) return null; var n = Number(v); return isFinite(n) ? n : null; }
  function int(v) { var n = num(v); return n != null && n >= 0 && Math.round(n) === n ? n : null; }
  function r1(x) { return Math.round(x * 10) / 10; }
  function f1(x) { return r1(x).toFixed(1); }
  function isISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
  function rate(taken, enrolled) { return taken != null && enrolled > 0 ? taken / enrolled * 100 : null; }
  var WEEK = "日月火水木金土";
  function md(iso) { if (!isISO(iso)) return ""; var a = iso.split("-"); return Number(a[1]) + "/" + Number(a[2]); }
  function mdw(iso) {
    if (!isISO(iso)) return "";
    var a = iso.split("-"), d = new Date(+a[0], +a[1] - 1, +a[2]);
    return Number(a[1]) + "/" + Number(a[2]) + "（" + WEEK.charAt(d.getDay()) + "）";
  }
  function ymd(iso) { if (!isISO(iso)) return ""; var a = iso.split("-"); return a[0] + "年" + Number(a[1]) + "月" + Number(a[2]) + "日"; }
  function noLabel(no) { return no ? "第" + no + "回" : ""; }

  /* -----------------------------------------------------------
   * 1. データの形をそろえる
   * ----------------------------------------------------------- */
  function normQuestions(list) {
    var src = Array.isArray(list) && list.length ? list : (Array.isArray(EX.questions) && EX.questions.length ? EX.questions : DEFAULT_Q);
    return src.slice(0, 10).map(function (q, i) {
      var full = num(q && q.full);
      return { label: str(q && q.label) || "第" + (i + 1) + "問", full: full > 0 ? full : null };
    });
  }
  function normQ(arr, n) {
    if (!Array.isArray(arr) || arr.length !== n) return null;
    var out = arr.map(num);
    return out.some(function (v) { return v == null || v < 0; }) ? null : out.map(r1);
  }
  function normClass(c, nq, full) {
    if (!c || typeof c !== "object") return null;
    var name = str(c.name).slice(0, 20);
    var enrolled = int(c.enrolled);
    if (!name || !(enrolled > 0)) return null;
    var loaded = c.loaded !== false;
    var taken = loaded ? int(c.taken) : null;
    if (taken != null && taken > enrolled) taken = null;
    var avg = loaded && taken > 0 ? num(c.avg) : null;
    if (avg != null && (avg < 0 || (full && avg > full))) avg = null;
    var basis = int(c.basis);
    return {
      name: name, enrolled: enrolled, loaded: loaded && taken != null, taken: taken,
      avg: avg == null || c.hidden ? null : r1(avg), q: avg == null || c.hidden ? null : normQ(c.q, nq), hidden: !!c.hidden,
      // diffHidden … 前に公開した結果との差（人数が少しだけ変わった）で非表示にしたしるし（学年も非表示にする）
      diffHidden: !!(c.hidden && c.diffHidden),
      // basis … 生徒の画面にこのクラスの平均点が最後に出たときの受験人数（次の公開で、差から逆算されないかを調べるのに使う）
      basis: basis != null && basis <= enrolled ? basis : null
    };
  }
  function normResult(r) {
    if (!r || typeof r !== "object") return null;
    var delivery = str(r.delivery).replace(/[^\w-]/g, "");
    if (!delivery) return null;
    var questions = normQuestions(r.questions);
    var full = num(r.full) > 0 ? num(r.full) : 100;
    var classes = (Array.isArray(r.classes) ? r.classes : []).map(function (c) { return normClass(c, questions.length, full); }).filter(Boolean);
    var g = r.grade || {};
    var loadedCls = classes.filter(function (c) { return c.loaded; });
    var gEnrolled = loadedCls.reduce(function (s, c) { return s + c.enrolled; }, 0);
    var gTaken = loadedCls.reduce(function (s, c) { return s + c.taken; }, 0);
    var gAvg = gTaken > 0 && !g.hidden ? num(g.avg) : null;
    if (gAvg != null && (gAvg < 0 || gAvg > full)) gAvg = null;
    var gBasis = int(g.basis);
    return {
      delivery: delivery,
      no: int(r.no) || null,
      exam: str(r.exam),
      examName: str(r.examName).slice(0, 60),
      start: isISO(r.start) ? r.start : "",
      end: isISO(r.end) ? r.end : "",
      asOf: /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(str(r.asOf)) ? str(r.asOf) : "",
      date: isISO(r.date) ? r.date : "",
      full: full,
      questions: questions,
      complete: classes.length > 0 && classes.every(function (c) { return c.loaded; }),
      classes: classes,
      grade: {
        enrolled: gEnrolled, taken: gTaken, loadedClasses: loadedCls.length,
        avg: gAvg == null ? null : r1(gAvg), q: gAvg == null ? null : normQ(g.q, questions.length), hidden: !!g.hidden,
        basis: gBasis != null && gBasis <= gEnrolled ? gBasis : null
      }
    };
  }
  function normData(obj) {
    var d = obj && typeof obj === "object" && (!obj.format || obj.format === FORMAT) ? obj : {};
    var min = int(d.minCount);
    var list = (Array.isArray(d.results) ? d.results : []).map(normResult).filter(Boolean);
    var by = {};
    list.forEach(function (r) { by[r.delivery] = r; }); // 同じ配信が2つあれば、あとのものを使う
    list = Object.keys(by).map(function (k) { return by[k]; });
    list.sort(function (a, b) { return (a.start || "9") < (b.start || "9") ? -1 : (a.start || "9") > (b.start || "9") ? 1 : 0; });
    var out = { format: FORMAT, version: 1, updated: isISO(d.updated) ? d.updated : "", minCount: min >= 1 ? min : MIN_DEFAULT, results: [] };
    out.results = list.map(function (r) { return suppress(r, out.minCount); });
    return out;
  }

  /* -----------------------------------------------------------
   * 2. 少人数の結果を非表示にする
   * ----------------------------------------------------------- */
  //   ・書き出すときにすでに非表示にしたもの（hidden: true）は、そのまま非表示
  //     （例：前に公開した結果から受験者が少しだけ増えて、差から新しく受けた人の得点が分かってしまうとき）
  function suppress(r, min) {
    min = min >= 1 ? min : MIN_DEFAULT;
    var x = JSON.parse(JSON.stringify(r));
    function hide(o) { o.hidden = true; o.avg = null; o.q = null; }
    var preHidden = false;
    x.classes.forEach(function (c) {
      // 前に公開した結果との差で非表示にしたクラス（diffHidden）があるときだけ、学年も非表示
      // ※ 少人数や、学年との差を防ぐために一緒に非表示にしたクラスでは、学年は非表示にしない（何度読み直しても同じ結果になるように）
      if (c.hidden && c.diffHidden) preHidden = true;
      if (c.hidden || (c.loaded && c.taken > 0 && c.taken < min)) hide(c); else { c.hidden = false; c.diffHidden = false; }
    });
    // 人数以外の理由で非表示にしたクラスがあるときは、学年の平均点から逆算できないよう、学年も非表示
    if (x.grade.hidden || preHidden) hide(x.grade);
    else if (!(x.grade.taken >= min)) { if (x.grade.taken > 0) hide(x.grade); else { x.grade.avg = null; x.grade.q = null; } }
    // 学年の平均点との差から、非表示のクラスの結果を逆算できないようにする
    if (!x.grade.hidden && x.grade.avg != null) {
      var sumHidden = function () { return x.classes.reduce(function (s, c) { return s + (c.hidden ? c.taken : 0); }, 0); };
      var guard = 0;
      while (sumHidden() > 0 && sumHidden() < min && guard++ < 50) {
        var open = x.classes.filter(function (c) { return !c.hidden && c.loaded && c.taken > 0; })
          .sort(function (a, b) { return a.taken - b.taken; });
        if (!open.length) { hide(x.grade); break; }
        hide(open[0]);
      }
      // 見えているクラスが1つもなく、非表示のクラスが1つだけのときも、学年＝そのクラスになるので学年も非表示
      var shown = x.classes.filter(function (c) { return !c.hidden && c.loaded && c.taken > 0; });
      var hiddenCls = x.classes.filter(function (c) { return c.hidden; });
      if (!shown.length && hiddenCls.length === 1) hide(x.grade);
    }
    return x;
  }

  /* -----------------------------------------------------------
   * 3. グラフ（SVG）… 白黒でも見分けられるよう、線の種類と点の形も変える
   * ----------------------------------------------------------- */
  var SERIES = [
    { color: "#EE3445", dash: "", mark: "square" },
    { color: "#2F95F2", dash: "9 5", mark: "triangle" },
    { color: "#FF9A1F", dash: "2 5", mark: "diamond" },
    { color: "#2DBE5C", dash: "12 4 3 4", mark: "ring" },
    { color: "#A77BF3", dash: "16 6", mark: "cross" },
    { color: "#E2367F", dash: "4 3", mark: "square" },
    { color: "#1FA6CC", dash: "10 3 2 3 2 3", mark: "triangle" },
    { color: "#8A6A00", dash: "6 6", mark: "diamond" },
    { color: "#6B3FC4", dash: "1 4", mark: "ring" }
  ];
  var GRADE_STYLE = { color: "#14298D", dash: "", mark: "circle", width: 5 };
  function seriesStyle(i) { return SERIES[i % SERIES.length]; }
  function markSVG(kind, x, y, s, color) {
    var c = ' stroke="#14298D" stroke-width="2"';
    switch (kind) {
      case "square": return '<rect x="' + (x - s) + '" y="' + (y - s) + '" width="' + (2 * s) + '" height="' + (2 * s) + '" fill="' + color + '"' + c + "/>";
      case "triangle": return '<path d="M' + x + " " + (y - s * 1.2) + "L" + (x + s * 1.15) + " " + (y + s * .9) + "L" + (x - s * 1.15) + " " + (y + s * .9) + 'Z" fill="' + color + '"' + c + "/>";
      case "diamond": return '<path d="M' + x + " " + (y - s * 1.3) + "L" + (x + s * 1.3) + " " + y + "L" + x + " " + (y + s * 1.3) + "L" + (x - s * 1.3) + " " + y + 'Z" fill="' + color + '"' + c + "/>";
      case "ring": return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="#fff" stroke="' + color + '" stroke-width="3"/>';
      case "cross": return '<path d="M' + (x - s) + " " + (y - s) + "L" + (x + s) + " " + (y + s) + "M" + (x + s) + " " + (y - s) + "L" + (x - s) + " " + (y + s) + '" stroke="' + color + '" stroke-width="3.5" stroke-linecap="round"/>';
      default: return '<circle cx="' + x + '" cy="' + y + '" r="' + s + '" fill="' + color + '"' + c + "/>";
    }
  }
  // labels：横軸の名前（例：第1回）、notes：結果のない回の説明（例：未登録）、series：[{ name, values:[数 or null], style }]
  function trendSVG(opt) {
    var W = opt.width || 960, H = opt.height || 300;
    var L = 62, R = 44, T = 18, B = 58;
    var max = opt.max || 100, unit = opt.unit || "";
    var n = opt.labels.length;
    var x = function (i) { return n <= 1 ? (L + W - R) / 2 : L + (W - L - R) * i / (n - 1); };
    var y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var s = '<svg class="rc-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opt.title || "推移のグラフ") + '">';
    for (var k = 0; k <= 4; k++) {
      var v = max * k / 4, yy = y(v);
      s += '<line x1="' + L + '" y1="' + yy + '" x2="' + (W - R) + '" y2="' + yy + '" stroke="#C3CBEA" stroke-width="1.5"' + (k ? ' stroke-dasharray="4 4"' : "") + "/>";
      s += '<text x="' + (L - 8) + '" y="' + (yy + 5) + '" text-anchor="end" font-size="14" font-weight="800" fill="#3B4A9C">' + (Math.round(v * 10) / 10) + unit + "</text>";
    }
    opt.labels.forEach(function (lb, i) {
      s += '<text x="' + x(i) + '" y="' + (H - B + 24) + '" text-anchor="middle" font-size="15" font-weight="900" fill="#14298D">' + esc(lb) + "</text>";
      if (opt.notes && opt.notes[i]) s += '<text x="' + x(i) + '" y="' + (H - B + 44) + '" text-anchor="middle" font-size="12.5" font-weight="800" fill="#6B6F86">' + esc(opt.notes[i]) + "</text>";
    });
    opt.series.forEach(function (sr) {
      var st = sr.style || GRADE_STYLE;
      var d = "", pen = false;
      sr.values.forEach(function (v, i) {
        if (v == null) { pen = false; return; }
        d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(Math.min(max, v)).toFixed(1);
        pen = true;
      });
      if (d) s += '<path d="' + d + '" fill="none" stroke="' + st.color + '" stroke-width="' + (st.width || 3.5) + '" stroke-linejoin="round" stroke-linecap="round"' + (st.dash ? ' stroke-dasharray="' + st.dash + '"' : "") + "/>";
      sr.values.forEach(function (v, i) {
        if (v == null) return;
        s += markSVG(st.mark, x(i), y(Math.min(max, v)), st.width ? 7 : 6, st.color);
      });
    });
    return s + "</svg>";
  }
  function legendHTML(series) {
    return '<ul class="rc-legend">' + series.map(function (sr) {
      var st = sr.style || GRADE_STYLE;
      return '<li><svg viewBox="0 0 54 20" aria-hidden="true"><path d="M3 10H51" stroke="' + st.color + '" stroke-width="' + (st.width || 3.5) + '"' + (st.dash ? ' stroke-dasharray="' + st.dash + '"' : "") + "/>" + markSVG(st.mark, 27, 10, 5.5, st.color) + "</svg>" + esc(sr.name) + "</li>";
    }).join("") + "</ul>";
  }

  /* -----------------------------------------------------------
   * 4. 生徒用ページの部品
   * ----------------------------------------------------------- */
  var P = null;
  function plan() { return P || (P = window.TDX_PLAN || null); }
  function deliveryInfo(id) { var p = plan(); return p ? p.delivery(id) : null; }
  function examTitle(r, dv) {
    var name = r && r.examName ? r.examName : (dv && dv.exam ? dv.exam.name : "");
    return name;
  }
  function avgText(o, full) {
    if (o.hidden) return '<span class="rc-hide">非表示<small>受験者が少ないため</small></span>';
    if (o.avg == null) return '<span class="rc-none">未集計</span>';
    return "<b>" + f1(o.avg) + "</b><small>点 / " + full + "点</small>";
  }
  function bar(pctVal, cls) {
    var w = pctVal == null ? 0 : Math.max(0, Math.min(100, pctVal));
    return '<span class="rc-bar ' + (cls || "") + '"><span style="width:' + w.toFixed(1) + '%"></span></span>';
  }
  function boardHTML(r) {
    var g = r.grade;
    var rt = rate(g.taken, g.enrolled);
    return '<div class="rc-board">' +
      '<div class="rc-stat c-cyan"><p class="rc-stat__label">学年の受験率</p><p class="rc-stat__val"><b>' + (rt == null ? "—" : f1(rt)) + "</b><small>%</small></p>" +
        '<p class="rc-stat__sub">受験 ' + g.taken + "人 / " + g.enrolled + "人" + (r.complete ? "" : "（集計済みのクラス）") + "</p></div>" +
      '<div class="rc-stat c-yellow"><p class="rc-stat__label">学年の平均点</p><p class="rc-stat__val">' + avgText(g, r.full) + "</p>" +
        '<p class="rc-stat__sub">受験した人の平均（未受験の人はふくめません）</p></div>' +
      '<div class="rc-stat c-green"><p class="rc-stat__label">受験者数</p><p class="rc-stat__val"><b>' + g.taken + "</b><small>人</small></p>" +
        '<p class="rc-stat__sub">' + (r.date ? ymd(r.date) + " 集計" : "") + "</p></div>" +
      "</div>";
  }
  function classesHTML(r) {
    return '<div class="rc-classes" role="table" aria-label="クラス別の受験率・平均点">' +
      '<div class="rc-row rc-row--head" role="row"><span role="columnheader">クラス</span><span role="columnheader">受験率</span><span role="columnheader">平均点</span></div>' +
      r.classes.map(function (c) {
        if (!c.loaded) {
          return '<div class="rc-row" role="row"><span class="rc-row__name" role="cell">' + esc(c.name) + '</span><span role="cell" class="rc-none">集計中</span><span role="cell" class="rc-none">集計中</span></div>';
        }
        var rt = rate(c.taken, c.enrolled);
        return '<div class="rc-row" role="row">' +
          '<span class="rc-row__name" role="cell">' + esc(c.name) + "</span>" +
          '<span class="rc-row__cell" role="cell"><span class="rc-row__num"><b>' + f1(rt) + "</b>%<small>（" + c.taken + "/" + c.enrolled + "人）</small></span>" + bar(rt, "rc-bar--rate") + "</span>" +
          '<span class="rc-row__cell" role="cell"><span class="rc-row__num">' + avgText(c, r.full) + "</span>" + bar(c.avg == null ? null : c.avg / r.full * 100, "rc-bar--avg") + "</span>" +
          "</div>";
      }).join("") + "</div>" +
      '<p class="rc-note">クラスは組の順に並べています（順位は付けていません）。</p>';
  }
  function questionsHTML(r) {
    var g = r.grade;
    return '<ul class="rc-qs">' + r.questions.map(function (q, i) {
      var v = g.q ? g.q[i] : null;
      var p = v != null && q.full ? v / q.full * 100 : null;
      return '<li class="rc-q">' +
        '<p class="rc-q__label">' + esc(q.label) + (q.full ? "<small>（" + q.full + "点満点）</small>" : "") + "</p>" +
        '<p class="rc-q__val">' + (g.hidden ? '<span class="rc-hide">非表示</span>' : p == null ? '<span class="rc-none">未集計</span>' : "<b>" + f1(p) + "</b>%<small>（平均 " + f1(v) + "点）</small>") + "</p>" +
        bar(p, "rc-bar--q") + "</li>";
    }).join("") + "</ul>" +
    '<p class="rc-note">得点率 ＝ 大問の平均点 ÷ 大問の配点 × 100（学年全体・受験した人だけ）</p>';
  }

  // 全回の推移（結果がある回が2回以上のとき）
  function trendData(results, dvList) {
    var cols = (dvList && dvList.length ? dvList : results.map(function (r) { return { id: r.delivery, no: r.no }; }));
    var by = {};
    results.forEach(function (r) { by[r.delivery] = r; });
    var labels = [], notes = [], rows = [];
    cols.forEach(function (dv) {
      var r = by[dv.id] || null;
      labels.push(noLabel(dv.no || (r && r.no)));
      var p = plan();
      var st = p && dv.ev ? p.deliveryStatus(dv.ev) : "";
      notes.push(r ? "" : st === "before" ? "未実施" : "未登録");
      rows.push(r);
    });
    var names = [];
    rows.forEach(function (r) { if (r) r.classes.forEach(function (c) { if (names.indexOf(c.name) < 0) names.push(c.name); }); });
    return { labels: labels, notes: notes, rows: rows, classNames: names };
  }
  function trendHTML(results) {
    var p = plan();
    var dv = p ? p.deliveries() : [];
    // 推移に出す回：結果がある回と、すでに配信が始まった回（結果がなければ「未登録」）
    dv = dv.filter(function (d) { return results.some(function (r) { return r.delivery === d.id; }) || (p && p.deliveryStatus(d.ev) !== "before"); });
    var withData = results.filter(function (r) { return dv.some(function (d) { return d.id === r.delivery; }) || !p; });
    if (withData.length < 2) return "";
    var t = trendData(results, dv);
    var gradeAvg = { name: "学年全体", values: t.rows.map(function (r) { return r && r.grade.avg != null ? r.grade.avg / r.full * 100 : null; }), style: GRADE_STYLE };
    var classAvg = t.classNames.map(function (nm, i) {
      return { name: nm, style: seriesStyle(i), values: t.rows.map(function (r) {
        var c = r && r.classes.filter(function (x) { return x.name === nm; })[0];
        return c && c.avg != null ? c.avg / r.full * 100 : null;
      }) };
    });
    var gradeRate = { name: "学年全体", style: GRADE_STYLE, values: t.rows.map(function (r) { return r ? rate(r.grade.taken, r.grade.enrolled) : null; }) };
    var classRate = t.classNames.map(function (nm, i) {
      return { name: nm, style: seriesStyle(i), values: t.rows.map(function (r) {
        var c = r && r.classes.filter(function (x) { return x.name === nm; })[0];
        return c && c.loaded ? rate(c.taken, c.enrolled) : null;
      }) };
    });
    var qs = (t.rows.filter(Boolean)[0] || {}).questions || DEFAULT_Q;
    var qSeries = qs.map(function (q, i) {
      return { name: q.label, style: seriesStyle(i), values: t.rows.map(function (r) {
        if (!r || !r.grade.q || !r.questions[i] || !r.questions[i].full) return null;
        return r.grade.q[i] / r.questions[i].full * 100;
      }) };
    });
    var avgSeries = [gradeAvg].concat(classAvg), rateSeries = [gradeRate].concat(classRate);
    return '<div class="rc-trend">' +
      '<div class="rc-trend__box"><h3 class="rc-trend__title">平均点の推移<small>（得点率％）</small></h3>' + trendSVG({ labels: t.labels, notes: t.notes, series: avgSeries, unit: "%", title: "学年・クラス別の平均点（得点率）の推移" }) + legendHTML(avgSeries) + "</div>" +
      '<div class="rc-trend__box"><h3 class="rc-trend__title">受験率の推移</h3>' + trendSVG({ labels: t.labels, notes: t.notes, series: rateSeries, unit: "%", title: "学年・クラス別の受験率の推移" }) + legendHTML(rateSeries) + "</div>" +
      '<div class="rc-trend__box"><h3 class="rc-trend__title">大問別得点率の推移<small>（学年全体）</small></h3>' + trendSVG({ labels: t.labels, notes: t.notes, series: qSeries, unit: "%", title: "大問別得点率の推移" }) + legendHTML(qSeries) + "</div>" +
      '<ul class="rc-trend__names">' + t.rows.map(function (r, i) { return r ? "<li><b>" + esc(t.labels[i]) + "</b>" + esc(r.examName || "") + "</li>" : ""; }).join("") + "</ul>" +
      '<p class="rc-note rc-note--warn">模試ごとに問題の難しさや受験した人がちがうため、平均点の変化だけで学力が伸びた・下がったとは言えません。大問ごとの得点率と、自分の解き直しで確認しよう。</p>' +
      "</div>";
  }

  function nextHTML() {
    var p = plan();
    if (!p) return "";
    var list = p.deliveries().filter(function (d) { return p.deliveryStatus(d.ev) !== "closed"; });
    if (!list.length) return "";
    var d = list[0], st = p.deliveryStatus(d.ev);
    return '<div class="rc-next">' +
      '<p class="rc-next__tag">' + (st === "open" ? "NOW!" : "NEXT!") + "</p>" +
      '<div class="rc-next__body"><p class="rc-next__title">' + (st === "open" ? "配信中の共通テスト模試" : "次回の共通テスト模試") + "<b>" + noLabel(d.no) + "</b>" + (d.exam ? "<small>" + esc(d.exam.name) + "</small>" : "") + "</p>" +
      '<p class="rc-next__when"><span>配信</span><b>' + esc(mdw(d.ev.start)) + '</b><span class="rc-next__arrow" aria-hidden="true">▶</span><span>受験期限</span><b>' + esc(mdw(d.ev.end || d.ev.start)) + "</b>まで</p>" +
      '<p class="rc-next__note">受験は「AIドリル・共通テスト模試」から。受験期限の日の 23:59 までに受けよう。</p></div></div>';
  }

  function adviceHTML() {
    return '<div class="rc-advice">' +
      '<p class="rc-advice__tag">LEVEL UP!</p>' +
      '<p class="rc-advice__main">' + esc(MSG.advice || "模試は受けて終わりではありません。自分の弱点を確認して、次の学習につなげよう！") + "</p>" +
      '<ol class="rc-advice__steps">' +
        "<li><b>結果を確認</b>Life is Tech Lesson の画面で、自分の得点・大問ごとの結果を見る</li>" +
        "<li><b>弱点を発見</b>まちがえた問題・時間がかかった問題をチェック</li>" +
        "<li><b>AIドリルで練習</b>苦手なところを練習して、必要ならレッスンで学び直す</li>" +
        "<li><b>次の模試で確認</b>次の模試で、できるようになったか確かめる</li>" +
      "</ol></div>";
  }

  // 1つの配信のパネル
  function panelHTML(dv, r) {
    var p = plan();
    var st = p && dv && dv.ev ? p.deliveryStatus(dv.ev) : "closed";
    var title = examTitle(r, dv);
    var head = '<div class="rc-panel__head"><p class="rc-panel__no">' + noLabel((dv && dv.no) || (r && r.no)) + "</p>" +
      '<div><p class="rc-panel__name">' + (title ? esc(title) : "共通テスト模試") + "</p>" +
      '<p class="rc-panel__when">配信 ' + esc(mdw((dv && dv.ev.start) || (r && r.start))) + " ▶ 受験期限 " + esc(mdw((dv && (dv.ev.end || dv.ev.start)) || (r && r.end))) + "</p></div>" +
      (r && r.date ? '<p class="rc-panel__date"><span>集計日</span>' + esc(ymd(r.date)) + (r.asOf ? "<small>" + esc(r.asOf.slice(11)) + " 時点</small>" : "") + "</p>" : "") +
      "</div>";
    if (!r) {
      var msg = st === "open"
        ? "ただいま配信中！ 受験期限は <b>" + esc(mdw(dv.ev.end || dv.ev.start)) + "</b>（23:59 まで）。期限までに受けよう！"
        : "結果は集計中です。登録されしだい、ここで発表します。";
      return '<div class="rc-panel">' + head + '<div class="rc-wait"><p class="rc-wait__tag">' + (st === "open" ? "NOW ON AIR" : "COMING SOON") + "</p><p>" + msg + "</p></div></div>";
    }
    return '<div class="rc-panel">' + head +
      (r.complete ? "" : '<p class="rc-note rc-note--warn">まだ集計していないクラスがあります。学年の数字は、集計済みのクラスだけの値です。</p>') +
      boardHTML(r) +
      '<h3 class="rc-h"><span>CLASS</span>クラス別の受験率・平均点</h3>' + classesHTML(r) +
      '<h3 class="rc-h"><span>QUESTION</span>大問別の得点率</h3>' + questionsHTML(r) +
      "</div>";
  }

  /* -----------------------------------------------------------
   * 5. ページの表示
   * ----------------------------------------------------------- */
  var published = normData(window.EXAM_RESULTS);
  var state = { data: published, sel: "" };

  function visibleDeliveries(data) {
    var p = plan();
    var list = p ? p.deliveries() : [];
    var out = list.filter(function (d) { return data.results.some(function (r) { return r.delivery === d.id; }) || p.deliveryStatus(d.ev) !== "before"; });
    // 日程から消えた配信の結果も、公開用データにあれば出す
    data.results.forEach(function (r) {
      if (!out.some(function (d) { return d.id === r.delivery; })) out.push({ id: r.delivery, no: r.no, ev: { start: r.start, end: r.end }, exam: null, orphan: true });
    });
    return out;
  }
  function resultOf(data, id) { return data.results.filter(function (r) { return r.delivery === id; })[0] || null; }

  function renderPage(root) {
    var data = state.data;
    var dvs = visibleDeliveries(data);
    var html = "";
    if (!dvs.length) {
      html = '<section class="section rc-sec"><div class="section__inner"><div class="rc-empty">' +
        '<p class="rc-empty__tag">READY?</p><h2 class="rc-empty__title"><span class="pop-text pop-text--yellow" data-text="RESULT CHECK">RESULT CHECK</span></h2>' +
        "<p>共通テスト模試の結果は、配信・集計のあとにここで発表します。</p></div>" + nextHTML() + "</div></section>";
      root.innerHTML = html;
      return;
    }
    if (!state.sel || !dvs.some(function (d) { return d.id === state.sel; })) {
      var withRes = dvs.filter(function (d) { return resultOf(data, d.id); });
      state.sel = (withRes.length ? withRes[withRes.length - 1] : dvs[dvs.length - 1]).id;
    }
    var tabs = '<div class="rc-tabs" role="tablist" aria-label="模試の回">' + dvs.map(function (d) {
      var r = resultOf(data, d.id);
      var name = (r && r.examName) || (d.exam && d.exam.name) || "";
      return '<button type="button" class="rc-tab' + (d.id === state.sel ? " is-on" : "") + '" role="tab" aria-selected="' + (d.id === state.sel) + '" data-rc-tab="' + esc(d.id) + '">' +
        "<b>" + noLabel(d.no || (r && r.no)) + "</b>" + (name ? "<small>" + esc(name) + "</small>" : "") +
        '<span class="rc-tab__st">' + (r ? "結果あり" : (plan() && d.ev && plan().deliveryStatus(d.ev) === "open" ? "配信中" : "集計中")) + "</span></button>";
    }).join("") + "</div>";
    var sel = dvs.filter(function (d) { return d.id === state.sel; })[0];
    html = '<section class="section rc-sec" aria-labelledby="rc-result-title"><div class="section__inner">' +
      '<header class="bt-head c-cyan"><p class="bt-head__tag">RESULT</p><h2 id="rc-result-title" class="bt-head__title">共通テスト模試の結果</h2>' +
      '<p class="bt-head__desc">見たい回を選んでね。配信が始まった回が、ここに増えていきます。</p></header>' +
      tabs + panelHTML(sel, resultOf(data, state.sel)) + "</div></section>";
    var trend = trendHTML(data.results);
    if (trend) {
      html += '<section class="section rc-sec rc-sec--trend" aria-labelledby="rc-trend-title"><div class="section__inner">' +
        '<header class="bt-head c-green"><p class="bt-head__tag">LEVEL UP REPORT</p><h2 id="rc-trend-title" class="bt-head__title">これまでの結果の推移</h2></header>' +
        trend + "</div></section>";
    }
    html += '<section class="section rc-sec rc-sec--next"><div class="section__inner">' + nextHTML() + adviceHTML() + "</div></section>";
    root.innerHTML = html;
  }

  function applyMessages() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-config-exam]"), function (el) {
      var t = MSG[el.getAttribute("data-config-exam")];
      if (t) el.textContent = t;
    });
  }
  function applyHub(data) {
    var els = document.querySelectorAll("[data-rc-hub]");
    if (!els.length) return;
    var last = data.results[data.results.length - 1];
    var text = last
      ? "最新：" + noLabel(last.no) + (last.examName ? "（" + last.examName + "）" : "") + " の結果を発表中" + (last.date ? "（" + md(last.date) + " 集計）" : "")
      : "結果は登録されしだい発表します";
    Array.prototype.forEach.call(els, function (el) { el.textContent = text; });
  }
  function previewBar(text) {
    var bar = document.createElement("p");
    bar.className = "plan-preview";
    bar.setAttribute("role", "status");
    bar.textContent = text;
    document.body.appendChild(bar);
  }

  function init() {
    applyMessages();
    var root = document.querySelector("[data-rc-root]");
    applyHub(state.data);
    if (!root) return;
    root.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[data-rc-tab]") : null;
      if (!t) return;
      state.sel = t.getAttribute("data-rc-tab");
      renderPage(root);
      var tab = root.querySelector('[data-rc-tab="' + state.sel + '"]');
      if (tab) tab.focus();
    });
    // ローカル教員ツールからのプレビュー（未公開の集計を受け取って表示。保存はしません）
    if (/[?&]exam-preview=1\b/.test(location.search)) {
      previewBar("プレビュー：ローカル教員ツールで集計中のデータです（まだ公開されていません）");
      window.addEventListener("message", function (e) {
        var m = e.data;
        if (!m || m.type !== "tdx-exam-preview" || !m.data) return;
        state.data = normData(m.data);
        if (m.select) state.sel = String(m.select);
        renderPage(root);
      });
      try { (window.parent !== window ? window.parent : window.opener).postMessage({ type: "tdx-exam-preview-ready" }, "*"); } catch (err) { /* 何もしない */ }
    }
    renderPage(root);
  }

  window.TDX_RESULT = {
    FORMAT: FORMAT,
    MIN_DEFAULT: MIN_DEFAULT,
    published: published,
    normData: normData,
    normResult: normResult,
    normQuestions: normQuestions,
    suppress: suppress,
    rate: rate,
    r1: r1, f1: f1, md: md, mdw: mdw, ymd: ymd, noLabel: noLabel, esc: esc,
    trendSVG: trendSVG, legendHTML: legendHTML, seriesStyle: seriesStyle, GRADE_STYLE: GRADE_STYLE, trendData: trendData,
    messages: MSG
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
