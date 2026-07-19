// ミニゲーム4種。各 startGameX(container, onComplete) 形式。onComplete() はクリア時に1回呼ばれる。

// ---- 1. こきゅうトレ(感情コントロール): 4サイクルの誘導呼吸 ----
function startBreathGame(el, onComplete) {
  const CYCLES = 4;
  const PHASES = [
    { label: "すって…", dur: 4000, cls: "inhale" },
    { label: "とめて",   dur: 2000, cls: "hold" },
    { label: "ゆっくり はいて…", dur: 6000, cls: "exhale" },
  ];
  let cycle = 0, phase = 0, timer = null;
  el.innerHTML = `
    <p class="game-lead">まるに合わせて、ゆっくりこきゅうしよう。<br>4回できたらクリア!</p>
    <div class="breath-stage"><div class="breath-circle" id="breathCircle"></div>
    <p class="breath-label" id="breathLabel">じゅんび…</p></div>
    <p class="game-sub" id="breathCount"></p>
    <button class="btn btn-primary" id="breathStart">はじめる</button>`;
  const circle = el.querySelector("#breathCircle");
  const label = el.querySelector("#breathLabel");
  const count = el.querySelector("#breathCount");
  el.querySelector("#breathStart").addEventListener("click", function () {
    this.remove();
    step();
  });
  function step() {
    if (cycle >= CYCLES) {
      label.textContent = "できた!こころが しずかになったね";
      circle.className = "breath-circle";
      onComplete();
      return;
    }
    const p = PHASES[phase];
    label.textContent = p.label;
    count.textContent = `${cycle + 1} / ${CYCLES} 回目`;
    circle.className = "breath-circle " + p.cls;
    circle.style.transitionDuration = p.dur + "ms";
    timer = setTimeout(() => {
      phase++;
      if (phase >= PHASES.length) { phase = 0; cycle++; }
      step();
    }, p.dur);
  }
  return () => clearTimeout(timer);
}

// ---- 2. がまんチャレンジ(自制心): 合図まで押さずにがまん ----
function startWaitGame(el, onComplete) {
  const ROUNDS = 3;
  let round = 0, ready = false, timer = null, startAt = 0;
  el.innerHTML = `
    <p class="game-lead">「いまだ!」が出るまで <strong>ぜったいに押しちゃダメ</strong>。<br>3回成功でクリア!</p>
    <button class="wait-pad" id="waitPad">じゅんびはいい?<br><span>ここを押してスタート</span></button>
    <p class="game-sub" id="waitMsg"></p>`;
  const pad = el.querySelector("#waitPad");
  const msg = el.querySelector("#waitMsg");
  let state = "idle"; // idle -> waiting -> go
  pad.addEventListener("click", () => {
    if (state === "idle") { beginRound(); return; }
    if (state === "waiting") {
      clearTimeout(timer);
      state = "idle";
      pad.className = "wait-pad fail";
      pad.innerHTML = "あっ、早すぎ!<br><span>もう一度おして再挑戦</span>";
      msg.textContent = "がまん、がまん…";
      return;
    }
    if (state === "go") {
      const ms = Math.round(performance.now() - startAt);
      round++;
      if (round >= ROUNDS) {
        state = "done";
        pad.className = "wait-pad clear";
        pad.innerHTML = `クリア!<br><span>はんのう ${ms}ミリびょう</span>`;
        msg.textContent = "がまんの力がきたえられた!";
        onComplete();
      } else {
        state = "idle";
        pad.className = "wait-pad";
        pad.innerHTML = `せいこう!(${round}/${ROUNDS})<br><span>おして次のラウンドへ</span>`;
        msg.textContent = `はんのう ${ms}ミリびょう`;
      }
    }
  });
  function beginRound() {
    state = "waiting";
    pad.className = "wait-pad waiting";
    pad.innerHTML = "まて……<br><span>まだ押しちゃダメ</span>";
    msg.textContent = "";
    timer = setTimeout(() => {
      state = "go";
      pad.className = "wait-pad go";
      pad.innerHTML = "いまだ!!<br><span>おせーっ!</span>";
      startAt = performance.now();
    }, 2000 + Math.random() * 4000);
  }
  return () => clearTimeout(timer);
}

