// 진입점: 탭 생성 / 탭 전환 / 모듈 초기화
var TABS = [
  { id: "record", label: "기록", mod: function () { return REC; } },
  { id: "history", label: "기록 조회", mod: function () { return HIST; } },
  { id: "library", label: "종목 정보", mod: function () { return EXLIB; } },
  { id: "routine", label: "루틴", mod: function () { return ROUTINE; } },
  { id: "calendar", label: "캘린더", mod: function () { return CAL; } },
  { id: "progress", label: "성장", mod: function () { return PROG; } },
  { id: "report", label: "통계·리포트", mod: function () { return REPORT; } },
  { id: "body", label: "신체·목표", mod: function () { return BODY; } },
  { id: "data", label: "데이터", mod: function () { return DATA; } }
];

var initialized = {};

function showTab(name) {
  var tab = TABS.filter(function (t) { return t.id === name; })[0];
  if (!tab) return;
  document.querySelectorAll("nav button").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === name);
  });
  document.querySelectorAll(".tab").forEach(function (t) {
    t.classList.toggle("active", t.id === "tab-" + name);
  });
  // 탭 최초 진입 시 화면 구성, 이후에는 해당 탭만 갱신
  var mod = tab.mod();
  if (!initialized[name]) {
    mod.init();
    initialized[name] = true;
  }
  if (mod.render) mod.render();
  if (name === "record") REC.renderToday();
}

// 데이터 변경 후 현재 탭을 다시 그림
function refreshAll() {
  var active = document.querySelector(".tab.active");
  if (!active) return;
  var name = active.id.replace("tab-", "");
  if (name === "record") { REC.renderToday(); return; }
  var mod = TABS.filter(function (t) { return t.id === name; })[0].mod();
  if (initialized[name] && mod.render) mod.render();
}

// 히어로 배경 사진: img/hero.jpg 파일이 있으면 적용 (없으면 그라데이션만 표시)
// 사진은 직접 준비해 img 폴더에 넣어 주세요. 출처와 라이선스는 파일 옆 credit.txt에 적어 두면 됩니다.
function applyHeroPhoto() {
  var hero = document.getElementById("hero");
  var img = new Image();
  img.onload = function () {
    hero.classList.add("has-photo");
    hero.style.backgroundImage = "linear-gradient(120deg, rgba(15,23,42,.92) 30%, rgba(30,58,138,.55)), url('img/hero.jpg')";
    document.getElementById("photo-credit").textContent = "Photo: img/credit.txt 참고";
  };
  img.src = "img/hero.jpg";
}

(function boot() {
  applyHeroPhoto();
  var nav = document.getElementById("nav");
  nav.innerHTML = TABS.map(function (t) {
    return '<button data-tab="' + t.id + '">' + t.label + "</button>";
  }).join("");
  nav.addEventListener("click", function (e) {
    if (e.target.dataset.tab) showTab(e.target.dataset.tab);
  });
  // 종목 목록(EXDB)은 기록 탭 초기화가 쓰므로 먼저 준비된 상태여야 함
  showTab("record");
})();
