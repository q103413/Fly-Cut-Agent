// Name a renderable light pass, separately from the entrance transition.
function namedPost(s) {
  if (/爆破|爆炸|炸裂粒子/.test(s)) return 'blast';
  if (/霓虹光轨|赛博光轨|霓虹特效|加(?:点|个)?霓虹/.test(s)) return 'neon';
  if (/胶片漏光|漏光|胶片特效/.test(s)) return 'film';
  if (/金色火花|火花|火星飞溅/.test(s)) return 'embers';
  if (/飞雪|飘雪|雪花|下雪/.test(s)) return 'snow';
  if (/落樱|樱花|花瓣/.test(s)) return 'petals';
  return '';
}
function wantsCombo(s) {
  return /(?:炫酷|酷炫|炫彩|动感|震撼|高燃|炸裂|炫一点|炫1点|拉满)/.test(s) ||
    /(?:增加|加上|添加|加点|加个|来点|来个|加)(?:1点|1些|些|点|个)?(?:特效|动效|转场)/.test(s);
}
const combo = [
  ['zoom', 'neon'], ['whip', 'blast'], ['spin', 'embers'], ['fly', 'neon'], ['magnet', 'embers'], ['vortex', 'neon'],
];

function soundChange(text) {
  const s = text.replace(/^(?:全片|全部|把)/, '');
  if (/^(?:静音吧?|关掉声音|去掉声音|声音关掉|关闭声音)$/.test(s))
    return { muted: true, musicEnabled: false, voiceId: null };
  if (/^(?:关闭|关掉|去掉|不要|取消)原声$/.test(s)) return { muted: true };
  if (/^(?:取消静音吧?|(?:开启|打开|恢复|保留)(?:原声|声音))$/.test(s)) return { muted: false };
  if (/^(?:关闭|关掉|去掉|不要|取消)(?:背景音乐|配乐|音乐)$/.test(s)) return { musicEnabled: false };
  if (/^(?:开启|打开|恢复|添加|加上|加点|加)(?:背景音乐|配乐|音乐)$/.test(s)) return { musicEnabled: true };
  const level = s.match(/^(?:背景音乐|配乐|音乐)(?:音量)?(?:调到|调成|设为|改成)?(\d{1,3})%?$/);
  if (level && +level[1] <= 100) return +level[1] ?
    { musicEnabled: true, musicVolume: +level[1] } : { musicEnabled: false };
  const name = s.match(/^(?:背景音乐|配乐|音乐)(?:换成|改成|选择|用)(.+)$/)?.[1];
  if (name) {
    const track = Object.entries(globalThis.FlyCutCatalog.music).find(([, title]) => title.split(' · ')[0] === name);
    if (track) return { musicEnabled: true, musicTrack: track[0], musicId: null };
  }
}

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
      .replace(/\s/g, '').replace(/(特效|动效|转场)\1+/g, '$1')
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
    if (/^(?:锁定|解锁|固定)第\d+(?:个)?(?:镜头|段|镜)$|^第\d+(?:个)?(?:镜头|段|镜)(?:锁定|解锁|固定)$/.test(s)) {
      p.clips[i].locked = !s.includes('解锁');
      continue;
    }
    const sound = soundChange(s);
    if (sound) {
      Object.assign(p, sound);
      if ('musicEnabled' in sound && 'autoMusic' in p) p.autoMusic=false;
      continue;
    }
    const post = namedPost(s);
    const hasFx = post || /后期|特效|动效|转场|旋转|飞入|甩镜|淡化|推近|磁力|吸附|相吸|吸引|螺旋|漩涡|飞来飞去/.test(s);
    if (hasFx && /(?:删除|删掉|去掉|移除|清空|取消|关掉|关闭|不要|去除|不用|无特效)/.test(s)) {
      const onlyPost = post || s.includes('后期');
      for (const c of list) {
        if (!onlyPost) c.effect = 'cut';
        if (onlyPost || !/转场|旋转|飞入|甩镜|淡化|推近|磁力|吸附|相吸|吸引|螺旋|漩涡|飞来飞去/.test(s)) c.post = 'none';
      }
      continue;
    }
    if (i !== null && /删除|删掉|去掉/.test(s)) {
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
      if (length < 0.12 || length > (p.projectLimit || 60)) throw Error('时长应在 0.12 到 ' + (p.projectLimit || 60) + ' 秒之间');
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
    if (/放慢节奏/.test(s)) {
      list.forEach((c) => {
        c.duration = Math.round(c.duration * 30) / 25;
      });
      continue;
    }
    if (/加快节奏|节奏快|快一点|紧凑/.test(s)) {
      list.forEach((c) => {
        c.duration = Math.max(0.12, Math.round(c.duration * 20) / 25);
      });
      continue;
    }
    const fx = /磁力|吸附|相吸|吸引|引力/.test(s) ? 'magnet' : /螺旋|漩涡|飞来飞去/.test(s) ? 'vortex' : /推近|推进|缩放|变焦/.test(s) ? 'zoom' : /甩镜|横移/.test(s) ? 'whip' : /取消特效|不要特效|直接切|硬切|去掉特效/.test(s)
      ? 'cut'
      : /飞入|飞进/.test(s)
        ? 'fly'
        : /旋转/.test(s)
          ? 'spin'
          : /淡入|淡化|叠化/.test(s)
            ? 'fade'
            : null;
    if (post || fx) {
      for (const c of list) {
        if (fx) c.effect = fx;
        if (post) c.post = post;
      }
      continue;
    }
    if (/减少特效|特效少点|特效弱1点|减弱特效/.test(s)) {
      list.forEach((c, k) => {
        c.post = 'none';
        c.effect = i === null && k % 3 === 0 ? 'fly' : 'cut';
      });
      if (i === null) p.intensity = 'soft';
      continue;
    }
    if (wantsCombo(s)) {
      list.forEach((c,k) => {
        const at = (i ?? k) % combo.length;
        [c.effect, c.post] = combo[at];
      });
      if (i === null) p.intensity = 'bold';
      continue;
    }
    throw Error('未识别“' + text + '”。试试“增加炫酷特效”“第2镜加飞雪”或“全部旋转”。');
  }
  for (const c of p.clips) {
    const m = p.media.find((m) => m.id === c.id);
    if (c.duration < 0.12 || c.duration + c.start > m.sourceDuration + 0.00001)
      throw Error('时长超出素材范围，请先调整入点或选用更长的素材');
  }
  if (p.clips.reduce((sum, c) => sum + c.duration, 0) > (p.projectLimit || 60)+.001) throw Error('总时长超过 ' + (p.projectLimit || 60) + ' 秒，请缩短镜头');
  return p;
}
if (typeof module !== 'undefined') module.exports = changePlan;

