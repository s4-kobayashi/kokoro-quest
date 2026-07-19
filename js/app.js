// ココロクエスト アプリ本体: 画面ルーター + 各画面レンダリング
(function () {
  const state = loadState();
  ensureDaily(state);
  const XP = { quizBest: 15, quiz: 8, mission: 15, journal: 12, game: 15 };
  let gameCleanup = null;
  let currentGame = null;
  const app = document.getElementById("app");

  // ---- ココロン SVG(5段階進化) ----
  function buddySVG(stage) {
    const bodies = [
      // 0 たまご
      `<ellipse cx="60" cy="70" rx="38" ry="44" fill="#FFF" stroke="var(--yoru)" stroke-width="3"/>
       <path d="M30 62 l12 10 12-12 12 12 12-10" fill="none" stroke="var(--himawari)" stroke-width="3" stroke-linecap="round"/>
       <circle cx="50" cy="80" r="3" fill="var(--yoru)"/><circle cx="70" cy="80" r="3" fill="var(--yoru)"/>`,
      // 1 ひなココロン
      `<circle cx="60" cy="70" r="40" fill="var(--himawari)" stroke="var(--yoru)" stroke-width="3"/>
       <circle cx="47" cy="64" r="4" fill="var(--yoru)"/><circle cx="73" cy="64" r="4" fill="var(--yoru)"/>
       <path d="M52 82 q8 8 16 0" fill="none" stroke="var(--yoru)" stroke-width="3" stroke-linecap="round"/>
       <path d="M55 32 q5 -12 10 0" fill="none" stroke="var(--yoru)" stroke-width="3" stroke-linecap="round"/>`,
      // 2 わかばココロン
      `<circle cx="60" cy="72" r="42" fill="var(--wakaba)" stroke="var(--yoru)" stroke-width="3"/>
       <circle cx="46" cy="66" r="4" fill="var(--yoru)"/><circle cx="74" cy="66" r="4" fill="var(--yoru)"/>
       <path d="M50 84 q10 10 20 0" fill="none" stroke="var(--yoru)" stroke-width="3" stroke-linecap="round"/>
       <path d="M60 30 q-2 -14 -14 -14 q10 -2 14 6 q4 -8 14 -6 q-12 0 -14 14" fill="var(--wakaba)" stroke="var(--yoru)" stroke-width="2.5" stroke-linejoin="round"/>`,
      // 3 そらとぶココロン
      `<circle cx="60" cy="72" r="42" fill="var(--sora)" stroke="var(--yoru)" stroke-width="3"/>
       <path d="M18 66 q-12 -10 2 -18 q-2 10 8 12z" fill="#FFF" stroke="var(--yoru)" stroke-width="2.5"/>
       <path d="M102 66 q12 -10 -2 -18 q2 10 -8 12z" fill="#FFF" stroke="var(--yoru)" stroke-width="2.5"/>
       <circle cx="46" cy="66" r="4" fill="var(--yoru)"/><circle cx="74" cy="66" r="4" fill="var(--yoru)"/>
       <path d="M48 84 q12 12 24 0" fill="none" stroke="var(--yoru)" stroke-width="3" stroke-linecap="round"/>`,
      // 4 キングココロン
      `<circle cx="60" cy="74" r="42" fill="var(--yuyake)" stroke="var(--yoru)" stroke-width="3"/>
       <path d="M38 36 l6 -16 8 10 8 -14 8 14 8 -10 6 16z" fill="var(--himawari)" stroke="var(--yoru)" stroke-width="2.5" stroke-linejoin="round"/>
       <circle cx="46" cy="70" r="4" fill="var(--yoru)"/><circle cx="74" cy="70" r="4" fill="var(--yoru)"/>
       <path d="M46 86 q14 14 28 0" fill="none" stroke="var(--yoru)" stroke-width="3" stroke-linecap="round"/>
       <circle cx="34" cy="82" r="5" fill="#FFF" opacity="0.6"/><circle cx="86" cy="82" r="5" fill="#FFF" opacity="0.6"/>`,
    ];
    return `<svg viewBox="0 0 120 125" width="120" height="125" role="img" aria-label="相棒キャラ ココロン">${bodies[stage]}</svg>`;
  }
  const STAGE_NAMES = ["たまご", "ひなココロン", "わかばココロン", "そらとぶココロン", "キングココロン"];

  // ---- セレブレーション(Signature: 1回だけの spring) ----
  const celebrateQueue = [];
  let celebrating = false;
  function celebrate(title, sub) {
    celebrateQueue.push({ title, sub });
    if (!celebrating) nextCelebrate();
  }
  function nextCelebrate() {
    const item = celebrateQueue.shift();
    if (!item) { celebrating = false; return; }
    celebrating = true;
    const ov = document.createElement("div");
    ov.className = "celebrate-overlay";
    ov.innerHTML = `
      <div class="celebrate-box">
        <div class="celebrate-buddy">${buddySVG(evolutionStage(state.level))}</div>
        <p class="celebrate-title">${item.title}</p>
        <p class="celebrate-sub">${item.sub || ""}</p>
        <button class="btn btn-primary" id="celebrateOk">やったー!</button>
      </div>`;
    document.body.appendChild(ov);
    ov.querySelector("#celebrateOk").addEventListener("click", () => { ov.remove(); nextCelebrate(); });
    ov.querySelector("#celebrateOk").focus();
  }

  // ---- 共通: XP付与+バッジ+完了チェックをまとめて ----
  function grantXP(amount, skill, questType) {
    const res = addXP(state, amount, skill);
    let questMsg = "";
    if (questType) {
      const q = completeQuest(state, questType);
      if (q.isQuestClear) {
        questMsg = "きょうのクエスト クリア!";
        if (q.streakEvent === "continue" || q.streakEvent === "start") celebrate(`${state.streak.cur}日 れんぞく!`, "毎日つづけててえらい!🔥");
        if (q.streakEvent === "omamori") celebrate("おまもりが みんなを守った!", "れんぞく記録はつづいてるよ");
      }
    }
    if (res.leveled) celebrate(`レベル ${res.newLevel} になった!`, res.evolved ? `ココロンが「${STAGE_NAMES[evolutionStage(res.newLevel)]}」に進化!` : "");
    checkBadges(state).forEach(b => celebrate(`バッジかくとく ${b.icon}`, `「${b.name}」 ${b.desc}`));
    return questMsg;
  }

  // ---- ルーター ----
  const screens = {};
  let current = null;
  function go(name, param) {
    if (gameCleanup) { gameCleanup(); gameCleanup = null; }
    current = name;
    app.className = "app screen-" + name;
    screens[name](param);
    document.querySelectorAll(".tabbar button").forEach(b => {
      b.setAttribute("aria-current", b.dataset.tab === tabOf(name) ? "page" : "false");
    });
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function tabOf(name) {
    if (["home", "quiz", "mission", "journal", "game"].includes(name)) return "home";
    if (name === "play") return "play";
    if (name === "record") return "record";
    return "zukan";
  }

  const QUEST_META = {
    quiz:    { icon: "❓", label: "こころクイズ" },
    mission: { icon: "🎯", label: "リアルミッション" },
    journal: { icon: "📖", label: "きもちにっき" },
    game:    { icon: "🕹️", label: "ミニゲーム" },
  };

  // ---- ホーム ----
  screens.home = function () {
    ensureDaily(state);
    const lv = levelFromXP(state.xp);
    const stage = evolutionStage(state.level);
    const doneCount = state.daily.quests.filter(q => q.done).length;
    const greet = doneCount === 3 ? "きょうのクエスト ぜんぶクリア!また明日ね!"
      : doneCount > 0 ? "その調子!のこりのクエストもやってみよう"
      : "きょうのクエストが とどいてるよ!";
    app.innerHTML = `
      <header class="top">
        <div class="top-level"><span class="lv-num">Lv.${state.level}</span>
          <div class="xpbar" role="progressbar" aria-valuemin="0" aria-valuemax="${lv.need || 1}" aria-valuenow="${lv.rest}" aria-label="つぎのレベルまで">
            <div class="xpbar-fill" style="width:${lv.need ? Math.round(lv.rest / lv.need * 100) : 100}%"></div>
          </div></div>
        <div class="top-streak" title="れんぞく日数">🔥<b>${state.streak.cur}</b>${state.streak.omamori > 0 ? "<span class='omamori' title='おまもり'>🧿</span>" : ""}</div>
      </header>
      <section class="buddy-zone">
        <div class="buddy">${buddySVG(stage)}</div>
        <p class="buddy-name">${STAGE_NAMES[stage]}</p>
        <p class="buddy-say">${greet}</p>
      </section>
      <section class="quests" aria-label="きょうのクエスト">
        <h1 class="quests-title">きょうのクエスト</h1>
        <div id="questList"></div>
      </section>
      <p class="date-note">${getToday()}</p>`;
    const list = app.querySelector("#questList");
    state.daily.quests.forEach((q, i) => {
      const meta = QUEST_META[q.type];
      let name = meta.label;
      if (q.type === "game") name = GAME_DEFS[q.refId].label;
      const btn = document.createElement("button");
      btn.className = "quest-card" + (q.done ? " done" : "");
      btn.style.animationDelay = (0.3 + i * 0.1) + "s";
      btn.innerHTML = `<span class="quest-icon">${q.done ? "✅" : meta.icon}</span>
        <span class="quest-body"><b>${name}</b><small>${q.done ? "クリア!" : "タップしてスタート"}</small></span>`;
      if (!q.done) btn.addEventListener("click", () => {
        if (q.type === "game") go("game", q.refId); else go(q.type, q.refId);
      });
      else btn.disabled = true;
      list.appendChild(btn);
    });
    if (claimLoginBonus(state)) {
      const t = document.createElement("p");
      t.className = "toast";
      t.textContent = "ログインボーナス +5XP!";
      app.appendChild(t);
      setTimeout(() => t.remove(), 2600);
    }
  };

  // ---- クイズ ----
  screens.quiz = function (refId) {
    let quiz = refId ? QUIZZES.find(q => q.id === refId) : null;
    if (!quiz) {
      const unseen = QUIZZES.filter(q => !state.quizSeen[q.id]);
      const pool = unseen.length ? unseen : QUIZZES;
      quiz = pool[Math.floor(Math.random() * pool.length)];
    }
    const isDaily = !!refId;
    const sk = SKILLS[quiz.skill];
    app.innerHTML = `
      <header class="page-head"><button class="btn-back" id="back" aria-label="もどる">←</button>
        <span class="skill-chip" style="--chip:${sk.color}">${sk.label}</span></header>
      <section class="quiz">
        <h1 class="quiz-q">${quiz.q}</h1>
        <div class="quiz-choices" id="choices"></div>
        <div class="quiz-result" id="result" hidden>
          <p class="quiz-why" id="why"></p>
          <p class="quiz-xp" id="gotxp"></p>
          <button class="btn btn-primary" id="next">つぎへ</button>
        </div>
      </section>`;
    app.querySelector("#back").addEventListener("click", () => go("home"));
    const choicesEl = app.querySelector("#choices");
    quiz.c.forEach((c, i) => {
      const b = document.createElement("button");
      b.className = "choice";
      b.textContent = c;
      b.addEventListener("click", () => answer(i, b));
      choicesEl.appendChild(b);
    });
    function answer(i, btn) {
      if (app.querySelector("#result").hidden === false) return;
      const best = i === quiz.best;
      state.quizSeen[quiz.id] = true;
      state.stats.quizDone += 1;
      if (best) state.stats.quizBest += 1;
      choicesEl.querySelectorAll(".choice").forEach((b, j) => {
        b.disabled = true;
        if (j === quiz.best) b.classList.add("best");
      });
      btn.classList.add(best ? "picked-best" : "picked");
      const amount = best ? XP.quizBest : XP.quiz;
      const questMsg = grantXP(amount, quiz.skill, isDaily ? "quiz" : null);
      app.querySelector("#why").textContent = (best ? "ナイスチョイス!" : "そういう考えもあるね。おすすめは➡ ") + quiz.why;
      app.querySelector("#gotxp").textContent = `+${amount}XP ${questMsg}`;
      app.querySelector("#result").hidden = false;
      app.querySelector("#next").addEventListener("click", () => go(isDaily ? "home" : "play"));
    }
  };

  // ---- ミッション ----
  screens.mission = function (refId) {
    let m = refId ? MISSIONS.find(x => x.id === refId) : MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
    const isDaily = !!refId;
    const sk = SKILLS[m.skill];
    app.innerHTML = `
      <header class="page-head"><button class="btn-back" id="back" aria-label="もどる">←</button>
        <span class="skill-chip" style="--chip:${sk.color}">${sk.label}</span></header>
      <section class="mission">
        <p class="mission-eyecatch">🎯</p>
        <h1 class="mission-text">${m.text}</h1>
        <p class="mission-tip">💡 ${m.tip}</p>
        <button class="btn btn-primary btn-big" id="doneBtn">やった!</button>
        <p class="game-sub">じっさいに やってから押してね</p>
        <div id="afterDone" hidden><p class="quiz-xp" id="gotxp"></p>
        <button class="btn btn-primary" id="next">つぎへ</button></div>
      </section>`;
    app.querySelector("#back").addEventListener("click", () => go("home"));
    app.querySelector("#doneBtn").addEventListener("click", function () {
      this.disabled = true;
      state.stats.missionsDone += 1;
      const questMsg = grantXP(XP.mission, m.skill, isDaily ? "mission" : null);
      app.querySelector("#gotxp").textContent = `+${XP.mission}XP ${questMsg}`;
      app.querySelector("#afterDone").hidden = false;
      app.querySelector("#next").addEventListener("click", () => go(isDaily ? "home" : "play"));
    });
  };

  // ---- にっき ----
  screens.journal = function () {
    const today = getToday();
    const already = state.journal.find(j => j.day === today);
    const prompt = JOURNAL_PROMPTS[Math.abs(hashDay(today)) % JOURNAL_PROMPTS.length];
    let mood = null;
    app.innerHTML = `
      <header class="page-head"><button class="btn-back" id="back" aria-label="もどる">←</button>
        <span class="skill-chip" style="--chip:var(--sumire)">きもちにっき</span></header>
      <section class="journal">
        <h1 class="journal-q">いまの気持ちは?</h1>
        <div class="mood-grid" id="moods"></div>
        <p class="journal-prompt">${prompt}</p>
        <textarea id="journalText" rows="4" maxlength="300" placeholder="ここに書いてみよう(書かなくてもOK)"></textarea>
        <button class="btn btn-primary btn-big" id="saveBtn" disabled>きろくする</button>
        ${already ? '<p class="game-sub">きょうはもう書いたけど、追加で書いてもいいよ</p>' : ""}
        <div id="afterDone" hidden><p class="quiz-xp" id="gotxp"></p>
        <button class="btn btn-primary" id="next">つぎへ</button></div>
      </section>`;
    app.querySelector("#back").addEventListener("click", () => go("home"));
    const moodsEl = app.querySelector("#moods");
    MOODS.forEach(m => {
      const b = document.createElement("button");
      b.className = "mood";
      b.innerHTML = `<span>${m.icon}</span><small>${m.label}</small>`;
      b.addEventListener("click", () => {
        mood = m.id;
        moodsEl.querySelectorAll(".mood").forEach(x => x.classList.remove("sel"));
        b.classList.add("sel");
        app.querySelector("#saveBtn").disabled = false;
      });
      moodsEl.appendChild(b);
    });
    app.querySelector("#saveBtn").addEventListener("click", function () {
      this.disabled = true;
      state.journal.push({ day: today, mood, text: app.querySelector("#journalText").value.trim() });
      state.stats.journalDone += 1;
      const questMsg = grantXP(XP.journal, "emotion", "journal");
      app.querySelector("#gotxp").textContent = `+${XP.journal}XP ${questMsg}`;
      app.querySelector("#afterDone").hidden = false;
      app.querySelector("#next").addEventListener("click", () => go("home"));
    });
  };
  function hashDay(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

  // ---- ゲーム ----
  screens.game = function (key) {
    currentGame = key;
    const def = GAME_DEFS[key];
    const isDaily = state.daily.quests.some(q => q.type === "game" && q.refId === key && !q.done);
    app.innerHTML = `
      <header class="page-head"><button class="btn-back" id="back" aria-label="もどる">←</button>
        <span class="skill-chip" style="--chip:${SKILLS[def.skill].color}">${def.label}</span></header>
      <section class="game-stage" id="gameStage"></section>
      <div id="afterDone" hidden class="game-after"><p class="quiz-xp" id="gotxp"></p>
      <button class="btn btn-primary" id="next">つぎへ</button></div>`;
    app.querySelector("#back").addEventListener("click", () => go("home"));
    let completed = false;
    gameCleanup = GAME_STARTERS[key](app.querySelector("#gameStage"), () => {
      if (completed) return;
      completed = true;
      state.stats.games[key] = (state.stats.games[key] || 0) + 1;
      const questMsg = grantXP(XP.game, def.skill, isDaily ? "game" : null);
      app.querySelector("#gotxp").textContent = `+${XP.game}XP ${questMsg}`;
      app.querySelector("#afterDone").hidden = false;
      app.querySelector("#next").addEventListener("click", () => go(isDaily ? "home" : "play"));
    });
  };

  // ---- あそぶ(自由プレイ) ----
  screens.play = function () {
    app.innerHTML = `
      <header class="page-head"><h1 class="page-title">あそぶ</h1></header>
      <section class="play-list">
        <h2 class="list-label">ミニゲーム</h2>
        <div class="play-grid" id="gameGrid"></div>
        <h2 class="list-label">もっとチャレンジ</h2>
        <button class="quest-card" id="freeQuiz"><span class="quest-icon">❓</span>
          <span class="quest-body"><b>こころクイズ</b><small>べつの問題にちょうせん</small></span></button>
        <button class="quest-card" id="freeMission"><span class="quest-icon">🎯</span>
          <span class="quest-body"><b>ミッションをひく</b><small>今日できることを1つ</small></span></button>
      </section>`;
    const grid = app.querySelector("#gameGrid");
    Object.entries(GAME_DEFS).forEach(([key, def]) => {
      const icons = { breath: "🎈", wait: "🧊", memory: "🃏", puzzle: "🧩" };
      const b = document.createElement("button");
      b.className = "play-tile";
      b.innerHTML = `<span>${icons[key]}</span><b>${def.label}</b>`;
      b.addEventListener("click", () => go("game", key));
      grid.appendChild(b);
    });
    app.querySelector("#freeQuiz").addEventListener("click", () => go("quiz", null));
    app.querySelector("#freeMission").addEventListener("click", () => go("mission", null));
  };

  // ---- きろく(週間ふりかえり+にっき履歴) ----
  screens.record = function () {
    const w = weeklySummary(state);
    const maxXP = Math.max(1, ...SKILL_KEYS.map(k => state.skillXP[k] || 0));
    app.innerHTML = `
      <header class="page-head"><h1 class="page-title">きろく</h1></header>
      <section class="record">
        <h2 class="list-label">こころのパワー</h2>
        <div class="skill-bars" id="skillBars"></div>
        <h2 class="list-label">こんしゅうのにっき(${w.entries.length}こ)</h2>
        <div id="journalList"></div>
      </section>`;
    const bars = app.querySelector("#skillBars");
    SKILL_KEYS.forEach(k => {
      const v = state.skillXP[k] || 0;
      const row = document.createElement("div");
      row.className = "skill-row";
      row.innerHTML = `<span class="skill-name">${SKILLS[k].label}</span>
        <div class="skill-track"><div class="skill-fill" style="width:${Math.round(v / maxXP * 100)}%;background:${SKILLS[k].color}"></div></div>
        <span class="skill-val">${v}</span>`;
      bars.appendChild(row);
    });
    const jl = app.querySelector("#journalList");
    if (!w.entries.length) jl.innerHTML = `<p class="empty">まだにっきがないよ。「きもちにっき」を書くとここに集まるよ!</p>`;
    w.entries.slice().reverse().forEach(e => {
      const mood = MOODS.find(m => m.id === e.mood);
      const d = document.createElement("div");
      d.className = "journal-entry";
      d.innerHTML = `<span class="journal-day">${e.day.slice(5).replace("-", "/")}</span>
        <span class="journal-mood">${mood ? mood.icon : ""}</span>
        <span class="journal-body">${e.text ? escapeHTML(e.text) : (mood ? mood.label : "")}</span>`;
      jl.appendChild(d);
    });
  };
  function escapeHTML(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

  // ---- ずかん(バッジ+ココロン) ----
  screens.zukan = function () {
    const stage = evolutionStage(state.level);
    const got = Object.keys(state.badges).length;
    app.innerHTML = `
      <header class="page-head"><h1 class="page-title">ずかん</h1></header>
      <section class="zukan">
        <div class="zukan-buddy">${buddySVG(stage)}
          <p class="buddy-name">${STAGE_NAMES[stage]}(Lv.${state.level})</p>
          <p class="evolve-note">${stage < 4 ? `つぎの進化: Lv.${EVOLUTION_LEVELS[stage + 1]}` : "さいしゅう進化!"}</p></div>
        <h2 class="list-label">バッジ ${got} / ${BADGES.length}</h2>
        <div class="badge-grid" id="badgeGrid"></div>
      </section>`;
    const grid = app.querySelector("#badgeGrid");
    BADGES.forEach(b => {
      const has = !!state.badges[b.id];
      const d = document.createElement("div");
      d.className = "badge" + (has ? " got" : "");
      d.innerHTML = `<span class="badge-icon">${has ? b.icon : "❔"}</span><b>${has ? b.name : "???"}</b><small>${b.desc}</small>`;
      grid.appendChild(d);
    });
  };

  // ---- タブバー ----
  document.querySelectorAll(".tabbar button").forEach(b => {
    b.addEventListener("click", () => go(b.dataset.tab === "home" ? "home" : b.dataset.tab));
  });

  // デバッグ用フック(検証・テスト)
  window.KQ = { state, go, ensureDaily: () => ensureDaily(state), buildDaily: (d) => buildDaily(state, d), addXP: (n, s) => addXP(state, n, s), reset: () => { localStorage.removeItem(SAVE_KEY); location.reload(); } };

  go("home");
})();
