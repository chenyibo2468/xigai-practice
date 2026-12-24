'use strict';

(() => {
  const slot = () => Study.activeSlot();
  const cfg = () => Study.settings;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, ch =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]);
  const { bank, ids, byId, groups, save, stats } = Study;
  const P = Practice;
  const $ = selector => document.querySelector(selector);
  const root = document.documentElement;
  const header = $('#header'), main = $('#main'), dock = $('#dock'), dialog = $('#dialog');
  const total = ids.length;
  let mode = 'home', session, report, sheetFilter, layer, confirmFn, backFn;
  let autoTimer, toastTimer, clockTimer, lastScroll = 0, onlyPending = false;
  let config = { size: 50, type: 'live' };
  const exam = () => mode === 'exam';
  const reviewing = () => ['review', 'errors'].includes(mode);
  const mistakes = () => ['wrong', 'mixed'].includes(mode);
  const hiddenScore = () => exam() && session.type === 'final';
  const current = () => session.queue[session.at];
  const starred = id => slot().favorites.includes(id);
  const names = { seq: '顺序练习', unseen: '未做题练习', random: '随机训练', stars: '我的收藏',
    wrong: '我的错题', mixed: '我的错题', exam: '模拟考试', review: '试卷解析', errors: '本次错题', report: '模考成绩单' };
  const chapterName = index => bank.chapters[index].title.replace(/^(第.+?章)/, '$1 ');
  const time = seconds => [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  const icons = {
    moon: 'M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z',
    sun: 'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5',
    settings: 'M9.8 2.5h4.4l.6 2.4 2 .95 2.35-.82 2.1 3.8-1.78 1.67v3l1.78 1.67-2.1 3.8-2.35-.82-2 .95-.6 2.4H9.8l-.6-2.4-2-.95-2.35.82-2.1-3.8 1.78-1.67v-3L2.75 8.83l2.1-3.8 2.35.82 2-.95Z M15.35 12a3.35 3.35 0 1 1-6.7 0 3.35 3.35 0 0 1 6.7 0Z',
    book: 'M12 6Q7 3 2 4.8v14Q7 17 12 20q5-3 10-1.2v-14Q17 3 12 6v14M5 8q2-.6 4 .4M15 8.4q2-1 4-.4',
    clock: 'M20.4 13.5a8.4 8.4 0 1 1-16.8 0 8.4 8.4 0 0 1 16.8 0ZM9.6 1.6h4.8M12 2v3M18.2 7.6l1.7-1.8M12 13.5l3.2-3.6M12 13.5h.01',
    unseen: 'M6 3h9l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM14 3v5h5M8 12h7M8 16h5',
    random: 'M3 6h2.4c5.4 0 7.3 12 12.5 12H21m-3-3 3 3-3 3M3 18h2.4c2.4 0 3.7-2 4.7-3.4M14 9.3C15.3 7 16.3 6 18.4 6H21m-3-3 3 3-3 3',
    wrong: 'M6 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM2 8h4M2 16h4M10 9l5.6 5.6m0-5.6L10 14.6',
    star: 'm12 2 3.08 6.4 7.02 1.02-5.06 4.94 1.2 7L12 18.05l-6.24 3.31 1.2-7L1.9 9.42 8.92 8.4Z',
    left: 'm14.5 5-7 7 7 7', right: 'm9.5 5 7 7-7 7', down: 'm5 9 7 7 7-7',
    back: 'M20 12H4m7-7-7 7 7 7', arrow: 'M4 12h16m-6-6 6 6-6 6',
    check: 'm4 12 5 5L20 6', close: 'M6 6l12 12M18 6 6 18',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    flag: 'M5 22V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
    reset: 'M4 4v6h6M4 10a8.4 8.4 0 1 1 1 7', list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
    keyboard: 'M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M9 15h6',
    history: 'M3 4v6h6M3.3 10a9 9 0 1 1 1.5 7M12 7v5l3 2'
  };
  const icon = (name, size = 20, fill = false) =>
    `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" fill="${fill ? 'currentColor' : 'none'}"><path d="${icons[name]}"/></svg>`;
  const btn = (act, label, cls = 'btn', attrs = '') => `<button class="${cls}" data-act="${act}" ${attrs}>${label}</button>`;
  const tool = (act, name, label) => btn(act, icon(name, 21), 'tool', `aria-label="${label}" title="${label}"`);
  function toast(label) {
    clearTimeout(toastTimer);
    $('#toast').textContent = label;
    $('#toast').classList.add('show');
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 1900);
  }
  function applySettings() {
    root.dataset.font = cfg().font;
    root.dataset.theme = cfg().theme;
    const dark = root.dataset.theme === 'dark';
    $('meta[name="theme-color"]').content = dark ? '#121210' : '#F6F4EF';
    const old = $('[data-act="theme"]');
    if (old) old.outerHTML = themeButton();
  }
  function themeButton() {
    const dark = cfg().theme === 'dark';
    return tool('theme', dark ? 'sun' : 'moon', dark ? '切换至浅色' : '切换至深色');
  }
  function switchTheme(el, value) {
    const { x, y, width, height } = el.getBoundingClientRect();
    const cx = x + width / 2, cy = y + height / 2;
    const radius = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    const change = () => {
      cfg().theme = value;
      applySettings();
      save(false);
      if (layer === 'settings') markOptions();
    };
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('changing');
      change();
      setTimeout(() => root.classList.remove('changing'), 400);
      return;
    }
    const transition = document.startViewTransition(change);
    transition.ready.then(() => {
      root.animate({ clipPath: [0, radius].map(r => `circle(${r}px at ${cx}px ${cy}px)`) },
        { duration: 580, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
  }
  function top(view) {
    const home = view === 'home';
    document.body.dataset.view = view;
    const title = names[mode] || '章节专项练习';
    document.title = home ? '习概期末刷题台' : title + ' · 习概期末刷题台';
    let center = '';
    if (view === 'practice' && !reviewing()) {
      center = exam() ? `<div class="exam-controls">${icon('clock')}<b id="timer">${time(P.remaining(session))}</b>${btn('submit','交卷','btn primary')}</div>` :
        `<div class="switch" data-read="${session.read}">${btn('answerMode','答题模式','',`aria-pressed="${!session.read}"`)}${btn('readMode','背题模式','',`aria-pressed="${session.read}"`)}</div>`;
    }
    header.innerHTML = `<div class="wrap head-inner">
      ${home ? '<div class="brand"><span aria-hidden="true" class="seal">习</span><h1>习概期末刷题台</h1><span class="subtitle">257 题 · 18 章</span></div>' :
        `<div class="page-name">${tool('back','back',reviewing() ? '返回成绩单' : '返回首页')}<h1>${title}</h1></div>`}
      ${center}<div class="tools">${themeButton()}${tool('settings','settings','设置')}</div></div>`;
    dock.hidden = view !== 'practice';
    if (dock.hidden) dock.innerHTML = '';
  }

  // Home
  let previousSlot, previousRatio = 0;
  function dial(key, ratio, subtitle) {
    const training = key === 'random';
    return btn(key, `<svg class="dial" viewBox="0 0 240 240" fill="none" aria-hidden="true">
      <circle cx="120" cy="120" r="115" stroke="currentColor" stroke-opacity=".58" stroke-width="1.4"/>
      <circle cx="120" cy="120" r="106" stroke="currentColor" pathLength="120" stroke-dasharray="0.17 0.83" stroke-width="4" opacity=".48"/>
      <circle cx="120" cy="120" r="105" stroke="currentColor" pathLength="12" stroke-dasharray=".03 .97" stroke-width="7" opacity=".68"/>
      ${training ? `<g transform="rotate(-90 120 120)">
        <circle cx="120" cy="120" r="115" stroke="currentColor" stroke-width="5" pathLength="1" class="master-ring" stroke-dasharray="${ratio} 1"/>
        <circle cx="235" cy="120" r="5" fill="currentColor" transform="rotate(${ratio * 360} 120 120)"/>
      </g>` : ''}
    </svg><span class="dial-face">${icon(training ? 'random' : 'clock', 39)}
      <strong>${training ? names.random : names.exam}</strong>
      <span class="dial-info">${subtitle}</span>
      ${training ? icon('arrow', 22) : '<span class="pass-line">90 分及格</span>'}
    </span>`, 'instrument ' + key);
  }
  function home(restoreScroll = false) {
    cancelAuto();
    clearInterval(clockTimer);
    session = null;
    mode = 'home';
    top('home');
    const { done, wrong, rate, steps, maxSteps, mastered, remaining } = stats();
    const best = slot().history.length ? Math.max(...slot().history.map(h => h.score)) : '—';
    const s = slot().sessions.random;
    const resume = !remaining ? '已全部通关' : !s ? '开始随机训练' :
      `${P.tally(s).left ? '继续第 ' + (s.at + 1) + ' 题' : '进入下一轮'} · 剩 ${remaining} 题`;
    const metrics = [
      ['已斩杀', `${mastered}<small> / ${total}</small>`],
      ['历史正确率', rate], ['待消灭错题', wrong], ['模考最高分', best]
    ];
    main.innerHTML = `<section class="overview" aria-label="学习概览">
      <div class="landscape"></div>
      ${btn('slots', `<b>${escapeHtml(slot().name)}</b><small>已斩杀 ${mastered}</small>${icon('down',15)}`, 'slot-pill')}
      <dl class="metrics">${metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
      <div class="hero">${dial('random', steps / maxSteps, resume)}${dial('config', 0, '50 题 · 45 分钟')}</div>
    </section>
    <div class="wrap home-content">
      <nav class="shortcuts" aria-label="练习方式">${[['seq',done],['unseen',total - done],['wrong',wrong],['stars',slot().favorites.length]].map(([key, n]) =>
        btn(key, `<span class="tile">${icon(key === 'stars' ? 'star' : key === 'seq' ? 'book' : key, 25)}</span><span>${names[key]}</span><small>${n}</small>${icon('right', 16)}`, 'shortcut ' + key)).join('')}
      </nav>
      <section aria-label="章节专项练习">
        <div class="section-heading"><h2>章节专项练习</h2>${btn('pending', '仅看未完成<span class="toggle"></span>', 'toggle-row', `aria-pressed="${onlyPending}"`)}</div>
        <div class="chapters panel">
          <div class="chapter columns"><span>章节名称</span><span>题数</span><span>练习进度</span><span>正确率</span><span>错题</span></div>
          ${chapterRows()}
        </div>
      </section>
    </div>`;
    const ratio = steps / maxSteps;
    const from = previousSlot === slot() ? previousRatio : 0;
    if (from !== ratio && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const motion = { duration: 600, easing: 'cubic-bezier(.22,1,.36,1)' };
      $('.master-ring').animate?.([from, ratio].map(n => ({ strokeDasharray: `${n} 1` })), motion);
      $('.master-ring + circle').animate?.([from, ratio].map(n => ({
        transformOrigin: '120px 120px', transform: `rotate(${360 * n}deg)`
      })), motion);
    }
    previousSlot = slot();
    previousRatio = ratio;
    window.scrollTo(0, restoreScroll ? lastScroll : 0);
  }
  function chapterRows() {
    return bank.chapters.map(({index, title, count}) => {
      const { done, rate, wrong } = stats(groups[index]);
      if (onlyPending && done === count) return '';
      const label = title.match(/^第.+?章/)?.[0] || '';
      return btn('chapter', `<span class="chapter-name"><span class="chapter-index">${label || icon('book',19)}</span>${title.slice(label.length)}</span>
        <span class="amount">${count} 题</span><span class="progress"><span class="track"><i style="width:${100 * done / count}%"></i></span>${done}/${count}</span>
        <span class="rate">${rate}</span><span class="errors ${wrong ? 'bad' : ''}">${wrong}</span>${icon('right',16)}`,
        'chapter row', `data-index="${index}"`);
    }).join('') || emptyCard('全部章节已完成', '可以再做一套模拟试卷，检验复习成果。', 'config', '模拟考试');
  }
  function emptyCard(title, text, action, label) {
    return `<div class="empty"><span>${icon('book',36)}</span><h2>${title}</h2><p>${text}</p>${btn(action, label, 'btn primary')}</div>`;
  }

  // Practice and read-only review share the same navigation.
  function cancelAuto() {
    clearTimeout(autoTimer);
  }
  const dynamic = key => ['random','wrong','mixed'].includes(key);
  function complete(key, s) {
    const training = key === 'random';
    const { remaining, wrong } = stats();
    const count = training ? remaining : wrong;
    const title = count ? '本轮练习完成' : training ? '恭喜，全档通关！' : '恭喜，错题本已清空！';
    const { right, wrong: missed } = P.tally(s);
    const summary = training ? `已斩杀 ${total - remaining} / ${total} 题` : `待消灭错题 ${wrong} 题`;
    const next = training ? `下一轮随机（剩余 ${count} 题）` : `继续下一轮消灭错题（剩 ${count} 题）`;
    show('completed', title, `<div class="summary"><strong>${summary}</strong>
      ${s.queue.length ? `<p>本轮答对 ${right} 题 · 答错 ${missed} 题</p>` : ''}</div>
      <div class="round-actions">
      ${count ? btn('restart', next, 'btn primary') : training ?
        (wrong ? btn('wrong','去清错题本','btn primary') : '') + btn('slots','新建存档') : ''}
      ${s.queue.length && slot().sessions[key] === s ? btn('resume','回看答案') : ''}
      ${btn('home','返回首页')}</div>`);
    dialog.dataset.round = key;
  }
  function openRound(key, reset = false, options = {}) {
    cancelAuto();
    const next = P.start(key, reset, options);
    if (dynamic(key) && !P.tally(next).left) {
      if (!next.queue.length && session && key === mode) home();
      return complete(key, next);
    }
    if (!reset && slot().sessions[key] && !P.tally(next).left) {
      show('completed', '本轮已全部作答',
        '<p class="message">可以回看本轮答案，或开始新一轮练习。历史正确率、错题和收藏都会保留。</p>' +
        '<div class="actions">' + btn('resume','回看答案') + btn('restart','再练一轮','btn primary') + '</div>');
      dialog.dataset.round = key;
      return;
    }
    if (!next.queue.length) {
      const empty = {
        unseen: ['全部题库已做完', '257 道题已全部练过，来一次模考检验成果吧。', 'config', '模拟考试'],
        stars: ['暂无收藏', '刷题时点击星标，重点题目就会保存在这里。', 'seq', '顺序练习']
      };
      if (session) home();
      show('empty', names[key], emptyCard(...empty[key]));
      return;
    }
    if (mode === 'home') lastScroll = scrollY;
    enter(key, next);
  }
  function enter(key, s) {
    cancelAuto();
    closeLayer();
    mode = key;
    session = s;
    top('practice');
    question(true);
    if (exam()) {
      clearInterval(clockTimer);
      clockTimer = setInterval(tick, 250);
      tick();
    }
  }
  function extras(id) {
    if (mode === 'random') return `<small>${escapeHtml(slot().name)} · 已斩杀 ${stats().mastered}/${total} · 第 ${session.round || 1} 轮</small>` + btn('reshuffle', icon('random',17) + '重新洗牌','text-btn');
    if (mistakes()) return `<small>待消灭 ${P.wrongPool().length} 题</small><div class="pills">${btn('ordered','按顺序刷错题',mode === 'wrong' ? 'active' : '')}
      ${btn('mix','随机刷错题',mode === 'mixed' ? 'active' : '')}</div>`;
    if (hiddenScore()) {
      const flagged = session.flags.includes(id);
      return btn('flag',icon('flag',17,flagged) + (flagged ? '已标记存疑' : '标记存疑'), 'text-btn' + (flagged ? ' gold' : ''));
    }
    if (reviewing() && session.flags.includes(id)) return '<span class="gold">已标记存疑</span>';
    return '';
  }
  function question(move = false, notice = '') {
    const id = current(), q = byId(id), choice = session.picks[id];
    const showKey = session.read || (choice && !hiddenScore());
    const missed = choice && choice !== q.answer;
    const extra = extras(id);
    const text = q.question.replace('（ ）', showKey ? `<mark>（ ${q.answer} ）</mark>` : '<span class="blank">（ ）</span>');
    const options = Object.entries(q.options).map(([letter, label]) => {
      let cls = '', symbol = '';
      if (showKey && letter === q.answer) {
        cls = ' correct';
        symbol = icon('check',23);
      } else if (letter === choice) {
        cls = hiddenScore() ? ' chosen' : ' incorrect';
        symbol = hiddenScore() ? '' : icon('close',23);
      }
      return btn('pick', `<b>${letter}</b><span>${label}</span>${symbol}`, 'option' + cls,
        `data-option="${letter}" aria-pressed="${letter === choice}" ${showKey ? 'disabled' : ''}`);
    }).join('');
    const r = slot().records[id];
    const recap = showKey && (missed || session.read || !cfg().auto || dynamic(mode));
    const target = mistakes() ? cfg().rule : mode === 'random' ? Study.MASTER_TARGET : 0;
    const count = mistakes()
      ? (choice && !missed && !r?.wrong && target ? target : (r?.streak || 0))
      : Math.min(target, r?.randomStreak || 0);
    const dots = target > 1 ? `<span class="streak" aria-label="连续答对 ${count} 次">${
      Array.from({length: target}, (_, i) => `<i class="${i < count ? 'on' : ''}"></i>`).join('')
    }${count}/${target}</span>` : '';
    const feedback = notice || (missed && !session.read && !reviewing() && !hiddenScore() ?
      '答错已重置随机通关与错题连对，已收入错题本' : '') || (choice && !session.read && !reviewing() && target ?
      (mistakes() && !r?.wrong ? '已移出错题本' : count >= target && !mistakes() ? '本题已移出本轮' : `当前连对 ${count}/${target}`) : '');
    const manual = !session.read && mistakes() && r?.wrong && cfg().rule === 0;
    main.innerHTML = `<article class="reader${move ? ' arrive' : ''}">
      ${extra ? `<div class="extras">${extra}</div>` : ''}
      <div class="meta"><span class="tag">单选题</span><span>${chapterName(q.chapterIndex)} · 第${q.chapterQuestionNo}题</span>
      ${dots}<span class="position"><b>${session.at+1}</b> / ${session.queue.length}</span></div>
      <h2 class="stem">${text}</h2>
      <div class="options">${options}</div>
      ${recap ? `<section class="panel recap" aria-label="答案复盘" aria-live="polite">
        <div><span>正确答案 <b class="good">${q.answer}</b></span>${choice || reviewing() ? `<span>你的选项 <b class="${missed ? 'bad' : 'good'}">${choice || '未答'}</b></span>` : ''}
        ${r?.wrong && !reviewing() ? '<span class="in-book">已收入错题本</span>' : ''}</div>
        <p>${chapterName(q.chapterIndex)} · 累计答错 ${r?.wrongCount || 0} 次</p>
        ${feedback ? `<p class="${missed ? 'bad' : 'good'}">${feedback}</p>` : ''}
      </section>` : ''}
      ${manual ? btn('master', icon('check',17) + '已掌握，移出错题本','btn master') : ''}
    </article>`;
    renderDock();
    if (move) window.scrollTo(0, 0);
  }
  function renderDock() {
    const { right, wrong, left } = P.tally(session);
    const n = session.queue.length, star = starred(current());
    const end = session.at + 1 === n;
    const next = !end ? '下一题' : exam() ? '交卷' : reviewing() ? '成绩单' : '完成';
    dock.innerHTML = `<div class="dock-inner">
      ${btn('star',icon('star',21,star) + (star ? '已收藏' : '收藏'), 'dock-item' + (star ? ' gold' : ''),`aria-pressed="${star}"`)}
      <div class="counts">${hiddenScore() ? `已答 ${n-left} 题` : `<span class="good">${icon('check',16)}${right}</span><span class="bad">${icon('close',16)}${wrong}</span>`}</div>
      ${btn('sheet',icon('grid',19) + `<span>答题卡 <small>${session.at + 1}/${n}</small></span>`,'dock-item sheet-btn')}
      ${btn('prev',icon('left',15) + '上一题','btn',session.at === 0 ? 'disabled' : '')}
      ${btn('next',next + icon('right',15),'btn primary')}
    </div>`;
  }
  function pick(choice) {
    if (!session || reviewing() || layer || (exam() && !tick())) return;
    const result = P.answer(session, choice, mode);
    if (!result) return;
    question(false, result.notice);
    if (result.warning) {
      return confirmAction('已低于及格线', `累计答错 ${P.tally(session).wrong} 题，即使余下全部答对，本次也无法达到 90 分。仍可继续完成试卷。`, '立即交卷', finishExam, '继续答题');
    }
    if (hiddenScore()) return;
    if (!result.correct) {
      // Keep feedback within the visible area on small screens, without hiding the selected option.
      const recap = $('.recap');
      const gap = recap.getBoundingClientRect().bottom - $('.dock-inner').getBoundingClientRect().top + 28;
      const room = $('.incorrect').getBoundingClientRect().top - header.getBoundingClientRect().bottom - 14;
      if (gap > 0 && room > 0) window.scrollBy({ top: Math.min(gap, room),
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      return;
    }
    if (result.notice) toast(result.notice);
    if (cfg().auto) {
      autoTimer = setTimeout(() => {
        if (dynamic(mode) && !P.tally(session).left) return complete(mode, session);
        if (exam() && session.at + 1 === session.queue.length) askSubmit();
        else step(1);
      }, cfg().delay);
    }
  }
  function read(value) {
    if (!session || exam() || reviewing() || value === session.read) return;
    cancelAuto();
    session.read = value;
    save();
    $('.switch').dataset.read = value;
    $('[data-act="answerMode"]').setAttribute('aria-pressed', !value);
    $('[data-act="readMode"]').setAttribute('aria-pressed', value);
    question();
  }
  function jump(at) {
    cancelAuto();
    closeLayer();
    session.at = at;
    save();
    question(true);
  }
  function step(delta) {
    if (!session) return;
    const i = session.at + delta;
    if (i < 0) return;
    if (delta > 0 && dynamic(mode) && i === session.queue.length && !session.read && !P.tally(session).left) return complete(mode, session);
    if (i < session.queue.length) return jump(i);
    if (exam()) return askSubmit();
    if (reviewing()) return results(report);
    const { right, wrong, left } = P.tally(session);
    const pending = left && !session.read;
    show('summary', pending ? '还有未答题目' : '本轮练习完成',
      `<div class="summary"><strong>${session.read ? '已浏览到最后一题' : `答对 ${right} 题 · 答错 ${wrong} 题`}</strong>
      <p>${pending ? `本轮还有 ${left} 题未答，可从第一道未答题继续。` : `本轮共 ${session.queue.length} 题，错题本还有 ${stats().wrong} 题。`}</p></div>
      <div class="actions">${btn('home','返回首页')}${btn(pending ? 'firstLeft' : 'again',pending ? '继续未答题' : '再练一轮','btn primary')}</div>`);
  }

  // Native modal for focus containment and keyboard dismissal, with one layer of confirmation.
  function show(kind, title, html, onBack) {
    cancelAuto();
    layer = kind;
    backFn = onBack;
    dialog.className = kind === 'sheet' ? 'sheet' : kind + '-dialog';
    dialog.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${title}</h2>${tool('dismiss','close','关闭')}</div>${html}`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function closeLayer() {
    if (dialog.open) dialog.close();
    dialog.className = '';
    dialog.innerHTML = '';
    layer = backFn = confirmFn = null;
  }
  function dismiss() {
    const back = backFn;
    closeLayer();
    if (back) back();
  }
  function confirmAction(title, message, yes, callback, no = '取消', back) {
    confirmFn = callback;
    show('confirm', title, `<p class="message">${message}</p><div class="actions">${btn('dismiss',no)}${btn('confirm',yes,'btn primary')}</div>`, back);
  }
  function sheet(reset = true) {
    if (reset) sheetFilter = 'all';
    const s = session;
    const filters = [
      ['all','全部',() => true],
      ['left','未做',id => !s.picks[id]],
      hiddenScore() ? ['flags','存疑',id => s.flags.includes(id)] :
        ['wrong','错题',id => s.picks[id] && s.picks[id] !== byId(id).answer],
      ['star','收藏',starred]
    ];
    const pills = filters.map(([key,label,test]) => btn('filter',`${label} ${s.queue.filter(test).length}`,sheetFilter === key ? 'active' : '',`data-value="${key}"`)).join('');
    const test = filters.find(f => f[0] === sheetFilter)[2];
    const grid = s.queue.map((id, i) => {
      if (!test(id)) return '';
      const status = !s.picks[id] ? '' : hiddenScore() ? 'filled' : s.picks[id] === byId(id).answer ? 'correct' : 'incorrect';
      return btn('jump',i+1,`number ${status} ${starred(id) ? 'marked' : ''} ${s.at === i ? 'current' : ''} ${s.flags?.includes(id) ? 'flagged' : ''}`,`data-at="${i}"`);
    }).join('');
    const note = { left: '已全部作答', wrong: '本轮暂无错题', star: '本轮暂无收藏', flags: '暂无存疑题' };
    show('sheet','答题卡',`<div class="pills">${pills}</div>
      <div class="sheet-scroll">${grid ? `<div class="number-grid">${grid}</div>` : emptyCard(note[sheetFilter], '切回全部题目，继续查看本轮进度。','all','查看全部')}</div>
      <div class="sheet-bottom">${exam() ? btn('submit', '交卷','btn primary') : reviewing() ? btn('report','返回成绩单','btn primary') :
        dynamic(mode) && !P.tally(s).left ? btn('finishRound','查看本轮结果','btn primary') :
        btn('reset', icon('reset',17) + '重置当前模式记录','text-btn')}</div>`);
    $('.number.current')?.scrollIntoView({ block:'nearest' });
  }


  function refreshSlot() {
    closeLayer();
    report = null;
    onlyPending = false;
    lastScroll = 0;
    bootstrap();
  }
  function manageSlots() {
    const rows = Study.slots.map((item, index) => {
      const { mastered, wrong } = stats(ids, item);
      const active = item === slot();
      const attr = `data-index="${index}"`;
      return `<section class="panel archive ${active ? 'active' : ''}">
        ${btn('switchSlot', `<strong>${escapeHtml(item.name)}</strong>
          <span>${active ? '当前' : '切换 ›'}</span>
          <small>已斩杀 ${mastered} / ${total} · 待消灭错题 ${wrong}</small>
          <span class="track"><i style="width:${100 * mastered / total}%"></i></span>
          <small>更新于 ${new Date(item.updatedAt).toLocaleString('zh-CN')}</small>`, 'archive-info',attr)}
        <div>${btn('renameSlot','重命名','text-btn',attr)}${btn('resetSlot','重置本档','text-btn',attr)}
        ${btn('deleteSlot','删除','text-btn bad',attr + (Study.slots.length === 1 ? ' disabled' : ''))}</div>
      </section>`;
    }).join('');
    show('slots','存档管理', `<form class="slot-form" data-form="createSlot"><input id="slotName" maxlength="24" aria-label="新存档名称" placeholder="留空自动命名">
      ${btn('createSlot','新建存档','btn primary','type="submit"')}</form>${rows}`);
  }
  function editSlot(act, item) {
    if (act === 'switchSlot') {
      if (Study.switchSlot(item.id)) refreshSlot();
      else closeLayer();
      return;
    }
    if (act === 'renameSlot') {
      show('rename','重命名存档', `<form class="slot-form" data-form="saveName" data-index="${Study.slots.indexOf(item)}"><input id="slotName" maxlength="24" aria-label="存档名称" value="${escapeHtml(item.name)}">
        ${btn('saveName','保存','btn primary',`type="submit" data-index="${Study.slots.indexOf(item)}"`)}</form>`, manageSlots);
      $('#slotName').select();
      return;
    }
    const label = act === 'resetSlot' ? '重置' : '删除';
    confirmAction(label + '存档', `确定${label}「${escapeHtml(item.name)}」？本档全部进度、收藏及模考记录将丢失，无法撤销。`,
      '确认' + label, () => {
        const active = item === slot();
        Study[act](item.id);
        if (active) refreshSlot();
        if (!exam()) manageSlots();
      }, '取消', manageSlots);
  }

  // Settings and backups
  function opts(field, entries) {
    return `<div class="pills">${entries.map(([value, text]) =>
      btn('set', text, '', `data-field="${field}" data-value="${value}"`)).join('')}</div>`;
  }
  function markOptions() {
    const p = cfg();
    for (const el of dialog.querySelectorAll('[data-field]')) {
      const active = String(p[el.dataset.field]) === el.dataset.value;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', active);
    }
    $('[data-act="auto"]').setAttribute('aria-pressed', p.auto);
  }
  function settings() {
    const locked = exam() ? 'disabled title="请先交卷"' : '';
    show('settings','练习设置',`<div class="settings-body">
      ${btn('auto','答对自动下一题<span class="toggle"></span>','toggle-row')}
      <div>跳题延迟${opts('delay', [[300,'0.3 秒'],[400,'0.4 秒'],[500,'0.5 秒'],[800,'0.8 秒']])}</div>
      <div>错题移出规则${opts('rule', [[3,'连对 3 次'],[2,'连对 2 次'],[1,'答对 1 次'],[0,'手动移出']])}</div>
      <div>正文字号${opts('font', [[0,'标准'],[1,'大号'],[2,'特大']])}</div>
      <div>主题外观${opts('theme', [['light','宣纸浅色'],['dark','深夜暗色']])}</div>
      ${btn('help', icon('keyboard',19) + '键盘快捷键' + icon('right',15), 'settings-link')}
      <div class="management">数据管理
        ${btn('slots','管理存档' + icon('right',15),'settings-link',locked)}
        <div>${btn('export','导出学习进度')}${btn('import','导入学习进度','btn',locked)}</div>
        ${btn('clear','清空全部学习记录','text-btn bad',locked)}
        ${exam() ? '<p>请先交卷，再管理存档、导入或清空记录。</p>' : ''}
      </div>
    </div>`);
    markOptions();
  }
  function help() {
    const items = [['A–D / 1–4','选择选项'], ['← / K','上一题'],['→ / J','下一题'],['S','收藏或取消收藏'],
      ['M','答题与背题切换'],['G','开合答题卡'],['Esc','关闭弹窗或抽屉'],['?','快捷键帮助']];
    show('help', '键盘快捷键', `<dl>${items.map(([keys,label]) => `<div><dt>${label}</dt><dd><kbd>${keys}</kbd></dd></div>`).join('')}</dl>`,
      layer === 'settings' ? settings : null);
  }
  $('#upload').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || exam()) return;
    try {
      const x = Study.parse(await file.text());
      if (layer !== 'settings' || exam()) return;
      confirmAction('导入学习进度', `备份包含 ${x.slots.length} 个存档，备份当前档已做 ${Study.stats(ids, x.slots.find(s => s.id === x.activeSlotId)).done} 题。将覆盖全部存档与设置，请确认已备份。`, '确认恢复', () => {
        Study.restore(x);
        refreshSlot();
        toast('学习进度已恢复');
      }, '取消', settings);
    } catch {
      show('invalid', '无法导入', '<p class="message">文件格式或题库不匹配，请选择本工具导出的 JSON 备份。现有记录已保留。</p>' + btn('dismiss','返回设置','btn primary'), settings);
    }
  });

  // Exams
  function configure(again = false) {
    if (!again) config = { size: 50, type: 'live' };
    const option = (field, value, label, note) => btn('configOption',
      `<strong>${label}</strong><span>${note}</span>`,
      'config-option' + (config[field] === value ? ' selected' : ''), `data-field="${field}" data-value="${value}" aria-pressed="${config[field] === value}"`);
    show('config','模拟考试',`<div class="setup">
      <p>45 分钟 · 满分 100 分 · 90 分及格</p>
      <div class="templates">${option('size',50,'标准 50 题','每题 2 分')}${option('size',100,'全量冲刺 100 题','每题 1 分')}</div>
      ${option('type','live','驾考宝典仿真模式','即时判分，无法及格时提醒一次')}
      ${option('type','final','期末机考模式','可修改答案、标记存疑，交卷后统一判分')}
      ${btn('begin','开始考试' + icon('arrow',18),'btn primary')}
      ${btn('history',icon('history',17) + '最近模考成绩' + icon('right',15),'settings-link')}
    </div>`);
  }
  function history() {
    const rows = slot().history.slice(0, 20).map((h, i) => btn('past',
      `<span>${new Date(h.time).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}<small>${h.size} 题 · ${h.type === 'live' ? '仿真' : '机考'} · 用时 ${time(h.duration)}</small></span>
      <span class="track"><i style="width:${h.score}%"></i></span>
      <b class="${h.score >= 90 ? 'good' : ''}">${h.score} 分</b>${icon('right',15)}`, 'past', `data-index="${i}"`)).join('');
    show('history','最近模考成绩', rows || emptyCard('暂无模考成绩','完成第一次考试后，可在这里查看成绩与试卷。','dismiss','返回考前设置'), () => configure(true));
  }
  function tick() {
    if (!exam()) return false;
    const n = P.remaining(session);
    if (!n) {
      finishExam();
      toast('考试时间到，已自动交卷');
      return false;
    }
    const timer = $('#timer');
    if (timer.textContent !== time(n)) timer.textContent = time(n);
    timer.classList.toggle('bad', n <= 300);
    return true;
  }
  function askSubmit() {
    const { left } = P.tally(session);
    const flags = session.flags.length;
    confirmAction('确认交卷', `${left ? '还有 ' + left + ' 题未答，未答题不得分。' : '所有题目均已作答。'}${flags ? '另有 ' + flags + ' 题标为存疑。' : ''}交卷后将保存成绩并结束本次考试。`,'确认交卷',finishExam,'继续答题');
  }
  function finishExam() {
    if (!slot().exam) return;
    clearInterval(clockTimer);
    results(P.submit());
  }
  function results(h) {
    closeLayer();
    cancelAuto();
    session = null;
    report = h;
    mode = 'report';
    top('report');
    const { right, wrong, left } = P.tally(h);
    const passed = h.score >= 90;
    main.innerHTML = `<div class="report-wrap">
      <section class="panel score">
        <div class="score-header"><strong>${h.score}<small> 分</small></strong>
          <span class="stamp ${passed ? 'good' : 'bad'}">${passed ? '合格' : '未合格'}</span></div>
        <p>${h.type === 'live' ? '驾考宝典仿真模式' : '期末机考模式'} · ${h.size} 题 · 用时 ${time(h.duration)}</p>
        <div class="score-counts"><span>答对 <b class="good">${right}</b></span><span>答错 <b class="bad">${wrong}</b></span><span>未答 <b>${left}</b></span></div>
        <div class="result-actions">${btn('errors','只看本次错题','btn primary')}${btn('review','查看全部试卷解析')}
        ${btn('config','再来一场模考')}${btn('home','返回首页')}</div>
      </section>
      <div class="section-heading"><h2>章节得分</h2><small>按失分排序 · 点击章节练习</small></div>
      <div class="panel">${P.analysis(h).map(c => btn('chapter',
        `<span>${chapterName(c.index)}</span><span class="track"><i style="width:${c.right * 100 / c.total}%"></i></span>
        <span>${c.right * 100 / h.size} / ${c.total * 100 / h.size} 分</span>${icon('right',15)}`, 'analysis', `data-index="${c.index}"`)).join('')}</div>
    </div>`;
    window.scrollTo(0,0);
  }


  // One action path for buttons, shortcuts and swipes.
  function action(act, el) {
    if (exam() && !tick()) return;
    const { field, value, index, at, option } = el?.dataset || {};
    switch (act) {
      case 'slots': return manageSlots();
      case 'createSlot':
        if (Study.createSlot($('#slotName').value)) refreshSlot();
        return;
      case 'switchSlot': case 'renameSlot': case 'resetSlot': case 'deleteSlot':
        return editSlot(act, Study.slots[index]);
      case 'saveName':
        if (!Study.renameSlot(Study.slots[index].id, $('#slotName').value)) {
          $('#slotName').placeholder = '请输入名称';
          return $('#slotName').select();
        }
        if (mode === 'home') home();
        else if (session) question();
        return manageSlots();
      case 'theme': return switchTheme(el, cfg().theme === 'dark' ? 'light' : 'dark');
      case 'settings': return settings();
      case 'set':
        if (field === 'theme') return switchTheme(el, value);
        cfg()[field] = Number(value);
        save(false);
        markOptions();
        if (session && field !== 'delay') question();
        return;
      case 'auto':
        cfg().auto = !cfg().auto;
        save(false);
        markOptions();
        if (session) question();
        return;
      case 'help': return help();
      case 'export': return Study.backup();
      case 'import': return $('#upload').click();
      case 'clear': return confirmAction('清空全部学习记录', '所有存档和学习记录将全部删除，并重置为默认空白存档，无法撤销。个人设置会保留。', '确认清空', () => {
        Study.clear();
        onlyPending = false;
        report = null;
        home();
        toast('学习记录已清空');
      }, '取消', settings);
      case 'dismiss': return dismiss();
      case 'confirm': {
        const fn = confirmFn;
        closeLayer();
        return fn();
      }
      case 'pending': {
        onlyPending = !onlyPending;
        const y = scrollY;
        home();
        return window.scrollTo(0,y);
      }
      case 'back':
        if (exam()) return askSubmit();
        if (reviewing()) return results(report);
        return home(true);
      case 'home': closeLayer(); return home();
      case 'chapter': return openRound('chapter' + index);
      case 'resume': {
        const key = dialog.dataset.round;
        if (mode === 'home') lastScroll = scrollY;
        return enter(key, slot().sessions[key]);
      }
      case 'restart': return openRound(dialog.dataset.round, true);
      case 'seq': case 'random': case 'unseen': case 'wrong': case 'stars':
        closeLayer();
        return openRound(act);
      case 'reshuffle': return confirmAction('重新洗牌', '仅重新排列未通关题目，本轮答题卡将清空，历史记录保留。','重新洗牌', () => openRound('random', true, { keepRound: true }));
      case 'ordered': case 'mix': {
        const target = act === 'ordered' ? 'wrong' : 'mixed';
        if (target === mode) return;
        const reading = session.read;
        openRound(target);
        if (mode === target && reading) read(true);
        return;
      }
      case 'readMode': return read(true);
      case 'answerMode': return read(false);
      case 'pick': return pick(option);
      case 'next': return step(1);
      case 'prev': return step(-1);
      case 'star': Study.favorite(current()); return renderDock();
      case 'master':
        if (!mistakes() || session.read || cfg().rule) return;
        P.removeWrong(current());
        if (!session.picks[current()]) {
          session.queue.splice(session.at, 1);
          if (!session.queue.length) {
            delete slot().sessions[mode];
            save();
            const key = mode;
            home();
            return openRound(key);
          }
          session.at = Math.min(session.at, session.queue.length - 1);
        }
        save();
        question();
        toast('已移出错题本');
        return;
      case 'finishRound': return complete(mode, session);
      case 'sheet': return sheet();
      case 'filter': case 'all': sheetFilter = value || 'all'; return sheet(false);
      case 'jump': return jump(Number(at));
      case 'firstLeft': return jump(session.queue.findIndex(id => !session.picks[id]));
      case 'reset':
        return confirmAction('重置当前模式记录', '将从头开始本模式，清空本轮作答和断点。历史正确率、已做记录、错题与收藏会保留。', '确认重置', () => openRound(mode, true), '取消', () => sheet(false));
      case 'again': closeLayer(); return openRound(mode, true);
      case 'config': return configure();
      case 'configOption': config[field] = field === 'size' ? Number(value) : value; return configure(true);
      case 'begin': return enter('exam', P.begin(config.size,config.type));
      case 'flag': {
        const i = session.flags.indexOf(current());
        if (i === -1) session.flags.push(current());
        else session.flags.splice(i,1);
        save();
        return question();
      }
      case 'submit': return askSubmit();
      case 'history': return history();
      case 'past': return results(slot().history[index]);
      case 'report': return results(report);
      case 'errors': case 'review': {
        const next = P.review(report, act === 'errors');
        if (!next.queue.length) return show('empty','本次错题',emptyCard('本次没有答错的题目','可以查看全部试卷，逐题核对答案。','review','查看全部试卷解析'));
        return enter(act, next);
      }
    }
  }
  document.addEventListener('submit', event => {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    action(form.dataset.form, form);
  });
  document.addEventListener('click', event => {
    const el = event.target.closest('button[data-act]');
    if (el && !el.disabled) {
      if (el.type === 'submit' && el.form?.dataset.form) return;
      action(el.dataset.act, el);
    }
    else if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dismiss();
    }
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
    const key = event.key.toLowerCase();
    if (layer) {
      if (key === 'g' && layer === 'sheet' && !event.repeat) dismiss();
      return;
    }
    if (key === '?') return help();
    if (!session || event.repeat) return;
    const index = 'abcd'.indexOf(key);
    if (index >= 0 || /^[1-4]$/.test(key)) return pick('ABCD'[index >= 0 ? index : Number(key)-1]);
    if (key === 'm') return read(!session.read);
    const act = { arrowleft:'prev', k:'prev', arrowright:'next', j:'next', g:'sheet', s:'star' }[key];
    if (act) {
      event.preventDefault();
      action(act);
    }
  });
  let gesture;
  document.addEventListener('touchstart', e => {
    gesture = null;
    if (e.touches.length !== 1 || !session) return;
    const drag = layer === 'sheet' && (e.target.closest('.dialog-heading') ||
      (e.target.closest('.sheet-scroll') && $('.sheet-scroll').scrollTop === 0));
    if (!drag && (layer || !main.contains(e.target))) return;
    const { clientX: x, clientY: y } = e.touches[0];
    gesture = { x, y, drag, at:session.at, started:Date.now() };
  }, { passive:true });
  document.addEventListener('touchend', e => {
    const g = gesture;
    gesture = null;
    if (!g || !session || e.touches.length || g.at !== session.at || Date.now() - g.started > 850) return;
    const dx = e.changedTouches[0].clientX - g.x;
    const dy = e.changedTouches[0].clientY - g.y;
    if (g.drag && layer === 'sheet' && dy > 72 && dy > 1.6 * Math.abs(dx)) dismiss();
    else if (!layer && Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.65)) step(dx < 0 ? 1 : -1);
  }, { passive:true });
  document.addEventListener('touchcancel', () => { gesture = null; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && exam()) tick(); });
  function storageStatus() {
    $('#storage').hidden = !Study.problem;
    $('#storage').textContent = Study.problem;
  }
  window.addEventListener('study-saved', storageStatus);
  function bootstrap() {
    applySettings();
    storageStatus();
    if (slot().exam) enter('exam', slot().exam);
    else home();
  }
  bootstrap();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();

