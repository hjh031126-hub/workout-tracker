// 성장 그래프 / PR 표 / PR 이력 / 정체 구간 / 점진적 과부하 달성 현황
var PROG = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function shell() {
    $("#tab-progress").innerHTML =
      '<div class="card"><h2>종목별 성장 추이</h2><div class="row">' +
      '<select id="p-part"></select><select id="p-name"></select></div>' +
      '<div class="row" style="margin:10px 0">' +
      '<label class="inline"><input type="radio" name="metric" value="weight" checked> 중량</label>' +
      '<label class="inline"><input type="radio" name="metric" value="reps"> 반복</label>' +
      '<label class="inline"><input type="radio" name="metric" value="volume"> 볼륨</label>' +
      '<label class="inline"><input type="radio" name="metric" value="e1rm"> 추정 1RM</label></div>' +
      '<canvas id="chart" width="1000" height="360"></canvas>' +
      '<p class="muted">추정 1RM은 Epley 공식(중량 × (1 + 반복/30))으로 계산한 추정값이며 실제 측정값이 아닙니다.</p></div>' +
      '<div class="card"><h2>개인 최고 기록 (PR)</h2><div id="pr-table"></div></div>' +
      '<div class="card"><h2>신기록 갱신 이력</h2><div id="pr-log"></div></div>' +
      '<div class="card"><h2>정체 구간 분석</h2><div id="plateau"></div></div>' +
      '<div class="card"><h2>점진적 과부하 달성 현황</h2><div id="overload"></div></div>';
    $("#p-part").innerHTML = W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    $("#p-part").addEventListener("change", fillNames);
    $("#p-name").addEventListener("change", render);
    document.querySelectorAll('input[name="metric"]').forEach(function (r) { r.addEventListener("change", render); });
    fillNames();
  }

  function fillNames() {
    var part = $("#p-part").value;
    var names = {};
    EXDB.byPart(part).forEach(function (e) { names[e.name] = true; });
    W.customByPart(part).forEach(function (c) { names[c.name] = true; });
    W.db.records.forEach(function (r) { if (r.part === part) names[r.name] = true; });
    $("#p-name").innerHTML = Object.keys(names).map(function (n) { return "<option>" + W.esc(n) + "</option>"; }).join("");
  }

  function metricValue(r, m) {
    if (m === "weight") return W.recMaxWeight(r);
    if (m === "reps") return W.recMaxReps(r);
    if (m === "volume") return W.recVolume(r);
    return W.recBest1RM(r);
  }

  function drawChart(name, metric) {
    var canvas = $("#chart"), ctx = canvas.getContext("2d");
    var CW = canvas.width, CH = canvas.height;
    ctx.clearRect(0, 0, CW, CH);
    var recs = W.recordsOfName(name).filter(function (r) { return W.workSets(r).length > 0; });
    if (!recs.length) { ctx.fillStyle = "#6b7280"; ctx.font = "20px sans-serif"; ctx.fillText("표시할 기록이 없습니다.", 30, 50); return; }
    var vals = recs.map(function (r) { return metricValue(r, metric); });
    var max = Math.max.apply(null, vals) * 1.1 || 1;
    var x0 = 60, y0 = CH - 40, x1 = CW - 20, y1 = 20;
    function px(i) { return recs.length === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (recs.length - 1); }
    function py(i) { return y0 - (y0 - y1) * (vals[i] / max); }
    ctx.strokeStyle = "#9ca3af"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, y1); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
    ctx.fillStyle = "#374151"; ctx.font = "13px sans-serif";
    ctx.fillText(W.fmt(max), 8, y1 + 10);
    ctx.strokeStyle = "#2563eb"; ctx.fillStyle = "#2563eb"; ctx.lineWidth = 2;
    ctx.beginPath();
    recs.forEach(function (r, i) { if (i === 0) ctx.moveTo(px(i), py(i)); else ctx.lineTo(px(i), py(i)); });
    ctx.stroke();
    var step = Math.ceil(recs.length / 8);
    recs.forEach(function (r, i) {
      ctx.beginPath(); ctx.arc(px(i), py(i), 4, 0, Math.PI * 2); ctx.fill();
      if (i % step === 0 || i === recs.length - 1) {
        ctx.fillStyle = "#374151"; ctx.fillText(r.date.slice(5), px(i) - 16, y0 + 18); ctx.fillStyle = "#2563eb";
      }
    });
  }

  function render() {
    if (!$("#p-name").options.length) fillNames();
    var name = $("#p-name").value;
    var metric = document.querySelector('input[name="metric"]:checked').value;
    drawChart(name, metric);

    var recs = W.recordsOfName(name).filter(function (r) { return W.workSets(r).length > 0; });
    if (!recs.length) {
      $("#pr-table").innerHTML = '<p class="muted">기록이 없습니다.</p>';
      $("#plateau").innerHTML = ""; $("#overload").innerHTML = ""; $("#pr-log").innerHTML = "";
      return;
    }
    function best(fn) { return recs.reduce(function (b, r) { return fn(r) > fn(b) ? r : b; }, recs[0]); }
    var bw = best(W.recMaxWeight), br = best(W.recMaxReps), bv = best(W.recVolume), b1 = best(W.recBest1RM);
    $("#pr-table").innerHTML = "<table><tr><th>항목</th><th>값</th><th>달성일</th></tr>" +
      "<tr><td>최고 사용 중량</td><td>" + W.fmt(W.recMaxWeight(bw)) + " kg</td><td>" + bw.date + "</td></tr>" +
      "<tr><td>최대 반복 횟수</td><td>" + W.recMaxReps(br) + "회</td><td>" + br.date + "</td></tr>" +
      "<tr><td>최대 세션 볼륨</td><td>" + W.fmt(W.recVolume(bv)) + " kg</td><td>" + bv.date + "</td></tr>" +
      "<tr><td>추정 1RM (추정값)</td><td>" + W.fmt(W.recBest1RM(b1)) + " kg</td><td>" + b1.date + "</td></tr></table>";

    var log = W.db.prLog.filter(function (p) { return p.name === name; }).slice(-20).reverse();
    $("#pr-log").innerHTML = log.length ? "<table><tr><th>날짜</th><th>항목</th><th>신기록</th><th>이전</th></tr>" +
      log.map(function (p) { return "<tr><td>" + p.date + "</td><td>" + p.type + "</td><td>" + W.fmt(p.value) + "</td><td>" + W.fmt(p.prev) + "</td></tr>"; }).join("") +
      "</table>" : '<p class="muted">신기록 이력이 없습니다.</p>';

    // 정체: 최근 4회 세션의 추정 1RM 최고치가 그 이전 최고치를 넘지 못하면 정체 후보
    if (recs.length < 5) {
      $("#plateau").innerHTML = '<p class="muted">정체 판단에는 최소 5회 이상의 기록이 필요합니다.</p>';
    } else {
      var older = recs.slice(0, -4), recent = recs.slice(-4);
      var prevMax = older.reduce(function (b, r) { return Math.max(b, W.recBest1RM(r)); }, 0);
      var recentMax = recent.reduce(function (b, r) { return Math.max(b, W.recBest1RM(r)); }, 0);
      $("#plateau").innerHTML = recentMax <= prevMax
        ? '<p class="down">최근 4회 세션 동안 추정 1RM이 이전 최고치(' + W.fmt(prevMax) + "kg)를 넘지 못했습니다. 정체 가능성이 있습니다.</p>"
        : '<p class="up">최근 4회 세션에서 이전 최고치를 갱신했습니다 (추정 1RM ' + W.fmt(recentMax) + "kg).</p>";
    }

    // 점진적 과부하: 최근 세션과 직전 세션 비교
    var ov = [];
    if (recs.length >= 2) {
      var a = recs[recs.length - 2], b = recs[recs.length - 1];
      ov.push("중량: " + (W.recMaxWeight(b) > W.recMaxWeight(a) ? "증가" : W.recMaxWeight(b) < W.recMaxWeight(a) ? "감소" : "유지"));
      ov.push("반복: " + (W.recMaxReps(b) > W.recMaxReps(a) ? "증가" : W.recMaxReps(b) < W.recMaxReps(a) ? "감소" : "유지"));
      ov.push("볼륨: " + (W.recVolume(b) > W.recVolume(a) ? "증가" : W.recVolume(b) < W.recVolume(a) ? "감소" : "유지") + " (" + W.pctHtml(W.recVolume(b), W.recVolume(a)) + ")");
      $("#overload").innerHTML = "<p>직전 대비 " + ov.join(" / ") + "</p>";
    } else {
      $("#overload").innerHTML = '<p class="muted">비교할 이전 세션이 없습니다.</p>';
    }
  }

  return { init: shell, render: render, fillNames: fillNames };
})();
