// 종목 정보 라이브러리 화면 + 사용자 정의 종목 등록/수정/삭제
var EXLIB = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function shell() {
    $("#tab-library").innerHTML =
      '<div class="card"><h2>운동 종목 정보</h2><div class="row">' +
      '<select id="lib-part"></select>' +
      '<input type="text" id="lib-q" placeholder="종목/자극 부위/기구 검색">' +
      "</div><div id=\"lib-list\" style=\"margin-top:12px\"></div></div>" +
      '<div class="card"><h2>사용자 정의 종목</h2>' +
      '<div class="row"><input type="text" id="cx-name" placeholder="종목 이름">' +
      '<select id="cx-part"></select>' +
      '<select id="cx-equip"><option>머신</option><option>프리웨이트</option><option>케이블</option><option>맨몸</option><option>유산소</option></select>' +
      '<button class="btn" id="cx-add">추가</button></div>' +
      '<div id="cx-list" style="margin-top:10px"></div></div>';
    $("#lib-part").innerHTML = '<option value="">전체 부위</option>' + W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    $("#cx-part").innerHTML = W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    $("#lib-part").addEventListener("change", render);
    $("#lib-q").addEventListener("input", render);
    $("#cx-add").onclick = addCustom;
    $("#cx-list").addEventListener("click", function (e) {
      var i = e.target.dataset.cxDel;
      if (i !== undefined) removeCustom(+i);
    });
  }

  function render() {
    var part = $("#lib-part").value, q = $("#lib-q").value.trim().toLowerCase();
    var items = EXDB.search(q, part);
    W.db.custom.forEach(function (c) {
      if ((!part || c.part === part) && (!q || (c.name + " " + c.equip).toLowerCase().indexOf(q) >= 0)) {
        items.push({ part: c.part, name: c.name, main: "(사용자 정의)", sub: "-", equip: c.equip, how: "" });
      }
    });
    $("#lib-list").innerHTML = items.length ? '<div class="ex-grid">' +
      items.map(function (e) {
        var last = W.recordsOfName(e.name).slice(-1)[0];
        var kg = last ? W.fmt(W.recMaxWeight(last)) + "kg" : "기록 없음";
        return '<div class="ex-card' + (last ? "" : " none") + '">' +
          '<div class="muted">' + e.part + " · " + W.esc(e.equip) + "</div>" +
          "<b>" + W.esc(e.name) + "</b>" +
          '<div style="margin-top:4px">최근 중량 <span class="kg">' + kg + "</span></div>" +
          '<div class="muted" style="margin-top:6px">자극: ' + W.esc(e.main) + (e.sub && e.sub !== "-" ? " / 보조: " + W.esc(e.sub) : "") + "</div>" +
          '<div class="muted" style="margin-top:4px">' + W.esc(e.how) + "</div></div>";
      }).join("") + "</div>" : '<p class="muted">검색 결과가 없습니다.</p>';
    renderCustom();
  }

  function renderCustom() {
    $("#cx-list").innerHTML = W.db.custom.length ? W.db.custom.map(function (c, i) {
      return '<div class="row" style="margin-bottom:4px">' + W.esc(c.part) + " / " + W.esc(c.name) + " (" + W.esc(c.equip) + ")" +
        '<button class="btn small danger" data-cx-del="' + i + '">삭제</button></div>';
    }).join("") : '<p class="muted">등록된 사용자 정의 종목이 없습니다.</p>';
  }

  function addCustom() {
    var name = $("#cx-name").value.trim();
    if (!name) return alert("종목 이름을 입력하세요.");
    if (EXDB.find(name) || W.db.custom.some(function (c) { return c.name === name; })) return alert("이미 있는 종목입니다.");
    W.db.custom.push({ name: name, part: $("#cx-part").value, equip: $("#cx-equip").value });
    W.save();
    $("#cx-name").value = "";
    REC.fillParts();
    HIST.fillFilters();
    render();
  }

  function removeCustom(i) {
    var c = W.db.custom[i];
    if (!c || !confirm("'" + c.name + "' 종목을 삭제할까요? (기존 기록은 유지됩니다)")) return;
    W.db.custom.splice(i, 1);
    W.save();
    REC.fillParts();
    HIST.fillFilters();
    render();
  }

  return { init: shell, render: render };
})();
