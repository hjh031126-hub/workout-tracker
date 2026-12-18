// 데이터 탭: CSV 내보내기 / JSON 백업 / 복원 / 전체 삭제
var DATA = (function () {
  var W = WT, $ = function (s) { return document.querySelector(s); };

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function csvCell(v) {
    var s = String(v === undefined || v === null ? "" : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(header, rows) {
    return "\uFEFF" + [header.join(",")].concat(rows.map(function (r) { return r.map(csvCell).join(","); })).join("\r\n");
  }

  function exportRecords() {
    var rows = [];
    W.db.records.slice().sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : a.id - b.id); })
      .forEach(function (r) {
        r.sets.forEach(function (s, i) {
          rows.push([r.date, r.start, r.end, r.part, r.name, i + 1, s.warmup ? "Y" : "N",
            s.weight, s.reps, s.rpe || "", s.done === false ? "N" : "Y", r.restSec, r.memo,
            r.cond ? r.cond.pre : "", r.cond ? r.cond.fatigue : "", r.cond ? r.cond.sleep : "", r.cond ? r.cond.sore : ""]);
        });
      });
    download("workout_records_" + W.todayStr() + ".csv",
      toCsv(["날짜", "시작", "종료", "부위", "종목", "세트번호", "준비세트", "중량(kg)", "반복", "RPE", "완료", "휴식(초)", "메모", "컨디션-전", "피로도", "수면", "근육통"], rows),
      "text/csv;charset=utf-8");
  }

  function exportBody() {
    var rows = W.db.body.map(function (b) {
      return [b.date, b.height, b.weight, b.muscle, b.fat, b.fatPct, b.bmi];
    });
    download("workout_body_" + W.todayStr() + ".csv",
      toCsv(["날짜", "키(cm)", "체중(kg)", "골격근량(kg)", "체지방량(kg)", "체지방률(%)", "BMI"], rows),
      "text/csv;charset=utf-8");
  }

  function backup() {
    download("workout_backup_" + W.todayStr() + ".json", JSON.stringify(W.db, null, 2), "application/json;charset=utf-8");
  }

  function restore(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(reader.result);
        if (!d || !Array.isArray(d.records)) throw new Error("백업 파일 형식이 올바르지 않습니다.");
        if (!confirm("현재 데이터를 이 백업 파일로 덮어쓸까요?")) return;
        var base = W.emptyDb();
        Object.keys(base).forEach(function (k) { if (d[k] === undefined) d[k] = base[k]; });
        localStorage.setItem(W.KEY, JSON.stringify(d));
        location.reload();
      } catch (err) { alert("복원 실패: " + err.message); }
    };
    reader.readAsText(file, "utf-8");
  }

  function clearAll() {
    if (!confirm("모든 운동 데이터(기록, 루틴, 신체 측정, 목표)를 삭제합니다. 되돌릴 수 없습니다.")) return;
    if (!confirm("정말 삭제할까요? 먼저 백업을 권장합니다.")) return;
    localStorage.removeItem(W.KEY);
    location.reload();
  }

  function shell() {
    $("#tab-data").innerHTML =
      '<div class="card"><h2>내보내기</h2><div class="row">' +
      '<button class="btn" id="dx-rec">운동 기록 CSV</button>' +
      '<button class="btn sub" id="dx-body">신체 측정 CSV</button>' +
      '<button class="btn sub" id="dx-backup">전체 백업 (JSON)</button></div>' +
      '<p class="muted">CSV는 Excel에서 열 수 있도록 UTF-8 BOM으로 저장됩니다. 리포트는 "리포트" 탭에서 HTML로 받을 수 있습니다.</p></div>' +
      '<div class="card"><h2>복원</h2><p class="muted">백업 JSON 파일을 선택하면 현재 데이터를 덮어씁니다.</p>' +
      '<input type="file" id="dx-restore" accept="application/json,.json"></div>' +
      '<div class="card"><h2>전체 삭제</h2><button class="btn danger" id="dx-clear">모든 데이터 삭제</button></div>';
    $("#dx-rec").onclick = exportRecords;
    $("#dx-body").onclick = exportBody;
    $("#dx-backup").onclick = backup;
    $("#dx-restore").onchange = function (e) { restore(e.target.files[0]); };
    $("#dx-clear").onclick = clearAll;
  }

  return { init: shell };
})();
