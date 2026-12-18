// 기록 조회: 기간/부위/종목/메모 필터, 종목 정보 라이브러리
var HIST = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function shell() {
    $("#tab-history").innerHTML =
      '<div class="card"><div class="row">' +
      '<select id="h-period"><option value="7">최근 7일</option><option value="30">최근 30일</option>' +
      '<option value="90">최근 3개월</option><option value="all" selected>전체</option><option value="custom">사용자 지정</option></select>' +
      '<input type="date" id="h-from"><span>~</span><input type="date" id="h-to">' +
      '<select id="h-part"></select><select id="h-ex"></select>' +
      '<input type="text" id="h-q" placeholder="메모 검색"></div></div>' +
      '<div class="card"><div id="h-list"></div></div>';
    ["#h-period", "#h-from", "#h-to", "#h-part", "#h-ex"].forEach(function (s) {
      $(s).addEventListener("change", render);
    });
    $("#h-q").addEventListener("input", render);
    $("#h-part").addEventListener("change", fillEx);
  }

  function fillFilters() {
    var part = $("#h-part").value;
    $("#h-part").innerHTML = '<option value="">전체 부위</option>' +
      W.PARTS.map(function (p) { return "<option" + (p === part ? " selected" : "") + ">" + p + "</option>"; }).join("");
    fillEx();
  }

  function fillEx() {
    var part = $("#h-part").value;
    var names = {};
    W.db.records.forEach(function (r) { if (!part || r.part === part) names[r.name] = true; });
    var cur = $("#h-ex").value;
    $("#h-ex").innerHTML = '<option value="">전체 종목</option>' +
      Object.keys(names).sort().map(function (n) { return "<option" + (n === cur ? " selected" : "") + ">" + W.esc(n) + "</option>"; }).join("");
  }

  function filtered() {
    var p = $("#h-period").value, today = W.todayStr();
    var from = "0000-00-00", to = "9999-12-31";
    if (p === "7") from = W.addDays(today, -6);
    else if (p === "30") from = W.addDays(today, -29);
    else if (p === "90") from = W.addDays(today, -89);
    if (p === "custom") { from = $("#h-from").value || from; to = $("#h-to").value || to; }
    else if (p !== "all") to = today;
    var part = $("#h-part").value, ex = $("#h-ex").value;
    var q = $("#h-q").value.trim().toLowerCase();
    return W.db.records.filter(function (r) {
      if (r.date < from || r.date > to) return false;
      if (part && r.part !== part) return false;
      if (ex && r.name !== ex) return false;
      if (q && (r.memo || "").toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : b.id - a.id); });
  }

  function render() {
    if (!$("#h-part").options.length) fillFilters();
    var list = filtered();
    $("#h-list").innerHTML = '<p class="muted">' + list.length + "건</p>" +
      (list.length ? list.map(REC.recordCard).join("") : '<p class="muted">조건에 맞는 기록이 없습니다.</p>');
  }

  return { init: shell, render: render, fillFilters: fillFilters };
})();
