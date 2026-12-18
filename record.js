// 기록 입력: 부위 -> 종목 선택, 세트/RPE/컨디션, 타이머, PR 판정
var REC = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };
  var editingId = null, formSets = [], timerId = null, timerLeft = 0;

  function opts(n, sel) {
    var s = '<option value="">-</option>';
    for (var i = 1; i <= n; i++) s += "<option" + (+sel === i ? " selected" : "") + ">" + i + "</option>";
    return s;
  }

  function shell() {
    $("#tab-record").innerHTML =
      '<div class="card"><div id="queue"></div><h2>운동 기록 입력</h2><div class="grid">' +
      '<label>날짜<input type="date" id="f-date"></label>' +
      '<label>시작<span class="row"><input type="time" id="f-start"><button class="btn small sub" id="b-start">지금</button></span></label>' +
      '<label>종료<span class="row"><input type="time" id="f-end"><button class="btn small sub" id="b-end">지금</button></span></label>' +
      '<label>부위<select id="f-part"></select></label>' +
      '<label>종목<select id="f-ex"></select></label>' +
      '<label>휴식(초)<input type="number" id="f-rest" value="90" min="0"></label></div>' +
      '<div class="rec muted" id="f-info" style="margin-top:10px"></div>' +
      '<h3>컨디션</h3><div class="grid">' +
      '<label>운동 전 컨디션(1~5)<select id="c-pre">' + opts(5) + '</select></label>' +
      '<label>피로도(1~5)<select id="c-fat">' + opts(5) + '</select></label>' +
      '<label>수면(시간)<input type="number" id="c-sleep" step="0.5" min="0"></label>' +
      '<label class="inline"><input type="checkbox" id="c-sore"> 근육통 있음</label></div>' +
      '<h3>세트 기록 <span class="muted">(준비 세트는 볼륨/PR 제외)</span></h3>' +
      '<div id="sets"></div>' +
      '<div class="row"><button class="btn sub" id="b-add">세트 추가</button><span class="muted" id="v-info"></span></div>' +
      '<div class="rec" id="prev-info" style="margin-top:8px"></div>' +
      '<h3>휴식 타이머</h3><div class="row"><button class="btn" id="t-start">휴식 시작</button>' +
      '<button class="btn sub" id="t-stop">중지</button><span id="t-view" style="font-size:18px;font-weight:bold"></span></div>' +
      '<h3>메모 (자세 / 불편함 / 다음 개선점)</h3><textarea id="f-memo"></textarea>' +
      '<div class="row" style="margin-top:10px"><button class="btn" id="b-save">저장</button>' +
      '<button class="btn sub" id="b-reset">초기화</button><span class="muted" id="edit-state"></span></div></div>' +
      '<div class="card"><h2>오늘 기록 (<span id="today-label"></span>)</h2><div id="today-list"></div></div>';
    bind();
  }

  function exercisesOf(part) {
    var names = EXDB.byPart(part).map(function (e) { return e.name; });
    W.customByPart(part).forEach(function (c) { names.push(c.name); });
    return names;
  }

  function fillParts() {
    $("#f-part").innerHTML = W.PARTS.map(function (p) { return "<option>" + p + "</option>"; }).join("");
    fillExercises();
  }

  function fillExercises() {
    var part = $("#f-part").value || W.PARTS[0];
    $("#f-ex").innerHTML = '<option value="">종목 선택</option>' +
      exercisesOf(part).map(function (n) { return "<option>" + W.esc(n) + "</option>"; }).join("");
    showInfo();
  }

  function showInfo() {
    var name = $("#f-ex").value;
    var e = EXDB.find(name) || W.db.custom.filter(function (c) { return c.name === name; })[0];
    if (!e) {
      $("#f-info").innerHTML = "종목을 선택하면 자극 부위와 수행 방법이 표시됩니다.";
    } else {
      $("#f-info").innerHTML = "<b>" + W.esc(name) + "</b> | 기구: " + W.esc(e.equip) +
        (e.main ? " | 주요 자극: " + W.esc(e.main) : "") + (e.sub ? " | 보조: " + W.esc(e.sub) : "") +
        (e.how ? "<br>" + W.esc(e.how) : "");
    }
    renderPrev();
  }

  function renderSets() {
    $("#sets").innerHTML = formSets.map(function (s, i) {
      return '<div class="set-row">' +
        '<select data-i="' + i + '" data-k="warmup"><option value="0"' + (!s.warmup ? " selected" : "") + ">본 세트</option>" +
        '<option value="1"' + (s.warmup ? " selected" : "") + ">준비 세트</option></select>" +
        '<input type="number" step="1" min="0" data-i="' + i + '" data-k="weight" value="' + s.weight + '" placeholder="중량(kg)">' +
        '<input type="number" data-i="' + i + '" data-k="reps" value="' + s.reps + '" placeholder="반복">' +
        '<select data-i="' + i + '" data-k="rpe">' + opts(10, s.rpe).replace('<option value="">-</option>', '<option value="">RPE</option>') + "</select>" +
        '<label class="inline"><input type="checkbox" data-i="' + i + '" data-k="done"' + (s.done !== false ? " checked" : "") + "> 완료</label>" +
        '<button class="btn small danger" data-del="' + i + '">삭제</button></div>';
    }).join("");
    var vol = formSets.reduce(function (a, s) { return a + W.setVolume(s); }, 0);
    $("#v-info").textContent = "입력 볼륨: " + W.fmt(vol) + " kg";
  }

  // 점진적 과부하 규칙 기반 추천
  function suggest(name) {
    var recs = W.recordsOfName(name).filter(function (r) { return W.workSets(r).length; });
    if (!recs.length) return "";
    var last = recs[recs.length - 1], ws = W.workSets(last), c = last.cond || {};
    var maxW = W.recMaxWeight(last), maxR = Math.max.apply(null, ws.map(function (s) { return s.reps; }));
    if (+c.fatigue >= 4 || c.sore) return maxW + "kg x " + maxR + "회 유지 (직전 피로도/근육통 높음)";
    if (ws.every(function (s) { return s.reps >= 10 && s.weight === maxW; })) return (maxW + 1) + "kg x 8~10회 (중량 증가 제안)";
    return maxW + "kg x " + (maxR + 1) + "회 (반복 증가 제안)";
  }

  function renderPrev() {
    var name = $("#f-ex").value;
    if (!name) { $("#prev-info").innerHTML = ""; return; }
    var prev = W.lastRecordBefore(name, $("#f-date").value || W.todayStr());
    if (!prev) { $("#prev-info").innerHTML = '<span class="muted">이전 기록이 없습니다.</span>'; return; }
    var sug = suggest(name);
    $("#prev-info").innerHTML = "<b>이전 기록 (" + prev.date + ")</b>: " + W.esc(W.setsText(prev)) +
      "<br>볼륨 " + W.fmt(W.recVolume(prev)) + "kg | 추정 1RM " + W.fmt(W.recBest1RM(prev)) + "kg" +
      (sug ? "<br><b>다음 목표 추천:</b> " + W.esc(sug) : "");
  }

  function nowHM() {
    var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function startTimer() {
    stopTimer();
    timerLeft = W.num($("#f-rest").value) || 90;
    timerId = setInterval(function () {
      timerLeft--;
      $("#t-view").textContent = timerLeft > 0 ? timerLeft + "초" : "휴식 종료!";
      if (timerLeft <= 0) { stopTimer(); alert("휴식 종료! 다음 세트를 시작하세요."); }
    }, 1000);
    $("#t-view").textContent = timerLeft + "초";
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }

  function bind() {
    $("#f-part").onchange = fillExercises;
    $("#f-ex").onchange = showInfo;
    $("#f-date").onchange = renderPrev;
    $("#b-start").onclick = function () { $("#f-start").value = nowHM(); };
    $("#b-end").onclick = function () { $("#f-end").value = nowHM(); };
    $("#b-add").onclick = function () {
      var work = formSets.filter(function (s) { return !s.warmup; });
      var last = work.length ? work[work.length - 1] : { weight: 0, reps: 0 };
      formSets.push({ warmup: false, weight: last.weight, reps: last.reps, done: true, rpe: "" });
      renderSets();
    };
    $("#sets").addEventListener("input", function (e) {
      var t = e.target, i = +t.dataset.i, k = t.dataset.k;
      if (k === undefined) return;
      if (k === "done") formSets[i].done = t.checked;
      else if (k === "rpe") formSets[i].rpe = t.value;
      else if (k === "weight" || k === "reps") formSets[i][k] = W.num(t.value);
      renderSets();
    });
    $("#sets").addEventListener("change", function (e) {
      var t = e.target;
      if (t.dataset.k === "warmup") { formSets[+t.dataset.i].warmup = t.value === "1"; renderSets(); }
    });
    $("#sets").addEventListener("click", function (e) {
      if (e.target.dataset.del !== undefined) { formSets.splice(+e.target.dataset.del, 1); renderSets(); }
    });
    $("#t-start").onclick = startTimer;
    $("#t-stop").onclick = stopTimer;
    $("#b-save").onclick = save;
    $("#b-reset").onclick = resetForm;
  }

  function resetForm() {
    editingId = null;
    $("#f-date").value = W.todayStr();
    $("#f-start").value = ""; $("#f-end").value = "";
    $("#f-rest").value = "90"; $("#f-memo").value = "";
    $("#c-pre").value = ""; $("#c-fat").value = ""; $("#c-sleep").value = ""; $("#c-sore").checked = false;
    $("#edit-state").textContent = "";
    formSets = [{ warmup: true, weight: 0, reps: 0, done: true, rpe: "" }, { warmup: false, weight: 0, reps: 0, done: true, rpe: "" }];
    renderSets();
    renderPrev();
  }

  // 저장 전 기존 기록 대비 신기록 판정 후 PR 로그 기록
  function checkPR(rec) {
    var others = W.db.records.filter(function (r) { return r.name === rec.name && r.id !== rec.id; });
    var msgs = [];
    var metrics = [
      { k: "최고 중량", f: W.recMaxWeight, u: "kg" },
      { k: "최대 반복", f: W.recMaxReps, u: "회" },
      { k: "최대 볼륨", f: W.recVolume, u: "kg" },
      { k: "추정 1RM", f: W.recBest1RM, u: "kg" }
    ];
    metrics.forEach(function (m) {
      var prev = others.reduce(function (b, r) { return Math.max(b, m.f(r)); }, 0);
      var cur = m.f(rec);
      if (others.length && cur > prev && cur > 0) {
        msgs.push(m.k + " " + W.fmt(cur) + m.u + " (이전 " + W.fmt(prev) + m.u + ")");
        W.db.prLog.push({ date: rec.date, name: rec.name, type: m.k, prev: prev, value: cur });
      }
    });
    return msgs;
  }

  function save() {
    var name = $("#f-ex").value;
    if (!name) return alert("부위와 종목을 선택하세요.");
    if (!formSets.length) return alert("세트를 하나 이상 입력하세요.");
    var rec = {
      id: editingId !== null ? editingId : W.db.nextId++,
      date: $("#f-date").value || W.todayStr(),
      start: $("#f-start").value, end: $("#f-end").value,
      name: name, part: $("#f-part").value,
      restSec: W.num($("#f-rest").value),
      memo: $("#f-memo").value,
      cond: { pre: $("#c-pre").value, fatigue: $("#c-fat").value, sleep: $("#c-sleep").value, sore: $("#c-sore").checked },
      sets: formSets.map(function (s) {
        return { warmup: !!s.warmup, weight: W.num(s.weight), reps: W.num(s.reps), done: s.done !== false, rpe: s.rpe ? +s.rpe : null };
      })
    };
    if (editingId !== null) W.db.records = W.db.records.map(function (r) { return r.id === editingId ? rec : r; });
    else W.db.records.push(rec);
    var prs = checkPR(rec);
    W.save();
    var inQueue = queue !== null && editingId === null;
    if (inQueue) {
      // 루틴 대기열: 다음 종목으로 자동 이동 (기록 탭은 다음 종목 값으로 채워짐)
      queue.items[queue.cur].recordId = rec.id;
      advanceQueue();
    } else {
      resetForm();
    }
    refreshAll();
    alert("저장되었습니다." + (prs.length ? "\n\n신기록!\n- " + prs.join("\n- ") : ""));
  }

  function editRecord(id) {
    var r = W.db.records.find(function (x) { return x.id === id; });
    if (!r) return;
    showTab("record");
    editingId = id;
    $("#f-date").value = r.date;
    $("#f-start").value = r.start || ""; $("#f-end").value = r.end || "";
    $("#f-part").value = r.part; fillExercises();
    $("#f-ex").value = r.name; showInfo();
    $("#f-rest").value = r.restSec; $("#f-memo").value = r.memo || "";
    var c = r.cond || {};
    $("#c-pre").value = c.pre || ""; $("#c-fat").value = c.fatigue || "";
    $("#c-sleep").value = c.sleep || ""; $("#c-sore").checked = !!c.sore;
    formSets = r.sets.map(function (s) { return Object.assign({}, s, { rpe: s.rpe || "" }); });
    $("#edit-state").textContent = "수정 모드 (저장 시 덮어씀)";
    renderSets();
  }

  // 복사: 세트/종목만 가져오고 날짜·시간·메모·컨디션은 비움
  function copyRecord(id) {
    var r = W.db.records.find(function (x) { return x.id === id; });
    if (!r) return;
    showTab("record");
    resetForm();
    $("#f-part").value = r.part; fillExercises();
    $("#f-ex").value = r.name; showInfo();
    $("#f-rest").value = r.restSec;
    formSets = r.sets.map(function (s) { return Object.assign({}, s, { rpe: s.rpe || "" }); });
    $("#edit-state").textContent = "이전 기록 복사됨 (새 기록으로 저장)";
    renderSets();
  }

  // 루틴 여러 종목을 순서대로 기록하기 위한 대기열
  var queue = null; // { name, items: [{name, part, sets, reps, weight, done}], cur }

  function startRoutine(rt, opt) {
    showTab("record");
    queue = {
      name: rt.name,
      rid: opt && opt.rid ? opt.rid : null,
      items: rt.exercises.map(function (x) {
        return { name: x.name, part: x.part, sets: x.sets, reps: x.reps, weight: x.weight, done: false };
      }),
      cur: 0
    };
    loadQueueItem(0);
  }

  function loadQueueItem(i) {
    var it = queue.items[i];
    queue.cur = i;
    resetForm();
    $("#f-part").value = it.part || W.PARTS[0];
    fillExercises();
    $("#f-ex").value = it.name; showInfo();
    formSets = [];
    for (var k = 0; k < (it.sets || 1); k++) {
      formSets.push({ warmup: false, weight: it.weight || 0, reps: it.reps || 0, done: true, rpe: "" });
    }
    renderSets();
    renderQueue();
  }

  function renderQueue() {
    if (!queue) { $("#queue").innerHTML = ""; return; }
    var done = queue.items.filter(function (x) { return x.done; }).length;
    $("#queue").innerHTML = '<div class="rec"><div class="row" style="justify-content:space-between">' +
      "<b>루틴: " + W.esc(queue.name) + "</b><span class=\"muted\">" + done + "/" + queue.items.length + " 완료</span>" +
      '<button class="btn small sub" id="q-stop">루틴 종료</button></div>' +
      '<div class="row" style="margin-top:6px">' + queue.items.map(function (x, i) {
        var cls = i === queue.cur ? "btn small" : "btn small sub";
        return '<button class="' + cls + '" data-q="' + i + '">' + (x.done ? "✔ " : "") + (i + 1) + ". " + W.esc(x.name) + "</button>";
      }).join("") + "</div></div>";
    $("#q-stop").onclick = function () { queue = null; renderQueue(); };
  }

  // 저장 후 대기열이 있으면 다음 미완료 종목을 자동으로 불러옴
  function advanceQueue() {
    if (!queue) return;
    queue.items[queue.cur].done = true;
    var next = queue.items.findIndex(function (x) { return !x.done; });
    if (next >= 0) loadQueueItem(next);
    else {
      // 모든 종목 완료 -> 분할 사이클을 다음 일차로 진행
      var finished = queue.name, rid = queue.rid;
      queue = null;
      if (rid) ROUTINE.advanceCycle(rid);
      renderQueue();
      refreshAll();
      alert("'" + finished + "' 완료! " + (rid ? "다음 분할 차례로 넘어갔습니다." : ""));
    }
  }

  function loadTemplate(rt) {
    showTab("record");
    resetForm();
    $("#f-part").value = rt.part || W.PARTS[0];
    fillExercises();
    $("#f-ex").value = rt.exercise; showInfo();
    formSets = (rt.sets && rt.sets.length ? rt.sets : [{ weight: 0, reps: 0 }]).map(function (s) {
      return { warmup: false, weight: s.weight, reps: s.reps, done: true, rpe: "" };
    });
    $("#edit-state").textContent = "루틴 불러옴: " + rt.name;
    renderSets();
  }

  function deleteRecord(id) {
    if (!confirm("이 기록을 삭제할까요?")) return;
    W.db.records = W.db.records.filter(function (r) { return r.id !== id; });
    W.save();
    refreshAll();
  }

  function recordCard(r) {
    var ws = W.workSets(r);
    var rpes = r.sets.filter(function (s) { return s.rpe; }).map(function (s) { return s.rpe; });
    var avgRpe = rpes.length ? W.fmt(rpes.reduce(function (a, b) { return a + b; }, 0) / rpes.length) : "-";
    var dur = W.recDurationMin(r);
    return '<div class="rec"><div class="row" style="justify-content:space-between"><b>' + W.esc(r.name) + '</b> ' +
      '<span class="badge">' + W.esc(r.part) + "</span>" +
      '<span class="muted">' + W.esc(r.date) + " " + W.esc(r.start) + (r.end ? "~" + W.esc(r.end) : "") + (dur ? " (" + dur + "분)" : "") + "</span></div>" +
      '<div style="margin:6px 0">' + W.esc(W.setsText(r)) + "</div>" +
      '<div class="muted">본 세트 ' + ws.length + " | 볼륨 " + W.fmt(W.recVolume(r)) + "kg | 추정1RM " + W.fmt(W.recBest1RM(r)) +
      "kg | 평균 RPE " + avgRpe + " | 휴식 " + r.restSec + "초</div>" +
      (r.memo ? '<div class="muted" style="white-space:pre-wrap;margin-top:4px">메모: ' + W.esc(r.memo) + "</div>" : "") +
      '<div class="row" style="margin-top:8px">' +
      '<button class="btn small sub" data-act="edit" data-id="' + r.id + '">수정</button>' +
      '<button class="btn small sub" data-act="copy" data-id="' + r.id + '">복사</button>' +
      '<button class="btn small danger" data-act="del" data-id="' + r.id + '">삭제</button></div></div>';
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-act]") : null;
    if (!b) return;
    var id = +b.dataset.id;
    if (b.dataset.act === "edit") editRecord(id);
    if (b.dataset.act === "copy") copyRecord(id);
    if (b.dataset.act === "del") deleteRecord(id);
  });

  function renderToday() {
    var t = W.todayStr();
    $("#today-label").textContent = t;
    var list = W.sessionsOn(t);
    if (!list.length) { $("#today-list").innerHTML = '<p class="muted">오늘 기록이 없습니다.</p>'; return; }
    var sum = list.reduce(function (a, r) { return a + W.recVolume(r); }, 0);
    $("#today-list").innerHTML = "<p>오늘 총 볼륨: <b>" + W.fmt(sum) + " kg</b> (" + list.length + "종목)</p>" +
      list.map(recordCard).join("");
  }

  function init() { shell(); fillParts(); resetForm(); }

  // 대기열 칩 클릭: 해당 종목으로 이동 (저장 전 입력은 버려짐)
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-q]") : null;
    if (!b || !queue) return;
    loadQueueItem(+b.dataset.q);
  });

  return { init: init, renderToday: renderToday, recordCard: recordCard, loadTemplate: loadTemplate, fillParts: fillParts, startRoutine: startRoutine };
})();
