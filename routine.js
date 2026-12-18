// 루틴: 분할 방식별 생성, 템플릿 편집/복제/삭제, 주간 일정
var ROUTINE = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };
  var DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  var SPLITS = {
    full: { label: "전신", parts: [["가슴", "등", "하체", "어깨"]] },
    "2": { label: "2분할", parts: [["가슴", "등", "하체"], ["어깨", "팔", "복근"]] },
    "3": { label: "3분할", parts: [["가슴", "삼두"], ["등", "이두"], ["하체", "어깨"]] },
    "4": { label: "4분할", parts: [["가슴"], ["등"], ["하체"], ["어깨", "팔"]] },
    custom: { label: "사용자 정의", parts: [] }
  };

  function shell() {
    $("#tab-routine").innerHTML =
      '<div class="card"><h2>오늘의 분할 운동</h2><div id="cycle"></div></div>' +
      '<div class="card"><h2>분할 방식으로 루틴 만들기</h2><div class="row">' +
      '<select id="rt-split"><option value="full">전신</option><option value="2">2분할</option>' +
      '<option value="3">3분할</option><option value="4">4분할</option><option value="custom">사용자 정의 (빈 루틴)</option></select>' +
      '<input type="text" id="rt-name" placeholder="이름 (비우면 자동 생성)">' +
      '<button class="btn" id="rt-create">루틴 생성</button></div>' +
      '<p class="muted">분할은 일정 구성을 돕는 기본 틀이며, 생성 후 루틴별로 종목을 추가/수정하세요.</p></div>' +
      '<div class="card"><h2>루틴 편집</h2><div class="row">' +
      '<select id="rt-select"></select>' +
      '<button class="btn small sub" id="rt-copy">복제</button>' +
      '<button class="btn small danger" id="rt-del">루틴 삭제</button></div>' +
      '<div class="grid" style="margin-top:10px">' +
      '<label>부위<select id="rt-part"></select></label>' +
      '<label>종목<select id="rt-ex"></select></label>' +
      '<label>목표 세트<input type="number" id="rt-sets" value="3" min="1"></label>' +
      '<label>목표 반복<input type="number" id="rt-reps" value="10" min="1"></label>' +
      '<label>목표 중량(kg)<input type="number" id="rt-w" value="0" step="1" min="0"></label></div>' +
      '<div class="row" style="margin-top:8px"><button class="btn" id="rt-add">종목 추가</button>' +
      '<span class="muted">순서 변경은 ↑ ↓ 버튼으로 할 수 있습니다.</span></div>' +
      '<div id="rt-ex-list" style="margin-top:12px"></div></div>' +
      '<div class="card"><h2>주간 운동 일정</h2><div id="sched"></div></div>' +
      '<div class="card"><h2>저장된 루틴 목록</h2><div id="rt-list"></div></div>';
    $("#rt-part").addEventListener("change", fillEx);
    $("#rt-select").addEventListener("change", renderEditor);
    $("#rt-create").onclick = create;
    $("#rt-copy").onclick = copy;
    $("#rt-del").onclick = remove;
    $("#rt-add").onclick = addExercise;
    $("#rt-ex-list").addEventListener("click", onListClick);
    $("#rt-list").addEventListener("click", onRoutineListClick);
    $("#sched").addEventListener("change", onSchedChange);
    $("#rt-part").innerHTML = W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    fillEx();
  }

  function fillEx() {
    var part = $("#rt-part").value || W.PARTS[0];
    var names = EXDB.byPart(part).map(function (e) { return e.name; });
    W.customByPart(part).forEach(function (c) { names.push(c.name); });
    $("#rt-ex").innerHTML = names.map(function (n) { return "<option>" + W.esc(n) + "</option>"; }).join("");
  }

  function current() { return W.db.routines[+$("#rt-select").value] || null; }

  function create() {
    var key = $("#rt-split").value, split = SPLITS[key];
    var base = $("#rt-name").value.trim() || (split.label + " 루틴 " + (W.db.routines.length + 1));
    var routine = { name: base, split: key, exercises: [] };
    // 분할별로 여러 루틴을 만들고 순서대로 사이클에 등록
    if (split.parts.length) {
      var rids = [];
      split.parts.forEach(function (groups, gi) {
        var rid = newRid();
        rids.push(rid);
        // 종목은 비워 두고, 일차 정보(부위 그룹)만 저장 -> 사용자가 직접 종목 추가
        W.db.routines.push({ rid: rid, name: base + " - " + (gi + 1) + "일차", split: key, groups: groups, exercises: [] });
      });
      W.db.cycle = { name: base, rids: rids, next: 0, lastDate: null, startedOn: W.todayStr() };
    } else {
      routine.rid = newRid();
      W.db.routines.push(routine);
    }
    W.save();
    refresh();
    alert("루틴을 생성했습니다. " + (split.parts.length ? "분할 순서가 설정되었습니다. " : "") + "각 루틴에 종목을 추가하세요.");
  }

  // 루틴 고유 ID (이름이 같거나 순서가 바뀌어도 사이클이 안전하도록)
  function newRid() { return "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // 사이클의 다음 차례 루틴 (사이클이 없거나 루틴이 지워졌으면 null)
  function nextRoutine() {
    var c = W.db.cycle;
    if (!c || !c.rids.length) return null;
    var rid = c.rids[c.next % c.rids.length];
    return W.db.routines.filter(function (r) { return r.rid === rid; })[0] || null;
  }

  // 오늘 이미 같은 사이클 루틴을 기록했는지 확인
  function doneToday() {
    var c = W.db.cycle;
    return !!(c && c.lastDate === W.todayStr());
  }

  // 세션 저장 시 호출: 루틴 기록이 맞으면 다음 분할로 진행
  function advanceCycle(routineRid) {
    var c = W.db.cycle;
    if (!c) return;
    var expected = c.rids[c.next % c.rids.length];
    if (routineRid !== expected) return;
    c.next = (c.next + 1) % c.rids.length;
    c.lastDate = W.todayStr();
    W.save();
  }

  // 사이클 초기화 (처음 분할부터 다시 시작)
  function resetCycle() {
    if (!W.db.cycle) return;
    if (!confirm("분할 순서를 처음(1일차)으로 되돌릴까요?")) return;
    W.db.cycle.next = 0;
    W.db.cycle.lastDate = null;
    W.save();
    refresh();
  }

  // 오늘 차례 루틴을 기록 탭에서 바로 시작
  function startToday() {
    var rt = nextRoutine();
    if (!rt) return alert("분할 루틴이 없습니다. 먼저 분할 루틴을 생성하세요.");
    if (!rt.exercises.length) return alert("'" + rt.name + "' 루틴에 종목이 없습니다. 종목을 추가하세요.");
    if (doneToday() && !confirm("오늘 이미 분할 운동을 기록했습니다. 다음 분할을 시작할까요?")) return;
    REC.startRoutine(rt, { rid: rt.rid });
  }

  function renderCycle() {
    var box = $("#cycle");
    if (!box) return;
    var c = W.db.cycle;
    if (!c) { box.innerHTML = '<p class="muted">분할 루틴을 만들면 순서가 자동으로 관리됩니다.</p>'; return; }
    var rt = nextRoutine(), days = c.rids.map(function (rid, i) {
      var r = W.db.routines.filter(function (x) { return x.rid === rid; })[0];
      var cls = i === c.next % c.rids.length ? "rt-day current" : "rt-day";
      return '<div class="' + cls + '"><span class="title">' + (i + 1) + "일차 · " + W.esc(r ? r.name : "(삭제됨)") + "</span>" +
        (r ? ' <span class="muted">' + W.esc((r.groups || []).join(", ")) + "</span>" : "") + "</div>";
    }).join("");
    box.innerHTML = '<p>다음 차례: <b>' + (rt ? W.esc(rt.name) : "-") + "</b>" +
      (doneToday() ? ' <span class="badge">오늘 완료</span>' : "") + "</p>" + days +
      '<div class="row" style="margin-top:8px"><button class="btn" id="cy-start">오늘 차례 운동 시작</button>' +
      '<button class="btn sub" id="cy-reset">순서 처음으로</button></div>';
    $("#cy-start").onclick = startToday;
    $("#cy-reset").onclick = resetCycle;
  }

  function addExercise() {
    var rt = current();
    if (!rt) return alert("루틴을 선택하세요.");
    var name = $("#rt-ex").value;
    if (!name) return alert("종목을 선택하세요.");
    rt.exercises.push({
      name: name, part: $("#rt-part").value,
      sets: +$("#rt-sets").value || 1, reps: +$("#rt-reps").value || 1, weight: W.num($("#rt-w").value)
    });
    W.save();
    renderEditor();
  }

  function onListClick(e) {
    var t = e.target, rt = current();
    if (!rt) return;
    var i = t.dataset.idx;
    if (i === undefined) return;
    i = +i;
    if (t.dataset.op === "del") { rt.exercises.splice(i, 1); }
    var list = rt.exercises, j = t.dataset.op === "up" ? i - 1 : i + 1;
    if ((t.dataset.op === "up" || t.dataset.op === "down") && j >= 0 && j < list.length) {
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    W.save();
    renderEditor();
  }

  function renderEditor() {
    var rt = current();
    if (!rt) { $("#rt-ex-list").innerHTML = '<p class="muted">루틴이 없습니다. 위에서 루틴을 생성하세요.</p>'; return; }
    $("#rt-ex-list").innerHTML = rt.exercises.length ? rt.exercises.map(function (x, i) {
      return '<div class="rec row" style="justify-content:space-between">' +
        "<span><b>" + (i + 1) + ". " + W.esc(x.name) + "</b> <span class=\"badge\">" + W.esc(x.part) + "</span> " +
        x.sets + "세트 x " + x.reps + "회 @ " + W.fmt(x.weight) + "kg</span>" +
        '<span class="row"><button class="btn small sub" data-idx="' + i + '" data-op="up">↑</button>' +
        '<button class="btn small sub" data-idx="' + i + '" data-op="down">↓</button>' +
        '<button class="btn small danger" data-idx="' + i + '" data-op="del">삭제</button></span></div>';
    }).join("") : '<p class="muted">종목이 없습니다.</p>';
  }

  function copy() {
    var rt = current();
    if (!rt) return;
    W.db.routines.push(JSON.parse(JSON.stringify(rt)));
    W.db.routines[W.db.routines.length - 1].name = rt.name + " (복제)";
    W.save();
    refresh();
  }

  function remove() {
    var i = +$("#rt-select").value;
    if (!W.db.routines[i] || !confirm("루틴을 삭제할까요?")) return;
    W.db.routines.splice(i, 1);
    W.save();
    refresh();
  }

  function onRoutineListClick(e) {
    var t = e.target;
    if (t.dataset.rename !== undefined) return renameRoutine(+t.dataset.rename);
    var i = t.dataset.load;
    if (i !== undefined) {
      var rt = W.db.routines[+i];
      if (!rt) return;
      if (rt.exercises.length) REC.startRoutine(rt, { rid: rt.rid });
      else alert("루틴에 종목이 없습니다.");
    }
  }

  // 일정: 요일별 계획 부위 (빈 값 = 휴식)
  function renderSchedule() {
    var parts = W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    $("#sched").innerHTML = '<p class="muted">요일별 계획 부위를 고르세요. 비워 두면 휴식일입니다.</p>' +
      '<div class="grid">' + DAYS.map(function (d, i) {
        var sel = (W.db.schedule[i] || [])[0] || "";
        return '<label>' + d + '요일<select data-day="' + i + '"><option value="">휴식</option>' +
          parts.replace("<option>" + sel + "</option>", "<option selected>" + sel + "</option>") + "</select></label>";
      }).join("") + "</div>";
  }

  function onSchedChange(e) {
    var d = e.target.dataset.day;
    if (d === undefined) return;
    var v = e.target.value;
    if (v) W.db.schedule[d] = [v]; else delete W.db.schedule[d];
    W.save();
    refresh();
  }

  // 루틴 이름 변경: 사이클은 rid로 참조하므로 순서에 영향 없음
  function renameRoutine(i) {
    var rt = W.db.routines[i];
    if (!rt) return;
    var input = $('[data-rename-input="' + i + '"]');
    var name = input ? input.value.trim() : "";
    if (!name) return alert("루틴 이름을 입력하세요.");
    if (name === rt.name) return;
    rt.name = name;
    W.save();
    refresh();
  }

  function renderList() {
    $("#rt-list").innerHTML = W.db.routines.length ? W.db.routines.map(function (rt, i) {
      var dayTag = rt.split && rt.split !== "custom" && rt.groups ? '<span class="badge">' + W.esc(rt.groups.join("/")) + "</span> " : "";
      return '<div class="rec">' + dayTag + '<b>' + W.esc(rt.name) + '</b> <span class="muted">(' + rt.exercises.length + "종목)</span>" +
        '<div class="muted">' + rt.exercises.map(function (x) { return W.esc(x.name) + " " + x.sets + "x" + x.reps + " @ " + W.fmt(x.weight) + "kg"; }).join(" / ") + "</div>" +
        '<div class="row" style="margin-top:6px">' +
        '<input type="text" data-rename-input="' + i + '" value="' + W.esc(rt.name) + '" style="min-width:180px">' +
        '<button class="btn small sub" data-rename="' + i + '">이름 변경</button>' +
        '<button class="btn small" data-load="' + i + '">이 루틴으로 기록 시작</button></div></div>';
    }).join("") : '<p class="muted">저장된 루틴이 없습니다.</p>';
  }

  function refresh() {
    $("#rt-select").innerHTML = W.db.routines.map(function (rt, i) { return "<option value=\"" + i + "\">" + W.esc(rt.name) + "</option>"; }).join("");
    renderCycle();
    renderEditor();
    renderSchedule();
    renderList();
  }

  function init() { shell(); refresh(); }

  return { init: init, refresh: refresh, advanceCycle: advanceCycle };
})();
