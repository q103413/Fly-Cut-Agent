// Local, bounded editing commands. Always produce a new reviewable draft.
function changePlan(plan, input) {
  const p = structuredClone(plan);
  const clauses = input
    .trim()
    .split(/[。；，,;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!clauses.length || clauses.length > 8) throw Error('每次可输入 1 至 8 条短指令');
  for (const text of clauses) {
    const s = text
      .replace(/\s/g, '')
      .replace(/[一二三四五六七八九]/g, (c) => String('〇一二三四五六七八九'.indexOf(c)));
    const match = s.match(/第(\d+)(?:个)?(?:镜头|段|镜)/);
    const i = match
      ? Number(match[1]) - 1
      : /最后(?:1)?(?:个)?(?:镜头|段)/.test(s)
        ? p.clips.length - 1
        : /开场|开头|首镜/.test(s) && !s.includes('移')
          ? 0
          : null;
    if (i !== null && !p.clips[i]) throw Error('找不到对应镜头，请检查序号');
    const list = i === null ? p.clips : [p.clips[i]];
    if (/^(?:全片|全部)?(?:静音|关闭原声)$/.test(s)) {
      p.muted = true;
      continue;
    }
    if (/^(?:全片|全部)?(?:取消静音|保留原声|打开原声|恢复原声)$/.test(s)) {
      p.muted = false;
      continue;
    }
    if (i !== null && /删除|删掉|去掉/.test(s) && !s.includes('特效')) {
      if (p.clips.length === 1) throw Error('请至少保留一个镜头');
      p.clips.splice(i, 1);
      continue;
    }
    if (i !== null && /移到开头|放到开头|移到最后|移到末尾|放到最后|放在最前/.test(s)) {
      const [clip] = p.clips.splice(i, 1);
      if (/移到最后|移到末尾|放到最后/.test(s)) p.clips.push(clip);
      else p.clips.unshift(clip);
      continue;
    }
    const seconds = s.match(/(\d+(?:\.\d+)?)秒/);
    if (seconds && /改成|设为|改为|时长|剪到|缩短到/.test(s)) {
      const length = Number(seconds[1]);
      if (length < 0.12 || length > 60) throw Error('时长应在 0.12 到 60 秒之间');
      const all = i === null && !/每个|每段/.test(s);
      const scale = length / p.clips.reduce((sum, c) => sum + c.duration, 0);
      list.forEach((c) => {
        c.duration = Math.max(0.12, Math.round((all ? scale * c.duration : length) * 25) / 25);
      });
      if (all) {
        const diff = Math.round(length * 25) - list.reduce((a, c) => a + Math.round(c.duration * 25), 0);
        const longest = list.reduce((a, c) => (a.duration > c.duration ? a : c));
        longest.duration = Math.round(longest.duration * 25 + diff) / 25;
      }
      continue;
    }
    if (/加快节奏|节奏快|快一点|紧凑/.test(s)) {
      list.forEach((c) => {
        c.duration = Math.max(0.12, Math.round(c.duration * 20) / 25);
      });
      continue;
    }
    const fx = /推近|推进|缩放|变焦/.test(s) ? 'zoom' : /甩镜|横移/.test(s) ? 'whip' : /取消特效|不要特效|直接切|硬切|去掉特效/.test(s)
      ? 'cut'
      : /飞入|飞进/.test(s)
        ? 'fly'
        : /旋转/.test(s)
          ? 'spin'
          : /淡入|淡化|叠化/.test(s)
            ? 'fade'
            : null;
    if (fx) {
      list.forEach((c) => (c.effect = fx));
      continue;
    }
    throw Error('未识别“' + text + '”。可尝试「第2段改成1.5秒」或「全部旋转」。');
  }
  for (const c of p.clips) {
    const m = p.media.find((m) => m.id === c.id);
    if (c.duration < 0.12 || c.duration + c.start > m.sourceDuration + 0.00001)
      throw Error('时长超出素材范围，请先调整入点或选用更长的素材');
  }
  if (p.clips.reduce((sum, c) => sum + c.duration, 0) > 60.001) throw Error('总时长超过 60 秒，请缩短镜头');
  return p;
}
if (typeof module !== 'undefined') module.exports = changePlan;
