// 공통 저장소 / 날짜 / 계산 로직
var WT = (function () {
  var KEY = "workout_tracker_v2";
  var PARTS = ["가슴", "등", "어깨", "하체", "팔", "복근", "유산소", "전신", "기타"];

  function emptyDb() {
    return {
      records: [],     // 운동 기록 (세션 단위, 세트 포함)
      routines: [],    // 루틴 템플릿
      schedule: {},    // { "0": ["등","하체"], ... } 요일(0=일) 별 계획 부위 / 휴식은 빈 배열
      body: [],        // 신체 측정 { date, height, weight, muscle, fat, fatPct, bmi }
      goals: {},       // { weeklySessions, monthlySessions, weeklyVolume, bodyWeight, bodyFatPct, exGoals:{name:{weight,reps,sets}} }
      prLog: [],       // PR 갱신 이력 { date, name, type, prev, value }
      custom: [],      // 사용자 정의 종목 { name, part, equip }
      cycle: null,     // 분할 진행 { name, rids:[루틴 rid 순서], next:인덱스, lastDate, startedOn }
      nextId: 1
    };
  }

  var V1_KEY = "workout_tracker_v1";

  // 종목 이름으로 부위 찾기 (EXDB 우선, 없으면 기타)
  function partOf(name) {
    var e = (typeof EXDB !== "undefined") ? EXDB.find(name) : null;
    return e ? e.part : "기타";
  }

  // v1 기록을 v2 형식으로 정규화 (없는 필드는 기본값으로 채움)
  function migrateRecord(r, idx) {
    return {
      id: r.id || idx + 1,
      date: r.date,
      start: r.start || "",
      end: r.end || "",
      name: r.name,
      part: r.part || partOf(r.name),
      restSec: +r.restSec || 0,
      memo: r.memo || "",
      cond: r.cond || { pre: "", fatigue: "", sleep: "", sore: false },
      sets: (r.sets || []).map(function (s) {
        return {
          warmup: !!s.warmup,
          weight: +s.weight || 0,
          reps: +s.reps || 0,
          done: s.done !== false,
          rpe: s.rpe ? +s.rpe : null
        };
      })
    };
  }

  // v1 데이터를 v2 DB 형태로 변환 (v1 원본 키는 삭제하지 않음)
  function migrateV1(d) {
    var base = emptyDb();
    base.records = d.records.filter(function (r) { return r && r.date && r.name; })
      .map(migrateRecord);
    // v1 루틴: { name, exercise, sets:[{weight,reps}...] } -> v2: exercises:[{name,part,sets,reps,weight}]
    base.routines = Array.isArray(d.routines) ? d.routines.map(function (rt) {
      if (Array.isArray(rt.exercises)) {
        return { name: rt.name, split: "custom", exercises: rt.exercises };
      }
      var sets = Array.isArray(rt.sets) ? rt.sets : [];
      var first = sets[0] || {};
      return {
        name: rt.name, split: "custom",
        exercises: [{
          name: rt.exercise || "", part: rt.part || partOf(rt.exercise),
          sets: sets.length || 1, reps: +first.reps || 10, weight: +first.weight || 0
        }]
      };
    }) : [];
    base.body = Array.isArray(d.body) ? d.body : [];
    base.goals = d.goals || {};
    base.prLog = Array.isArray(d.prLog) ? d.prLog : [];
    base.custom = Array.isArray(d.custom) ? d.custom : [];
    base.nextId = base.records.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
    return base;
  }

  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.records)) {
        var base = emptyDb();
        Object.keys(base).forEach(function (k) { if (d[k] === undefined) d[k] = base[k]; });
        return d;
      }
    } catch (e) {}
    // v2 데이터가 없으면 v1 데이터를 한 번 이전
    try {
      var v1 = JSON.parse(localStorage.getItem(V1_KEY));
      if (v1 && Array.isArray(v1.records)) {
        var migrated = migrateV1(v1);
        localStorage.setItem(KEY, JSON.stringify(migrated));
        return migrated;
      }
    } catch (e2) {}
    return emptyDb();
  }
  var db = load();
  if (!db.nextId) db.nextId = db.records.reduce(function (m, r) { return Math.max(m, r.id || 0); }, 0) + 1;

  function save() { localStorage.setItem(KEY, JSON.stringify(db)); }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function dateOf(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function todayStr() { return dateOf(new Date()); }
  function parseDate(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parseDate(s); d.setDate(d.getDate() + n); return dateOf(d); }
  function fmt(n) { return String(Math.round(n * 10) / 10); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function pct(cur, prev) {
    if (!prev) return null;
    return (cur - prev) / prev * 100;
  }
  function pctHtml(cur, prev) {
    var p = pct(cur, prev);
    if (p === null) return '<span class="muted">비교 없음</span>';
    return '<span class="' + (p >= 0 ? "up" : "down") + '">' + (p >= 0 ? "+" : "") + fmt(p) + "%</span>";
  }

  // Epley 추정 1RM (실측 아님)
  function e1rm(w, r) {
    if (r <= 0) return 0;
    return r === 1 ? w : w * (1 + r / 30);
  }

  // 준비 세트 / 미수행 세트는 볼륨·PR 계산에서 제외
  function workSets(r) { return r.sets.filter(function (s) { return !s.warmup && s.done !== false; }); }
  function setVolume(s) { return (s.warmup || s.done === false) ? 0 : s.weight * s.reps; }
  function recVolume(r) { return r.sets.reduce(function (a, s) { return a + setVolume(s); }, 0); }
  function recMaxWeight(r) { return workSets(r).reduce(function (b, s) { return Math.max(b, s.weight); }, 0); }
  function recMaxReps(r) { return workSets(r).reduce(function (b, s) { return Math.max(b, s.reps); }, 0); }
  function recBest1RM(r) { return workSets(r).reduce(function (b, s) { return Math.max(b, e1rm(s.weight, s.reps)); }, 0); }
  function recDurationMin(r) {
    if (!r.start || !r.end) return 0;
    var a = r.start.split(":"), b = r.end.split(":");
    var m = (+b[0] * 60 + +b[1]) - (+a[0] * 60 + +a[1]);
    return m > 0 ? m : 0;
  }

  function recordsOfName(name) {
    return db.records.filter(function (r) { return r.name === name; })
      .sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : a.id - b.id); });
  }
  function lastRecordBefore(name, date) {
    var list = recordsOfName(name).filter(function (r) { return r.date < date; });
    return list.length ? list[list.length - 1] : null;
  }
  function sessionsOn(date) { return db.records.filter(function (r) { return r.date === date; }); }

  function setsText(r) {
    return r.sets.map(function (s) {
      var t = fmt(s.weight) + "kg x " + s.reps;
      if (s.warmup) t = "[준비] " + t;
      if (s.done === false) t += " (미수행)";
      if (s.rpe) t += " RPE" + s.rpe;
      return t;
    }).join(", ");
  }

  // 사용자 정의 종목 포함 전체 종목 목록 (부위 기준 객체 배열)
  function customByPart(part) { return db.custom.filter(function (c) { return !part || c.part === part; }); }

  return {
    db: db, save: save, KEY: KEY, PARTS: PARTS, emptyDb: emptyDb,
    todayStr: todayStr, dateOf: dateOf, parseDate: parseDate, addDays: addDays,
    fmt: fmt, num: num, esc: esc, pct: pct, pctHtml: pctHtml,
    e1rm: e1rm, workSets: workSets, setVolume: setVolume, recVolume: recVolume,
    recMaxWeight: recMaxWeight, recMaxReps: recMaxReps, recBest1RM: recBest1RM,
    recDurationMin: recDurationMin, recordsOfName: recordsOfName,
    lastRecordBefore: lastRecordBefore, sessionsOn: sessionsOn, setsText: setsText,
    customByPart: customByPart
  };
})();