// ---- 3. きおくカード(集中力): 8ペア神経すいじゃく ----
function startMemoryGame(el, onComplete) {
  const ICONS = ["🍎", "🚀", "🐸", "🎩", "🌵", "⚽", "🎁", "🐙"];
  const deck = [...ICONS, ...ICONS].sort(() => Math.random() - 0.5);
  let open = [], matched = 0, moves = 0, lock = false;
  el.innerHTML = `
    <p class="game-lead">同じ絵のペアを見つけよう!</p>
    <div class="memory-grid" id="memGrid"></div>
    <p class="game-sub" id="memMoves">めくった回数: 0</p>`;
  const grid = el.querySelector("#memGrid");
  const movesEl = el.querySelector("#memMoves");
  deck.forEach((icon, i) => {
    const card = document.createElement("button");
    card.className = "memory-card";
    card.dataset.icon = icon;
    card.setAttribute("aria-label", "カード" + (i + 1));
    card.innerHTML = `<span class="memory-face">?</span>`;
    card.addEventListener("click", () => flip(card));
    grid.appendChild(card);
  });
  function flip(card) {
    if (lock || card.classList.contains("open") || card.classList.contains("matched")) return;
    card.classList.add("open");
    card.querySelector(".memory-face").textContent = card.dataset.icon;
    open.push(card);
    if (open.length === 2) {
      moves++;
      movesEl.textContent = "めくった回数: " + moves;
      lock = true;
      const [a, b] = open;
      if (a.dataset.icon === b.dataset.icon) {
        a.classList.add("matched"); b.classList.add("matched");
        matched++;
        open = []; lock = false;
        if (matched === ICONS.length) {
          movesEl.textContent = `クリア! ${moves}回でぜんぶ見つけた!`;
          onComplete();
        }
      } else {
        setTimeout(() => {
          [a, b].forEach(c => { c.classList.remove("open"); c.querySelector(".memory-face").textContent = "?"; });
          open = []; lock = false;
        }, 700);
      }
    }
  }
  return () => {};
}

// ---- 4. だんどりパズル(計画性): 手順を正しい順にならべる ----
const PUZZLES = [
  { title: "カレーを作ろう", steps: ["ざいりょうを切る", "いためる", "水を入れてにこむ", "ルーをとかす", "もりつける"] },
  { title: "遠足のじゅんび", steps: ["もちものリストを書く", "リュックにつめる", "わすれものチェック", "早めにねる", "朝ごはんを食べて出発"] },
  { title: "自由研究をやりきる", steps: ["テーマを決める", "調べ方を考える", "実験・観察する", "けっかをまとめる", "発表のれんしゅう"] },
  { title: "たんじょう日会をひらく", steps: ["日にちを決める", "友だちをさそう", "かざりつけをする", "ケーキを用意する", "パーティー本番!"] },
  { title: "犬のさんぽ", steps: ["リードをつける", "水とふくろを持つ", "こうえんまで歩く", "うんちをかたづける", "帰って手をあらう"] },
];
function startPuzzleGame(el, onComplete) {
  const puzzle = PUZZLES[Math.floor(Math.random() * PUZZLES.length)];
  const shuffled = puzzle.steps.map((s, i) => ({ s, i })).sort(() => Math.random() - 0.5);
  let next = 0, miss = 0;
  el.innerHTML = `
    <p class="game-lead">「${puzzle.title}」<br>正しいじゅんばんにタップしよう!</p>
    <div class="puzzle-list" id="puzzleList"></div>
    <p class="game-sub" id="puzzleMsg">1番目はどれ?</p>`;
  const list = el.querySelector("#puzzleList");
  const msgEl = el.querySelector("#puzzleMsg");
  shuffled.forEach(item => {
    const btn = document.createElement("button");
    btn.className = "puzzle-step";
    btn.textContent = item.s;
    btn.addEventListener("click", () => {
      if (btn.classList.contains("ok")) return;
      if (item.i === next) {
        btn.classList.add("ok");
        btn.textContent = `${next + 1}. ${item.s}`;
        next++;
        if (next === puzzle.steps.length) {
          msgEl.textContent = miss === 0 ? "パーフェクト!だんどり名人!" : "クリア!じゅんばんマスター!";
          onComplete();
        } else {
          msgEl.textContent = `${next + 1}番目はどれ?`;
        }
      } else {
        miss++;
        btn.classList.add("ng");
        setTimeout(() => btn.classList.remove("ng"), 400);
        msgEl.textContent = "おしい!ちがうみたい";
      }
    });
    list.appendChild(btn);
  });
  return () => {};
}

const GAME_STARTERS = { breath: startBreathGame, wait: startWaitGame, memory: startMemoryGame, puzzle: startPuzzleGame };
