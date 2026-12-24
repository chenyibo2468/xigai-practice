'use strict';

window.Study = (() => {
  const V1_KEY = 'xigai.study.2026.v1';
  const V2_KEY = 'xigai.study.2026.v2';
  const MASTER_TARGET = 1;
  const MAX_STREAK = 3;
  const bank = window.QUESTION_BANK;
  const ids = bank.questions.map(q => q.id);
  const idSet = new Set(ids);
  const byId = id => bank.questions[id - 1];
  const groups = bank.chapters.map(c => ids.filter(id => byId(id).chapterIndex === c.index));

  const defaultSettings = () => ({ auto: true, delay: 400, rule: 3, font: 0, theme: 'light' });
  const makeSlotId = () => 'slot_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const freshSlot = (name = '默认存档', id = makeSlotId()) => {
    const now = Date.now();
    return {
      id,
      name: String(name || '默认存档').trim().slice(0, 24) || '默认存档',
      createdAt: now,
      updatedAt: now,
      records: {},
      favorites: [],
      sessions: {},
      history: [],
      exam: null
    };
  };
  const freshRoot = () => {
    const slot = freshSlot('默认存档', 'slot_default');
    return {
      version: 2,
      bank: bank.title,
      activeSlotId: slot.id,
      settings: defaultSettings(),
      slots: [slot]
    };
  };

  // Validators for both v1 (legacy migration) and v2 (multi-slot).
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const number = n => Number.isSafeInteger(n) && n >= 0;
  const list = x => Array.isArray(x) && new Set(x).size === x.length && x.every(id => idSet.has(id));
  const choices = (x, queue) => {
    if (!object(x)) return false;
    const qSet = new Set(queue);
    return Object.entries(x).every(([k, v]) =>
      String(+k) === k && qSet.has(+k) && ['A', 'B', 'C', 'D'].includes(v));
  };
  const baseSession = x => object(x) && list(x.queue) && x.queue.length > 0 &&
    number(x.at) && x.at < x.queue.length && choices(x.picks, x.queue) && typeof x.read === 'boolean';
  const paper = x => object(x) && ['live', 'final'].includes(x.type) && list(x.queue) &&
    [50, 100].includes(x.queue.length) && choices(x.picks, x.queue) &&
    list(x.flags) && x.flags.every(id => x.queue.includes(id));

  function validSettings(p, allowRule3 = true) {
    if (!object(p)) return false;
    const rules = allowRule3 ? [0, 1, 2, 3] : [0, 1, 2];
    return typeof p.auto === 'boolean' &&
      [300, 400, 500, 800].includes(p.delay) &&
      rules.includes(p.rule) &&
      [0, 1, 2].includes(p.font) &&
      ['light', 'dark'].includes(p.theme);
  }

  function validRecord(k, r, isV2) {
    if (String(+k) !== k || !idSet.has(+k) || !object(r) ||
      !number(r.right) || !number(r.wrongCount) || !number(r.streak) ||
      r.streak > r.right || typeof r.wrong !== 'boolean' || !(r.right + r.wrongCount) ||
      (r.wrong && !r.wrongCount) || (r.streak && !r.wrong) ||
      r.lastWrongChoice === byId(+k).answer ||
      (r.wrongCount ? !['A', 'B', 'C', 'D'].includes(r.lastWrongChoice) : r.lastWrongChoice !== null)) {
      return false;
    }
    if (isV2) {
      if (r.streak > MAX_STREAK || !number(r.randomStreak) || r.randomStreak > MAX_STREAK || r.randomStreak > r.right) return false;
    }
    return true;
  }

  function validSessions(sessions, isV2) {
    if (!object(sessions)) return false;
    for (const [k, s] of Object.entries(sessions)) {
      if (!baseSession(s) || 'type' in s || 'flags' in s) return false;
      if (k === 'seq') {
        if (ids.join() !== s.queue.join()) return false;
      } else if (/^chapter(0|[1-9]\d?)$/.test(k)) {
        const expected = groups[+k.slice(7)];
        if (!expected || expected.join() !== s.queue.join()) return false;
      } else if (isV2 && ['random', 'wrong', 'mixed'].includes(k)) {
        if (s.round !== undefined && (!number(s.round) || s.round < 1)) return false;
        if (s.lastId !== undefined && s.lastId !== null && !idSet.has(s.lastId)) return false;
      } else {
        return false;
      }
    }
    return true;
  }

  function validExam(e) {
    return e === null || (baseSession(e) && paper(e) && !e.read &&
      number(e.start) && e.start <= Date.now() + 60000 && typeof e.warned === 'boolean');
  }

  function validHistory(hList) {
    return Array.isArray(hList) && hList.every(h =>
      paper(h) && number(h.time) && h.time < 8640000000000000 &&
      number(h.duration) && h.duration <= 2700 && h.size === h.queue.length &&
      h.score === h.queue.filter(id => h.picks[id] === byId(id).answer).length * (100 / h.size));
  }

  function validV1(x) {
    const v1Fields = ['version', 'bank', 'records', 'favorites', 'sessions', 'history', 'exam', 'settings'];
    if (!object(x) || Object.keys(x).some(k => !v1Fields.includes(k)) ||
      x.version !== 1 || x.bank !== bank.title || !validSettings(x.settings, false) ||
      !object(x.records) || !list(x.favorites) || !validSessions(x.sessions, false) ||
      !validExam(x.exam) || !validHistory(x.history)) return false;
    for (const [k, r] of Object.entries(x.records)) {
      if (!validRecord(k, r, false)) return false;
    }
    return true;
  }

  function validSlot(slot) {
    const slotFields = ['id', 'name', 'createdAt', 'updatedAt', 'records', 'favorites', 'sessions', 'history', 'exam'];
    if (!object(slot) || Object.keys(slot).some(k => !slotFields.includes(k)) ||
      typeof slot.id !== 'string' || !slot.id ||
      typeof slot.name !== 'string' || !slot.name.trim() ||
      !number(slot.createdAt) || !number(slot.updatedAt) ||
      !object(slot.records) || !list(slot.favorites) || !validSessions(slot.sessions, true) ||
      !validExam(slot.exam) || !validHistory(slot.history)) return false;
    for (const [k, r] of Object.entries(slot.records)) {
      if (!validRecord(k, r, true)) return false;
    }
    return true;
  }

  function validV2(x) {
    const v2Fields = ['version', 'bank', 'activeSlotId', 'settings', 'slots'];
    if (!object(x) || Object.keys(x).some(k => !v2Fields.includes(k)) ||
      x.version !== 2 || x.bank !== bank.title ||
      !validSettings(x.settings, true) || !Array.isArray(x.slots) || !x.slots.length) return false;
    const seen = new Set();
    for (const slot of x.slots) {
      if (!validSlot(slot) || seen.has(slot.id)) return false;
      seen.add(slot.id);
    }
    return typeof x.activeSlotId === 'string' && seen.has(x.activeSlotId);
  }

  function migrateV1(v1) {
    const slot = freshSlot('默认存档', 'slot_migrated');
    const records = {};
    for (const [k, r] of Object.entries(v1.records)) {
      records[k] = {
        right: r.right,
        wrongCount: r.wrongCount,
        randomStreak: 0,
        streak: r.wrong ? Math.min(r.streak, 2) : 0,
        lastWrongChoice: r.lastWrongChoice,
        wrong: r.wrong
      };
    }
    slot.records = records;
    slot.favorites = v1.favorites.slice();
    slot.sessions = v1.sessions;
    slot.history = v1.history;
    slot.exam = v1.exam;
    return {
      version: 2,
      bank: bank.title,
      activeSlotId: slot.id,
      settings: { ...v1.settings, rule: 3 },
      slots: [slot]
    };
  }

  const root = freshRoot();
  let problem = '';
  try {
    const rawV2 = localStorage.getItem(V2_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (!validV2(parsed)) throw new Error();
      Object.assign(root, parsed);
    } else {
      const rawV1 = localStorage.getItem(V1_KEY);
      if (rawV1) {
        const parsed = JSON.parse(rawV1);
        if (!validV1(parsed)) throw new Error();
        Object.assign(root, migrateV1(parsed));
        localStorage.setItem(V2_KEY, JSON.stringify(root));
      }
    }
  } catch {
    problem = '未能读取本地进度，请检查浏览器存储权限或导入备份。';
  }

  function activeSlot() {
    return root.slots.find(s => s.id === root.activeSlotId) || root.slots[0];
  }

  function touch(slot = activeSlot()) {
    if (slot) slot.updatedAt = Date.now();
  }

  function save(updateTime = true) {
    if (updateTime) touch();
    try {
      localStorage.setItem(V2_KEY, JSON.stringify(root));
      problem = '';
    } catch {
      problem = '浏览器无法保存进度，本次记录仅在当前页面有效，请及时导出备份。';
    }
    window.dispatchEvent(new Event('study-saved'));
  }

  function nextSlotName() {
    const used = new Set(root.slots.map(s => s.name));
    for (let i = 1; i <= used.size + 1; i++) {
      const candidate = `存档 ${i}`;
      if (!used.has(candidate)) return candidate;
    }
  }

  function createSlot(name) {
    if (activeSlot().exam) return false;
    const clean = String(name || '').trim().slice(0, 24) || nextSlotName();
    const slot = freshSlot(clean);
    root.slots.unshift(slot);
    root.activeSlotId = slot.id;
    save(false);
    return slot;
  }

  function switchSlot(id) {
    if (activeSlot().exam) return false;
    const target = root.slots.find(s => s.id === id);
    if (!target || target.id === root.activeSlotId) return false;
    root.activeSlotId = target.id;
    save(false);
    return true;
  }

  function renameSlot(id, name) {
    const target = root.slots.find(s => s.id === id);
    const clean = String(name || '').trim().slice(0, 24);
    if (!target || !clean) return false;
    target.name = clean;
    target.updatedAt = Date.now();
    save(false);
    return true;
  }

  function resetSlot(id = root.activeSlotId) {
    if (activeSlot().exam && id === root.activeSlotId) return false;
    const idx = root.slots.findIndex(s => s.id === id);
    if (idx < 0) return false;
    const old = root.slots[idx];
    const clean = freshSlot(old.name, old.id);
    clean.createdAt = old.createdAt;
    root.slots[idx] = clean;
    save(false);
    return true;
  }

  function deleteSlot(id) {
    if (activeSlot().exam && id === root.activeSlotId) return false;
    if (root.slots.length <= 1) return false;
    const idx = root.slots.findIndex(s => s.id === id);
    if (idx < 0) return false;
    root.slots.splice(idx, 1);
    if (root.activeSlotId === id) {
      root.activeSlotId = root.slots[0].id;
    }
    save(false);
    return true;
  }

  function clear() {
    if (activeSlot().exam) return false;
    const settings = root.settings;
    const fresh = freshRoot();
    fresh.settings = settings;
    Object.assign(root, fresh);
    save(false);
  }

  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(root, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = '习概学习进度-' + new Date().toLocaleDateString('sv-SE') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function parse(raw) {
    const x = JSON.parse(raw);
    if (validV2(x)) return x;
    if (validV1(x)) return migrateV1(x);
    throw new Error('进度文件格式或题库不匹配');
  }

  function restore(x) {
    if (activeSlot().exam) return false;
    if (!validV2(x)) throw new Error('无效的进度');
    Object.assign(root, x);
    save(false);
  }

  function favorite(id) {
    const slot = activeSlot();
    const i = slot.favorites.indexOf(id);
    if (i < 0) slot.favorites.push(id);
    else slot.favorites.splice(i, 1);
    save();
  }

  function stats(queue = ids, slot = activeSlot()) {
    let done = 0, right = 0, attempts = 0, wrong = 0, mastered = 0, steps = 0;
    for (const id of queue) {
      const r = slot.records[id];
      if (!r) continue;
      done++;
      right += r.right;
      attempts += r.right + r.wrongCount;
      if (r.wrong) wrong++;
      const rs = Math.min(MASTER_TARGET, r.randomStreak || 0);
      steps += rs;
      if (rs >= MASTER_TARGET) mastered++;
    }
    const maxSteps = queue.length * MASTER_TARGET;
    return {
      done,
      wrong,
      mastered,
      remaining: queue.length - mastered,
      steps,
      maxSteps,
      rate: attempts ? Math.round(right * 100 / attempts) + '%' : '—'
    };
  }

  return {
    MASTER_TARGET,
    bank,
    ids,
    groups,
    byId,
    get root() { return root; },
    get settings() { return root.settings; },
    get slots() { return root.slots; },
    get state() { return activeSlot(); },
    activeSlot,
    nextSlotName,
    createSlot,
    switchSlot,
    renameSlot,
    resetSlot,
    deleteSlot,
    save,
    clear,
    backup,
    parse,
    restore,
    favorite,
    stats,
    get problem() { return problem; }
  };
})();
