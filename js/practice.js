'use strict';

window.Practice = (() => {
  const { MASTER_TARGET, ids, groups, byId, save } = Study;
  const seconds = 45 * 60;
  const slot = () => Study.activeSlot();
  const settings = () => Study.settings;

  function shuffle(items) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function shuffleAvoidFirst(items, avoidId) {
    const a = shuffle(items);
    if (avoidId && a.length > 1 && a[0] === avoidId) {
      const swapIdx = 1 + Math.floor(Math.random() * (a.length - 1));
      [a[0], a[swapIdx]] = [a[swapIdx], a[0]];
    }
    return a;
  }

  function randomPool() {
    const records = slot().records;
    return ids.filter(id => (records[id]?.randomStreak || 0) < MASTER_TARGET);
  }

  function wrongPool() {
    const records = slot().records;
    return ids.filter(id => records[id]?.wrong);
  }

  function queueFor(key, avoidId = null) {
    if (key === 'seq') return ids.slice();
    if (key === 'random') return shuffleAvoidFirst(randomPool(), avoidId);
    if (key === 'unseen') return ids.filter(id => !slot().records[id]);
    if (key === 'stars') return slot().favorites.slice();
    if (key.startsWith('chapter')) return groups[Number(key.slice(7))].slice();
    const wrong = wrongPool();
    return key === 'mixed' ? shuffleAvoidFirst(wrong, avoidId) : wrong;
  }

  const round = (queue, extra = {}) => ({ queue, at: 0, picks: {}, read: false, ...extra });
  const isPersistent = key => key === 'seq' || key === 'random' || key === 'wrong' || key === 'mixed' || key.startsWith('chapter');

  // Reconcile a saved dynamic session (random / wrong / mixed) against live mastery/wrong states.
  function syncDynamic(key, s) {
    const records = slot().records;
    const stillValid = id => key === 'random'
      ? (records[id]?.randomStreak || 0) < MASTER_TARGET
      : Boolean(records[id]?.wrong);

    // Preserve random review cards, but prune resolved mistakes across both book modes.
    const nextQueue = [];
    let nextAt = 0;
    let mappedAt = false;
    for (let i = 0; i < s.queue.length; i++) {
      const id = s.queue[i];
      const keep = stillValid(id) || (key === 'random' && Boolean(s.picks[id]));
      if (!keep) delete s.picks[id];
      if (keep) {
        if (!mappedAt && i >= s.at) {
          nextAt = nextQueue.length;
          mappedAt = true;
        }
        nextQueue.push(id);
      }
    }
    if (!nextQueue.length) return null;
    if (!mappedAt) nextAt = nextQueue.length - 1;
    if (nextQueue.length !== s.queue.length || nextAt !== s.at) {
      s.queue = nextQueue;
      s.at = nextAt;
      save(false);
    }
    return s;
  }

  function start(key, reset = false, options = {}) {
    const st = slot();
    const existing = st.sessions[key];

    if (existing && !reset) {
      if (key === 'random' || key === 'wrong' || key === 'mixed') {
        const synced = syncDynamic(key, existing);
        if (synced) return synced;
      } else {
        return existing;
      }
    }

    const avoidId = existing ? (options.keepRound ? existing.queue[existing.at] :
      existing.lastId ?? existing.queue[existing.queue.length - 1]) : null;
    const queue = queueFor(key, avoidId);
    const keepRound = options.keepRound && existing?.round;
    const prevRound = existing?.round || 0;
    const extra = (key === 'random' || key === 'wrong' || key === 'mixed')
      ? { round: keepRound ? existing.round : (reset ? prevRound + 1 : Math.max(1, prevRound)), lastId: null }
      : {};
    const s = round(queue, extra);

    if (isPersistent(key)) {
      if (queue.length) {
        st.sessions[key] = s;
      } else {
        delete st.sessions[key];
      }
      save();
    }
    return s;
  }

  function tally(s) {
    let right = 0, wrong = 0;
    for (const id of s.queue) {
      if (!s.picks[id]) continue;
      if (s.picks[id] === byId(id).answer) right++;
      else wrong++;
    }
    return { right, wrong, left: s.queue.length - right - wrong };
  }

  function removeWrong(id) {
    const r = slot().records[id];
    if (r) {
      r.wrong = false;
      r.streak = 0;
    }
  }

  function record(id, choice, modeKey = '') {
    const st = slot();
    const r = st.records[id] ||= {
      right: 0, wrongCount: 0, randomStreak: 0, streak: 0, lastWrongChoice: null, wrong: false
    };
    const isMistakeMode = modeKey === 'wrong' || modeKey === 'mixed';
    const isRandomMode = modeKey === 'random';

    if (choice !== byId(id).answer) {
      // A mistake re-entering the book must not inherit an old, locked answer.
      if (!r.wrong && !isMistakeMode) {
        for (const key of ['wrong', 'mixed']) {
          const previous = st.sessions[key];
          if (previous) delete previous.picks[id];
        }
      }
      const hadRandom = (r.randomStreak || 0) > 0;
      const hadWrongStreak = r.wrong && r.streak > 0;
      r.wrong = true;
      r.wrongCount++;
      r.lastWrongChoice = choice;
      r.streak = 0;
      r.randomStreak = 0;
      if (isMistakeMode && hadWrongStreak) {
        const rule = settings().rule;
        return rule ? `错题连对已清零，需重新连续答对 ${rule} 遍` : '答错了，留在错题本';
      }
      if (isRandomMode && hadRandom) {
        return MASTER_TARGET === 1 ? '已移回随机题池，并收入错题本' : '随机连对已清零，已收入错题本';
      }
      if (hadRandom && hadWrongStreak) {
        return MASTER_TARGET === 1 ? '随机通关已重置且错题连对已清零，留在错题本' : '随机与错题连对均已清零，留在错题本';
      }
      return '已收录到错题本';
    }

    r.right++;

    // Only answering correctly inside the mistake book counts toward removing it from the mistake book.
    if (isMistakeMode) {
      if (!r.wrong) return '';
      const rule = settings().rule;
      if (!rule) return '';
      r.streak++;
      if (r.streak >= rule) {
        removeWrong(id);
        return `连续答对 ${rule} 遍，已移出错题本`;
      }
      return `错题连对 ${r.streak}/${rule}，再对 ${rule - r.streak} 遍移出`;
    }

    // Answering correctly in random training advances this slot's mastery target.
    if (isRandomMode) {
      const current = r.randomStreak || 0;
      if (current < MASTER_TARGET) {
        r.randomStreak = current + 1;
        if (r.randomStreak >= MASTER_TARGET) {
          return MASTER_TARGET === 1
            ? '答对了，本题已移出本轮不再出现'
            : `连续答对 ${MASTER_TARGET} 遍，本题已通关不再出现`;
        }
        return `本档连对 ${r.randomStreak}/${MASTER_TARGET}，再对 ${MASTER_TARGET - r.randomStreak} 遍通关`;
      }
      return '';
    }

    return '';
  }

  function answer(s, choice, modeKey = '') {
    const id = s.queue[s.at];
    if (!id || s.read || !['A', 'B', 'C', 'D'].includes(choice) || (s.picks[id] && s.type !== 'final')) return;
    if (['random', 'wrong', 'mixed'].includes(modeKey)) s.lastId = id;
    s.picks[id] = choice;
    const notice = s.type === 'final' ? '' : record(id, choice, modeKey);
    const warning = s.type === 'live' && !s.warned && tally(s).wrong * (100 / s.queue.length) > 10;
    if (warning) s.warned = true;
    save();
    return { correct: choice === byId(id).answer, notice, warning };
  }

  // Largest remainder allocation with shuffled ties, then independent sampling without replacement.
  function sample(size) {
    const quotas = shuffle(groups).map(group => {
      const scaled = group.length * size;
      return { group, n: Math.floor(scaled / ids.length), rem: scaled % ids.length };
    }).sort((a, b) => b.rem - a.rem);
    const extra = size - quotas.reduce((sum, q) => sum + q.n, 0);
    return shuffle(quotas.flatMap(({ group, n }, i) => shuffle(group).slice(0, n + Number(i < extra))));
  }

  function begin(size, type) {
    const st = slot();
    if (st.exam) return st.exam;
    st.exam = { ...round(sample(size)), type, start: Date.now(), flags: [], warned: false };
    save();
    return st.exam;
  }

  function remaining(exam) {
    return Math.max(0, Math.min(seconds, seconds - Math.floor((Date.now() - exam.start) / 1000)));
  }

  function submit() {
    const st = slot();
    const e = st.exam;
    if (!e) return;
    // Live papers already recorded each choice. Deferred papers commit only the final choices here.
    if (e.type === 'final') {
      for (const id of e.queue) {
        if (e.picks[id]) record(id, e.picks[id], 'exam');
      }
    }
    const size = e.queue.length;
    const result = {
      time: Date.now(), duration: seconds - remaining(e), size, type: e.type,
      score: tally(e).right * (100 / size), queue: e.queue, picks: e.picks, flags: e.flags
    };
    st.history.unshift(result);
    st.exam = null;
    save();
    return result;
  }

  function analysis(h) {
    return groups.map((group, index) => {
      const items = group.filter(id => h.queue.includes(id));
      const right = items.filter(id => byId(id).answer === h.picks[id]).length;
      return { index, right, total: items.length, loss: (items.length - right) * (100 / h.size) };
    }).filter(c => c.total).sort((a, b) => b.loss - a.loss || a.index - b.index);
  }

  function review(h, wrongOnly) {
    const queue = wrongOnly ? h.queue.filter(id => h.picks[id] && h.picks[id] !== byId(id).answer) : h.queue;
    return { ...round(queue), picks: h.picks, read: true, flags: h.flags };
  }

  return {
    start,
    tally,
    answer,
    removeWrong,
    randomPool,
    wrongPool,
    begin,
    remaining,
    submit,
    sample,
    analysis,
    review
  };
})();
