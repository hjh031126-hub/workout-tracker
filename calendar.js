// 운동 캘린더 / 출석 통계 / 지속성 분석 / 미기록 안내
var CAL = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };
  var viewYear, viewMonth;

  function shell() {
    var d = new Date();
    viewYear = d.getFullYear(); viewMonth = d.getMonth();
    $("#tab-calendar").innerHTML =
      '<div class="card"><div class="row">' +
      '<button class="btn sub" id="cal-prev">&lt;</button><strong id="cal-title"></strong>' +
      '<button class="btn sub" id="cal-next">&gt;</button></div>' +
      '<div id="cal-grid" style="margin-top:10px"></div>' +
      '<p class="muted">초록: 운동함 / 노랑: 예정일인데 미실시 / 회색: 휴식 또는 예정 없음 / 파랑 테두리: 오늘</p></div>' +
      '<div class="card"><h2>출석 통계</h2><div id="cal-stats"></div></div>' +
      '<div class="card"><h2>운동 지속성 (최근 8주 주간 운동 일수)</h2><canvas id="cal-chart" width="1000" height="260"></canvas></div>' +
      '<div class="card"><h2>운동 알림</h2><div id="cal-alert"></div></div>';
    $("#cal-prev").onclick = function () { move(-1); };
    $("#cal-next").onclick = function () { move(1); };
  }

  function move(n) {
    viewMonth += n;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    render();
  }

  function dayStatus(date) {
    var today = W.todayStr();
    var worked = W.db.records.some(function (r) { return r.date === date; });
    var dow = W.parseDate(date).getDay();
    var planned = (W.db.schedule[dow] || []).length > 0;
    if (worked) return "done";
    if (planned && date < today) return "missed";
    if (planned && date >= today) return "plan";
    return "rest";
  }

  function renderGrid() {
    var first = new Date(viewYear, viewMonth, 1), days = new Date(viewYear, viewMonth + 1, 0).getDate();
    var today = W.todayStr();
    $("#cal-title").textContent = viewYear + "년 " + (viewMonth + 1) + "월";
    var head = ["일", "월", "화", "수", "목", "금", "토"].map(function (d) { return "<th>" + d + "</th>"; }).join("");
    var rows = "<tr>" + head + "</tr>", cells = "";
    var offset = first.getDay();
    for (var i = 0; i < offset; i++) cells += "<td></td>";
    for (var d = 1; d <= days; d++) {
      var ds = W.dateOf(new Date(viewYear, viewMonth, d));
      var st = dayStatus(ds);
      var bg = { done: "#d1fae5", missed: "#fef3c7", plan: "#e0e7ff", rest: "#f3f4f6" }[st];
      var border = ds === today ? "2px solid #2563eb" : "1px solid #eee";
      var cnt = W.sessionsOn(ds).length;
      cells += '<td style="background:' + bg + ";border:" + border + ';height:56px;vertical-align:top;padding:4px">' +
        d + (cnt ? '<div class="muted">' + cnt + "종목</div>" : "") + "</td>";
      if ((offset + d) % 7 === 0) { rows += "<tr>" + cells + "</tr>"; cells = ""; }
    }
    if (cells) rows += "<tr>" + cells + "</tr>";
    $("#cal-grid").innerHTML = '<table style="table-layout:fixed">' + rows + "</table>";
  }

  // 출석 통계: 주간/월간/누적 운동 일수, 계획 대비 수행률
  function renderStats() {
    var today = W.todayStr();
    var dates = {};
    W.db.records.forEach(function (r) { dates[r.date] = true; });
    var days = Object.keys(dates).sort();
    var weekStart = W.addDays(today, -6), monthStart = today.slice(0, 8) + "01";
    var weekDays = days.filter(function (d) { return d >= weekStart && d <= today; }).length;
    var monthDays = days.filter(function (d) { return d >= monthStart && d <= today; }).length;

    // 계획 대비 수행률: 지난 4주 중 계획된 날 대비 실제 운동한 날
    var planned = 0, done = 0;
    for (var i = 1; i <= 28; i++) {
      var ds = W.addDays(today, -i), dow = W.parseDate(ds).getDay();
      if ((W.db.schedule[dow] || []).length) {
        planned++;
        if (dates[ds]) done++;
      }
    }
    var rate = planned ? Math.round(done / planned * 100) : null;

    // 지속성: 최근 4주 vs 그 전 4주 주간 평균 운동 일수
    var recent = 0, older = 0;
    days.forEach(function (d) {
      if (d >= W.addDays(today, -27) && d <= today) recent++;
      else if (d >= W.addDays(today, -55) && d < W.addDays(today, -27)) older++;
    });

    $("#cal-stats").innerHTML = '<div class="stat-cards">' +
      '<div class="stat"><div class="muted">주간 운동 일수 (최근 7일)</div><div class="v">' + weekDays + "일</div></div>" +
      '<div class="stat"><div class="muted">월간 운동 일수 (이번 달)</div><div class="v">' + monthDays + "일</div></div>" +
      '<div class="stat"><div class="muted">누적 운동 일수</div><div class="v">' + days.length + "일</div></div>" +
      '<div class="stat"><div class="muted">계획 대비 수행률 (최근 4주)</div><div class="v">' +
      (rate === null ? "-" : rate + "%") + '</div><div class="muted">' + (planned ? done + "/" + planned + "일" : "일정을 설정하세요") + "</div></div>" +
      '<div class="stat"><div class="muted">지속성 (4주 단위 운동 일수)</div><div class="v">' + recent + " vs " + older + "</div>" +
      '<div class="muted">직전 4주 대비 ' + (older ? (recent >= older ? "유지/증가" : "감소") : "비교 없음") + "</div></div></div>";

    // 알림: 최근 기록 없음
    var last = days[days.length - 1];
    var gap = last ? Math.round((W.parseDate(today) - W.parseDate(last)) / 86400000) : null;
    $("#cal-alert").innerHTML = gap === null ? '<p class="muted">아직 운동 기록이 없습니다.</p>' :
      gap >= 3 ? '<p class="down">마지막 운동 후 ' + gap + "일이 지났습니다. 오늘 가볍게라도 움직여 보세요.</p>" :
      '<p class="up">마지막 운동: ' + last + " (" + gap + "일 전)</p>";
  }

  // 최근 8주 주간 운동 일수 막대 그래프
  function renderChart() {
    var canvas = $("#cal-chart"), ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var today = W.todayStr(), counts = [], labels = [];
    for (var w = 7; w >= 0; w--) {
      var end = W.addDays(today, -7 * w), start = W.addDays(end, -6);
      var set = {};
      W.db.records.forEach(function (r) { if (r.date >= start && r.date <= end) set[r.date] = true; });
      counts.push(Object.keys(set).length);
      labels.push(start.slice(5));
    }
    var max = Math.max(7, Math.max.apply(null, counts));
    var W2 = canvas.width, H = canvas.height, base = H - 30, barW = (W2 - 60) / counts.length;
    ctx.font = "13px sans-serif";
    counts.forEach(function (c, i) {
      var h = (base - 20) * c / max, x = 40 + i * barW;
      ctx.fillStyle = "#2563eb"; ctx.fillRect(x + 8, base - h, barW - 16, h);
      ctx.fillStyle = "#374151"; ctx.fillText(String(c), x + barW / 2 - 4, base - h - 4);
      ctx.fillText(labels[i], x + 4, H - 8);
    });
  }

  function render() {
    renderGrid();
    renderStats();
    renderChart();
  }

  return { init: shell, render: render };
})();
