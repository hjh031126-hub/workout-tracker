// 신체 측정 기록 / 신체 변화 그래프 / 운동-신체 비교(상관은 인과로 해석하지 않음) / 목표 설정 및 달성률
var BODY = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function shell() {
    $("#tab-body").innerHTML =
      '<div class="card"><h2>신체 정보 입력</h2><div class="grid">' +
      '<label>날짜<input type="date" id="bd-date"></label>' +
      '<label>키(cm)<input type="number" id="bd-h" step="0.1"></label>' +
      '<label>체중(kg)<input type="number" id="bd-w" step="0.1"></label>' +
      '<label>골격근량(kg)<input type="number" id="bd-m" step="0.1"></label>' +
      '<label>체지방량(kg)<input type="number" id="bd-f" step="0.1"></label>' +
      '<label>체지방률(%)<input type="number" id="bd-fp" step="0.1"></label></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn" id="bd-save">저장</button>' +
      '<span class="muted" id="bd-bmi"></span></div></div>' +
      '<div class="card"><h2>신체 변화 그래프</h2><div class="row">' +
      '<select id="bd-metric"><option value="weight">체중</option><option value="muscle">골격근량</option>' +
      '<option value="fatPct">체지방률</option></select></div>' +
      '<canvas id="bd-chart" width="1000" height="300" style="margin-top:10px"></canvas>' +
      '<div id="bd-list" style="margin-top:10px"></div></div>' +
      '<div class="card"><h2>운동 성과와 신체 변화 (상관 추세)</h2><div id="bd-compare"></div>' +
      '<p class="muted">주의: 같은 기간에 함께 변한 값은 상관 추세일 뿐 원인이 아닙니다. 식단, 수면, 개인차 등 다른 요인이 영향을 줄 수 있습니다.</p></div>' +
      '<div class="card"><h2>목표 설정</h2><div class="grid">' +
      '<label>주간 운동 횟수 목표(일)<input type="number" id="g-ws" min="0"></label>' +
      '<label>월간 운동 횟수 목표(일)<input type="number" id="g-ms" min="0"></label>' +
      '<label>주간 목표 볼륨(kg)<input type="number" id="g-wv" min="0"></label>' +
      '<label>목표 체중(kg)<input type="number" id="g-bw" step="0.1" min="0"></label>' +
      '<label>목표 체지방률(%)<input type="number" id="g-bf" step="0.1" min="0"></label>' +
      '<label>목표 종목<select id="g-ex"></select></label>' +
      '<label>목표 중량(kg)<input type="number" id="g-ew" step="1" min="0"></label>' +
      '<label>목표 반복<input type="number" id="g-er" min="0"></label></div>' +
      '<label style="margin-top:8px">메모(목표 설명)<input type="text" id="g-note"></label>' +
      '<div class="row" style="margin-top:8px"><button class="btn" id="g-save">목표 저장</button></div>' +
      '<h3>달성 현황</h3><div id="g-progress"></div></div>';
    $("#bd-save").onclick = saveBody;
    $("#bd-metric").addEventListener("change", renderChart);
    $("#g-save").onclick = saveGoals;
    $("#g-ex").addEventListener("change", renderProgress);
    $("#bd-list").addEventListener("click", function (e) {
      var i = e.target.dataset.bdDel;
      if (i !== undefined && confirm("이 측정 기록을 삭제할까요?")) { W.db.body.splice(+i, 1); W.save(); render(); }
    });
    fillExOptions();
  }

  function fillExOptions() {
    var names = {};
    W.db.records.forEach(function (r) { names[r.name] = true; });
    var cur = $("#g-ex").value;
    $("#g-ex").innerHTML = '<option value="">선택 안 함</option>' +
      Object.keys(names).sort().map(function (n) { return "<option" + (n === cur ? " selected" : "") + ">" + W.esc(n) + "</option>"; }).join("");
  }

  function saveBody() {
    var date = $("#bd-date").value || W.todayStr();
    var h = W.num($("#bd-h").value), w = W.num($("#bd-w").value);
    var bmi = h && w ? Math.round(w / Math.pow(h / 100, 2) * 10) / 10 : null;
    if (!w) return alert("체중을 입력하세요.");
    W.db.body = W.db.body.filter(function (b) { return b.date !== date; });
    W.db.body.push({
      date: date, height: h || null, weight: w, muscle: W.num($("#bd-m").value) || null,
      fat: W.num($("#bd-f").value) || null, fatPct: W.num($("#bd-fp").value) || null, bmi: bmi
    });
    W.db.body.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    W.save();
    $("#bd-bmi").textContent = bmi ? "BMI: " + bmi : "";
    render();
  }

  function renderChart() {
    var canvas = $("#bd-chart"), ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var m = $("#bd-metric").value;
    var pts = W.db.body.filter(function (b) { return b[m] !== null && b[m] !== undefined; });
    if (!pts.length) { ctx.fillStyle = "#6b7280"; ctx.font = "18px sans-serif"; ctx.fillText("측정 기록이 없습니다.", 30, 50); return; }
    var vals = pts.map(function (b) { return b[m]; });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (min === max) { min -= 1; max += 1; }
    var x0 = 60, y0 = canvas.height - 40, x1 = canvas.width - 20, y1 = 20;
    function px(i) { return pts.length === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (pts.length - 1); }
    function py(v) { return y0 - (y0 - y1) * (v - min) / (max - min); }
    ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 2; ctx.beginPath();
    pts.forEach(function (b, i) { if (i === 0) ctx.moveTo(px(i), py(b[m])); else ctx.lineTo(px(i), py(b[m])); });
    ctx.stroke();
    ctx.fillStyle = "#374151"; ctx.font = "13px sans-serif";
    ctx.fillText(W.fmt(max), 8, y1 + 10); ctx.fillText(W.fmt(min), 8, y0);
    pts.forEach(function (b, i) { ctx.beginPath(); ctx.arc(px(i), py(b[m]), 4, 0, Math.PI * 2); ctx.fill(); });
    $("#bd-list").innerHTML = "<table><tr><th>날짜</th><th>체중</th><th>골격근량</th><th>체지방률</th><th>BMI</th><th></th></tr>" +
      W.db.body.slice().reverse().map(function (b) {
        var idx = W.db.body.indexOf(b);
        return "<tr><td>" + b.date + "</td><td>" + (b.weight || "-") + "</td><td>" + (b.muscle || "-") + "</td><td>" +
          (b.fatPct || "-") + "</td><td>" + (b.bmi || "-") + '</td><td><button class="btn small danger" data-bd-del="' + idx + '">삭제</button></td></tr>';
      }).join("") + "</table>";
  }

  // 운동 볼륨과 골격근량/체중의 기간별 변화 비교 (상관 추세만 표시)
  function renderCompare() {
    var b = W.db.body;
    if (b.length < 2) { $("#bd-compare").innerHTML = '<p class="muted">신체 측정이 2회 이상 필요합니다.</p>'; return; }
    var first = b[0], last = b[b.length - 1];
    var vol = W.db.records.filter(function (r) { return r.date >= first.date && r.date <= last.date; })
      .reduce(function (a, r) { return a + W.recVolume(r); }, 0);
    var days = {};
    W.db.records.filter(function (r) { return r.date >= first.date && r.date <= last.date; }).forEach(function (r) { days[r.date] = true; });
    var dayCount = Object.keys(days).length;
    function delta(k) { return first[k] && last[k] ? W.fmt(last[k] - first[k]) : "-"; }
    $("#bd-compare").innerHTML = "<table><tr><th>구간</th><th>" + first.date + " ~ " + last.date + "</th></tr>" +
      "<tr><td>체중 변화</td><td>" + delta("weight") + " kg</td></tr>" +
      "<tr><td>골격근량 변화</td><td>" + delta("muscle") + " kg</td></tr>" +
      "<tr><td>체지방률 변화</td><td>" + delta("fatPct") + " %p</td></tr>" +
      "<tr><td>구간 운동 일수</td><td>" + dayCount + "일</td></tr>" +
      "<tr><td>구간 총 볼륨</td><td>" + W.fmt(vol) + " kg</td></tr></table>";
  }

  function saveGoals() {
    var g = W.db.goals;
    g.weeklySessions = W.num($("#g-ws").value) || null;
    g.monthlySessions = W.num($("#g-ms").value) || null;
    g.weeklyVolume = W.num($("#g-wv").value) || null;
    g.bodyWeight = W.num($("#g-bw").value) || null;
    g.bodyFatPct = W.num($("#g-bf").value) || null;
    g.goalNote = $("#g-note").value.trim();
    if ($("#g-ex").value) {
      g.exGoals = g.exGoals || {};
      g.exGoals[$("#g-ex").value] = { weight: W.num($("#g-ew").value) || null, reps: W.num($("#g-er").value) || null };
    }
    W.save();
    render();
  }

  function pctBar(p) {
    p = Math.max(0, Math.min(100, Math.round(p)));
    return '<div style="background:#e5e7eb;border-radius:4px;height:12px"><div style="background:#2563eb;height:12px;border-radius:4px;width:' + p + '%"></div></div><span class="muted">' + p + "%</span>";
  }

  function renderProgress() {
    var g = W.db.goals, today = W.todayStr(), rows = [];
    var wk = W.addDays(today, -6), mo = today.slice(0, 8) + "01";
    var weekDays = {}, monthDays = {}, vol = 0;
    W.db.records.forEach(function (r) {
      if (r.date >= wk && r.date <= today) { weekDays[r.date] = true; vol += W.recVolume(r); }
      if (r.date >= mo && r.date <= today) monthDays[r.date] = true;
    });
    if (g.weeklySessions) rows.push("<div>주간 운동 횟수: " + Object.keys(weekDays).length + "/" + g.weeklySessions + "일 " + pctBar(Object.keys(weekDays).length / g.weeklySessions * 100) + "</div>");
    if (g.monthlySessions) rows.push("<div>월간 운동 횟수: " + Object.keys(monthDays).length + "/" + g.monthlySessions + "일 " + pctBar(Object.keys(monthDays).length / g.monthlySessions * 100) + "</div>");
    if (g.weeklyVolume) rows.push("<div>주간 볼륨: " + W.fmt(vol) + "/" + g.weeklyVolume + "kg " + pctBar(vol / g.weeklyVolume * 100) + "</div>");
    var last = W.db.body[W.db.body.length - 1];
    if (g.bodyWeight && last) rows.push("<div>체중 목표 달성률: 현재 " + last.weight + "kg / 목표 " + g.bodyWeight + "kg " + pctBar(100 - Math.abs(last.weight - g.bodyWeight) / g.bodyWeight * 100) + "</div>");
    if (g.bodyFatPct && last && last.fatPct) rows.push("<div>체지방률 목표: 현재 " + last.fatPct + "% / 목표 " + g.bodyFatPct + "%</div>");
    var ex = $("#g-ex").value;
    if (ex && g.exGoals && g.exGoals[ex]) {
      var t = g.exGoals[ex], recs = W.recordsOfName(ex);
      var best = recs.reduce(function (b, r) { return Math.max(b, W.recMaxWeight(r)); }, 0);
      if (t.weight) rows.push("<div>" + W.esc(ex) + " 목표 중량 " + t.weight + "kg: 현재 최고 " + W.fmt(best) + "kg " + pctBar(best / t.weight * 100) + "</div>");
    }
    $("#g-progress").innerHTML = rows.length ? rows.join("<br>") : '<p class="muted">목표를 설정하면 달성률이 표시됩니다.</p>';
    if (!rows.length) return;
  }

  function fillGoalForm() {
    var g = W.db.goals;
    $("#g-ws").value = g.weeklySessions || ""; $("#g-ms").value = g.monthlySessions || "";
    $("#g-wv").value = g.weeklyVolume || ""; $("#g-bw").value = g.bodyWeight || "";
    $("#g-bf").value = g.bodyFatPct || ""; $("#g-note").value = g.goalNote || "";
  }

  function render() {
    fillExOptions();
    renderChart();
    renderCompare();
    renderProgress();
  }

  function init() {
    shell();
    $("#bd-date").value = W.todayStr();
    fillGoalForm();
    render();
  }

  return { init: init, render: render };
})();
