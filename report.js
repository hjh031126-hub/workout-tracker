// 통계 / 대시보드 / 부위 통계 / 비교 / 주간·월간 리포트 / 성장 요약 / 맞춤 피드백
var REPORT = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function shell() {
    $("#tab-report").innerHTML =
      '<div class="card"><h2>대시보드</h2><div id="dash"></div></div>' +
      '<div class="card"><h2>기간 요약 (주간 / 월간)</h2><div id="period"></div></div>' +
      '<div class="card"><h2>부위별 운동량 (최근 30일)</h2><div id="parts"></div></div>' +
      '<div class="card"><h2>이전 기록 비교</h2><select id="c-name"></select><div id="compare" style="margin-top:10px"></div></div>' +
      '<div class="card"><h2>리포트</h2><div class="row">' +
      '<select id="rep-type"><option value="week">주간</option><option value="month">월간</option></select>' +
      '<button class="btn" id="rep-show">리포트 보기</button>' +
      '<button class="btn sub" id="rep-dl">HTML 다운로드</button></div><div id="rep-body" style="margin-top:12px"></div></div>' +
      '<div class="card"><h2>성장 요약 / 맞춤 피드백</h2><div id="summary"></div></div>';
    $("#c-name").addEventListener("change", renderCompare);
    $("#rep-show").onclick = renderReport;
    $("#rep-dl").onclick = downloadReport;
  }

  function rangeOf(type) {
    var today = W.todayStr();
    if (type === "week") return { from: W.addDays(today, -6), to: today, prevFrom: W.addDays(today, -13), prevTo: W.addDays(today, -7) };
    var ms = today.slice(0, 8) + "01", pe = W.addDays(ms, -1), ps = pe.slice(0, 8) + "01";
    return { from: ms, to: today, prevFrom: ps, prevTo: pe };
  }

  function summarize(from, to) {
    var list = W.db.records.filter(function (r) { return r.date >= from && r.date <= to; });
    var days = {};
    list.forEach(function (r) { days[r.date] = true; });
    var parts = {};
    list.forEach(function (r) { parts[r.part] = (parts[r.part] || 0) + W.workSets(r).length; });
    return {
      sessions: Object.keys(days).length,
      exercises: list.length,
      volume: list.reduce(function (a, r) { return a + W.recVolume(r); }, 0),
      minutes: list.reduce(function (a, r) { return a + W.recDurationMin(r); }, 0),
      parts: parts, list: list
    };
  }

  function periodHtml(type) {
    var rg = rangeOf(type), cur = summarize(rg.from, rg.to), prev = summarize(rg.prevFrom, rg.prevTo);
    return '<div class="stat-cards">' +
      '<div class="stat"><div class="muted">운동 일수</div><div class="v">' + cur.sessions + "일</div><div>이전 대비 " + W.pctHtml(cur.sessions, prev.sessions) + "</div></div>" +
      '<div class="stat"><div class="muted">총 운동 시간</div><div class="v">' + cur.minutes + "분</div><div class=\"muted\">평균 " + (cur.sessions ? Math.round(cur.minutes / cur.sessions) : 0) + "분/일</div></div>" +
      '<div class="stat"><div class="muted">총 볼륨</div><div class="v">' + W.fmt(cur.volume) + "kg</div><div>이전 대비 " + W.pctHtml(cur.volume, prev.volume) + "</div></div>" +
      '<div class="stat"><div class="muted">운동 종목 수(세션)</div><div class="v">' + cur.exercises + "</div><div class=\"muted\">이전 " + prev.exercises + "</div></div></div>";
  }

  function renderDash() {
    var today = W.todayStr(), list = W.sessionsOn(today);
    var recent = W.db.records.slice().sort(function (a, b) { return b.id - a.id; }).slice(0, 3);
    var sum = list.reduce(function (a, r) { return a + W.recVolume(r); }, 0);
    var week = rangeOf("week"), wk = summarize(week.from, week.to);
    var goalW = W.db.goals.weeklySessions;
    var goalHtml = goalW ? "목표 " + wk.sessions + "/" + goalW + "일 (" + Math.min(100, Math.round(wk.sessions / goalW * 100)) + "%)" : "목표 미설정";
    $("#dash").innerHTML = '<div class="stat-cards">' +
      '<div class="stat"><div class="muted">오늘 볼륨</div><div class="v">' + W.fmt(sum) + "kg</div><div class=\"muted\">" + list.length + "종목</div></div>" +
      '<div class="stat"><div class="muted">이번 주 운동</div><div class="v">' + wk.sessions + "일</div><div class=\"muted\">" + goalHtml + "</div></div></div>" +
      "<h3>최근 운동 기록</h3>" + (recent.length ? recent.map(REC.recordCard).join("") : '<p class="muted">기록 없음</p>');
  }

  function renderPeriod() {
    $("#period").innerHTML = "<h3>이번 주 (최근 7일) vs 직전 7일</h3>" + periodHtml("week") +
      "<h3>이번 달 vs 지난 달</h3>" + periodHtml("month");
  }

  function renderParts() {
    var cut = W.addDays(W.todayStr(), -29), counts = {};
    W.db.records.filter(function (r) { return r.date >= cut; }).forEach(function (r) {
      counts[r.part] = (counts[r.part] || 0) + W.workSets(r).length;
    });
    var parts = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    $("#parts").innerHTML = parts.length
      ? "<table><tr><th>부위</th><th>본 세트 수</th></tr>" + parts.map(function (p) { return "<tr><td>" + p + "</td><td>" + counts[p] + "</td></tr>"; }).join("") + "</table>"
      : '<p class="muted">최근 30일 기록이 없습니다.</p>';
  }

  function renderCompare() {
    var names = {};
    W.db.records.forEach(function (r) { names[r.name] = true; });
    var cur0 = $("#c-name").value;
    $("#c-name").innerHTML = Object.keys(names).sort().map(function (n) { return "<option" + (n === cur0 ? " selected" : "") + ">" + W.esc(n) + "</option>"; }).join("");
    var recs = W.recordsOfName($("#c-name").value);
    if (recs.length < 2) { $("#compare").innerHTML = '<p class="muted">같은 종목 기록이 2회 이상 필요합니다.</p>'; return; }
    var c = recs[recs.length - 1], p = recs[recs.length - 2];
    function row(label, a, b, u) {
      var d = a - b;
      return "<tr><td>" + label + "</td><td>" + W.fmt(b) + u + "</td><td>" + W.fmt(a) + u + " (" + (d >= 0 ? "+" : "") + W.fmt(d) + u + ")</td></tr>";
    }
    $("#compare").innerHTML = "<table><tr><th>항목</th><th>이전 (" + p.date + ")</th><th>이번 (" + c.date + ")</th></tr>" +
      row("최고 중량", W.recMaxWeight(c), W.recMaxWeight(p), "kg") +
      row("최대 반복", W.recMaxReps(c), W.recMaxReps(p), "회") +
      row("본 세트 수", W.workSets(c).length, W.workSets(p).length, "세트") +
      row("총 볼륨", W.recVolume(c), W.recVolume(p), "kg") + "</table>" +
      "<p>볼륨 변화율: " + W.pctHtml(W.recVolume(c), W.recVolume(p)) + "</p>";
  }

  // 종목별 성장 요약 + 맞춤 피드백
  function summaryHtml() {
    var names = {};
    W.db.records.forEach(function (r) { names[r.name] = true; });
    var growth = [], stale = [], counts = {}, partCount = {};
    Object.keys(names).forEach(function (n) {
      var recs = W.recordsOfName(n).filter(function (r) { return W.workSets(r).length; });
      counts[n] = recs.length;
      if (recs.length >= 2) {
        var first = W.recBest1RM(recs[0]), last = W.recBest1RM(recs[recs.length - 1]);
        growth.push({ n: n, d: last - first, p: W.pct(last, first) });
      }
      if (recs.length >= 5) {
        var prev = recs.slice(0, -4).reduce(function (b, r) { return Math.max(b, W.recBest1RM(r)); }, 0);
        var rec4 = recs.slice(-4).reduce(function (b, r) { return Math.max(b, W.recBest1RM(r)); }, 0);
        if (rec4 <= prev) stale.push(n);
      }
    });
    W.db.records.forEach(function (r) { partCount[r.part] = (partCount[r.part] || 0) + 1; });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
    growth.sort(function (a, b) { return b.d - a.d; });
    var untrained = W.PARTS.filter(function (p) { return !partCount[p]; });
    var lowFreq = W.PARTS.filter(function (p) { return partCount[p] && partCount[p] < 3; });
    var tips = [];
    if (untrained.length) tips.push("최근 기록이 없는 부위: " + untrained.join(", "));
    if (lowFreq.length) tips.push("운동 빈도가 낮은 부위: " + lowFreq.join(", "));
    if (stale.length) tips.push("장기간 정체된 종목: " + stale.join(", ") + " (중량/반복 방식을 바꿔 보세요)");
    var wk = summarize(rangeOf("week").from, rangeOf("week").to), pw = summarize(rangeOf("week").prevFrom, rangeOf("week").prevTo);
    if (pw.volume && wk.volume > pw.volume * 1.3) tips.push("이번 주 볼륨이 직전 주보다 30% 이상 급증했습니다. 회복에 유의하세요.");
    if (pw.volume && wk.volume < pw.volume * 0.7) tips.push("이번 주 볼륨이 직전 주보다 30% 이상 감소했습니다.");
    var goal = W.db.goals.goalNote ? "<p>목표: " + W.esc(W.db.goals.goalNote) + "</p>" : "";
    return "<p>가장 많이 수행한 종목: <b>" + (top ? W.esc(top) + " (" + counts[top] + "회)" : "-") + "</b></p>" +
      "<p>가장 크게 성장한 종목(추정 1RM): <b>" + (growth.length ? W.esc(growth[0].n) + " (" + (growth[0].d >= 0 ? "+" : "") + W.fmt(growth[0].d) + "kg)" : "-") + "</b></p>" +
      (goal) + (tips.length ? "<h3>맞춤 피드백</h3><ul>" + tips.map(function (t) { return "<li>" + W.esc(t) + "</li>"; }).join("") + "</ul>" : '<p class="muted">특이 사항이 없습니다.</p>');
  }

  function renderSummary() { $("#summary").innerHTML = summaryHtml(); }

  function reportHtml(type) {
    var rg = rangeOf(type), cur = summarize(rg.from, rg.to);
    var pr = W.db.prLog.filter(function (p) { return p.date >= rg.from && p.date <= rg.to; });
    var parts = Object.keys(cur.parts).map(function (p) { return "<tr><td>" + p + "</td><td>" + cur.parts[p] + "</td></tr>"; }).join("");
    return "<h3>" + (type === "week" ? "주간" : "월간") + " 운동 리포트 (" + rg.from + " ~ " + rg.to + ")</h3>" +
      periodHtml(type) +
      "<h3>부위별 본 세트 수</h3><table><tr><th>부위</th><th>세트</th></tr>" + (parts || '<tr><td colspan="2">기록 없음</td></tr>') + "</table>" +
      "<h3>신기록 갱신 " + pr.length + "건</h3>" +
      (pr.length ? "<ul>" + pr.map(function (p) { return "<li>" + p.date + " " + W.esc(p.name) + " " + p.type + " " + W.fmt(p.value) + "</li>"; }).join("") + "</ul>" : "") +
      "<h3>맞춤 피드백</h3>" + summaryHtml();
  }

  function renderReport() { $("#rep-body").innerHTML = reportHtml($("#rep-type").value); }

  function downloadReport() {
    var type = $("#rep-type").value;
    var html = '<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>운동 리포트</title>' +
      '<style>body{font-family:"Malgun Gothic",sans-serif;padding:20px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}.stat-cards{display:flex;gap:10px}.stat{border:1px solid #ddd;padding:8px}</style></head><body>' +
      reportHtml(type) + "</body></html>";
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    a.download = "workout_report_" + type + "_" + W.todayStr() + ".html";
    a.click();
  }

  function render() {
    renderDash(); renderPeriod(); renderParts(); renderCompare(); renderSummary();
  }

  function init() { shell(); render(); }

  return { init: init, render: render };
})();