// Normalize spoken Mandarin before interpreting a bounded, reversible operation.
function spokenText(input) {
  const digit = (c) => '零一二三四五六七八九'.indexOf(c);
  return input.normalize('NFKC').replace(/\s/g, '').replace(/两/g, '二')
    .replace(/[零一二三四五六七八九十]+/g, (n) => {
      if (!n.includes('十')) return [...n].map(digit).join('');
      const [t, u] = n.split('十');
      return String(10 * (t ? digit(t) : 1) + (u ? digit(u) : 0));
    })
    .replace(/(\d)点(\d+)秒/g, '$1.$2秒').replace(/(\d+)秒半/g, '$1.5秒')
    .replace(/(\d+)比(\d+)/g, '$1:$2')
    .replace(/[！!。？?，,、;；]+$/g, '').replace(/^(?:你好|飞剪|小飞|请你|麻烦你|麻烦|能不能|帮我|请|给我|我想要|我想|，|,)+/g, '');
}

function dialogueIntent(input, state = {}) {
  const s = spokenText(input);
  const { editing, focus, count = 0 } = state;
  if (!s) return { type: 'help' };
  const sound = soundChange(s);
  if (sound) return editing ? { type: 'edit', text: s, target: 0 } : { type: 'sound', sound };
  if (/^(?:为什么|为何|怎么会|什么是|如何|怎样)/.test(s)) return { type: 'help' };
  if (/(?:(?<!分)别|不要|不用|不想|不能|取消|停止)(?:再)?(?:给第\d+(?:段|镜头|镜))?(?:添加|增加|加|改|换|删除)/.test(s)) return { type: 'no' };
  if (/^(?:关闭语音|别听了|停止监听|结束对话|关闭麦克风|停止录音|停止语音)$/.test(s)) return { type: 'stop' };
  if (/^(?:好|好的|是|是的|可以|确认|确定|没问题|就这样|继续吧)$/.test(s)) return { type: 'yes' };
  if (/^(?:取消|算了|不要|不用了|不是|否|先不|算了吧)$/.test(s)) return { type: 'no' };
  if (/^(?:停止任务|取消任务|取消剪辑|取消合成|中止任务)$/.test(s)) return { type: 'cancel' };
  if (/^(?:不要|别|先别|不用|不想|不能|不删除|不合成|不导出|不确认|停止)/.test(s) && !s.includes('特效')) return { type: 'no' };
  if (/^(?:帮助|怎么用|能做什么|你能做什么|查看指令|怎么操作|你会什么)$/.test(s)) return { type: 'help' };
  if (/^(?:撤销|回退|上1步|退1步|还原|撤回)(?:刚才的操作|上1步|1步)?$/.test(s)) return { type: 'undo' };
  if (/^(?:返回|回到工作台|返回工作台|打开工作台|关闭预览|重新开始|退出编辑)$/.test(s)) return { type: 'home' };
  if (/^(?:查看|打开)?我的作品$/.test(s)) return { type: 'works' };
  if (/^(?:继续精修|继续编辑|查看方案|编辑方案|打开方案|返回编辑)$/.test(s)) return { type: 'review' };
  if (/^(?:现在|当前|查看|告诉我)?(?:的)?(?:状态|进度|剪了多久|方案时长|多少秒|有几镜|多长|有几个镜头|有多少素材|几秒了|什么情况)$/.test(s)) return { type: 'status' };
  if (/^(?:暂停|播放|继续播放|重新播放|重播)(?:视频|成片|参考片)?$/.test(s)) return { type: 'video', pause: s.includes('暂停'), reset: s.includes('重') };
  if (/^(?:下载|保存|导出)(?:工程|工程文件|项目|项目文件)$/.test(s)) return { type: 'project' };
  if (/^(?:下载|保存)(?:成片|影片|视频|mp4)$/i.test(s)) return { type: 'download' };
  if (/^(?:确认|开始|现在|直接)?(?:并)?(?:合成|渲染|导出|生成成片|出片)(?:视频|影片|成片|吧|mp4)?$/i.test(s))
    return { type: 'render', confirm: s.startsWith('确认') };
  if (/^(?:上传|选择|添加|导入|打开)(?:我的|本地)?(?:素材|视频|图片|文件|同款|同款视频|参考片|参考视频|参考素材)$/.test(s))
    return { type: 'upload', reference: /参考|同款/.test(s) };
  if (/^(?:选用|使用|切换到|切换|换成|选择|用)(?:模型)?(?:内置剪辑|内置模型|第\d+个模型)$/.test(s))
    return { type: 'model', index: +(s.match(/\d+/)?.[0] || 0) };
  if (editing && !/重新剪|重新生成|重剪/.test(s)) {
    let text = s.replace(/(特效|动效|转场)(?:[、,。;；]*\1)+/g, '$1')
      .replace(/(?:然后|接着|并且)/g, '，').replace(/[、,。；]/g, '，').replace(/，+/g, '，')
      .replace(/第(\d+)个?(?:镜头|镜|片段|段)/g, '第$1段').replace(/第(\d+)个(?!素)/g, '第$1段')
      .replace(/最后(?:1)?个?(?:镜头|镜|片段|段)/g, '第' + count + '段')
      .replace(/(?:开头|第1段)(?:镜头)?(?=改|换|缩|短|长|加)/g, '第1段')
      .replace(/(?:移动到|挪到|放在|放到)(?:最前面?|最开始|开头)/g, '移到开头')
      .replace(/(?:移动到|挪到|放在|放到)(?:最后面?|末尾|结尾)/g, '移到最后')
      .replace(/(?:调到|改到|缩到|缩成|设成|变成|改成了|缩短为|延长到|变为|调整到)(?=\d)/g, '改成')
      .replace(/段(\d+(?:\.\d+)?)秒/g, '段改成$1秒')
      .replace(/(?:太长了?|短1点|快1点|快1些|短1些|缩短1点|加快1点)/g, '加快节奏')
      .replace(/(?:太短了?|长1点|慢1点|慢1些|长1些|延长1点)/g, '放慢节奏')
      .replace(/^(?:把)?(?:声音关掉|关掉声音|去掉声音|静音吧|关闭声音)$/, '静音')
      .replace(/^(?:恢复声音|打开声音|取消静音吧)$/, '恢复原声')
      .replace(/直切/g, '直接切').replace(/淡进/g, '淡入');
    let target = +(text.match(/第(\d+)段/)?.[1] || 0);
    const again = /^(?:再|它|这段|这个镜头|这一镜|这1镜|刚才的|同1镜|改成|换成|短|长|换1个|换个素材|加快节奏|放慢节奏)/.test(text);
    if (!target && again && focus && !/全片|全部|每个|每段|所有|整体/.test(text)) {
      target = focus;
      text = '第' + focus + '段' + text;
    }
    if (target && !/特效|转场|动效|后期/.test(text) && !namedPost(text) && /换1个|换掉|换1镜|换个镜头|换个素材|换成别的|换1段|换个画面/.test(text))
      return { type: 'replace', target };
    if (target && /^(?:看看|选择|定位|看|选中|切到)?第\d+段$/.test(text)) return { type: 'focus', target };
    if (!target && /^(?:删掉|删除|去掉|换掉)(?:这段|这个镜头|镜头|1段)?$/.test(text))
      return { type: 'askShot', action: s.includes('换') ? '换1个' : '删除' };
    if (/移到开头|放在最前/.test(text)) target = 1;
    if (/移到最后|移到末尾/.test(text)) target = count;
    return { type: 'edit', text, target: /删掉|删除|去掉/.test(text) ? 0 : target };
  }
  const scenes = [/旅行|旅游|旅拍/, /极限|运动|体育/, /日常|生活|记录|vlog/i, /美食|探店/, /城市|夜景/, /产品|广告|商品/, /追浪|假期/, /极速|狂飙/, /夏日|派对/];
  let scene = scenes.findIndex((pattern) => pattern.test(s));
  const exact = globalThis.FlyCutCatalog?.covers.find(item => s.includes(spokenText(item.name)));
  if (exact) scene = exact.cover;
  if (scene < 0 && /热门|内置参考/.test(s)) scene = 6;
  const ratio = /竖屏|竖版|9:16/.test(s) ? '9:16' : /横屏|横版|16:9/.test(s) ? '16:9' :
    /方形|方版|1:1/.test(s) ? '1:1' : /4:5/.test(s) ? '4:5' : '';
  const fx = /磁力|吸附|相吸|吸引|引力/.test(s) ? 'magnet' : /螺旋|漩涡|飞来飞去/.test(s) ? 'vortex' : /跟随参考|跟着参考/.test(s) ? 'match' : /直切|硬切|无特效/.test(s) ? 'cut' :
    /淡入|淡化/.test(s) ? 'fade' : /飞入/.test(s) ? 'fly' : /旋转/.test(s) ? 'spin' :
    /推近/.test(s) ? 'zoom' : /甩镜/.test(s) ? 'whip' : '';
  const sample = /示例|样例|演示素材/.test(s);
  const reference = /上传的?同款|上传的参考|我的参考|按参考片|用参考视频/.test(s);
  const limit = s.match(/(\d+(?:\.\d+)?)秒/)?.[1];
  const start = /剪辑|试剪|剪同款|开剪|剪1|剪个|剪成|帮我剪|生成|开始|重剪|重新剪|做1|做个/.test(s);
  const extras = exact ? s.replace(spokenText(exact.name), '') : s;
  const post = /不要特效|无特效|去掉特效|无后期/.test(extras) ? 'none' :
    namedPost(extras) || (wantsCombo(extras) ? 'combo' : '');
  if (scene >= 0 || sample || ratio || limit || fx || start || reference || post)
    return { type: 'setup', scene, sample, ratio, limit, fx, start, reference, post };
  return { type: 'unknown' };
}
