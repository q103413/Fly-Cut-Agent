// Shared by the workbench, the standalone bundle and the local planner.
// Keep existing media IDs and choice indices stable for old projects.
globalThis.FlyCutCatalog = (() => {
  const posts = {
    none: '原画', neon: '霓虹光轨', blast: '爆破粒子', film: '胶片漏光',
    embers: '金色火花', snow: '飞雪', petals: '落樱',
  };
  const scenes = [
    ['旅行大片', 0, '舒展', [2.4, 1.8, 2, 1.4, 2.8], .3],
    ['极限运动', 1, '快切', [1, .64, .8, 1.32, .92], .72],
    ['日常记录', 2, '慢叙', [3, 2.4, 2.8, 2.2], .16],
    ['美食探店', 3, '特写', [1.4, 2, 1.24, 1.8], .35],
    ['城市夜景', 4, '律动', [1.8, 1.28, 2.2, 1.64], .48],
    ['产品广告', 5, '聚焦', [1.52, 1, 1.2, 2.4], .24],
    ['霓虹街头', 9, '疾速', [.84, .56, 1.12, .68, 1.68], .76, 'neon'],
    ['演唱现场', 10, '强拍', [.64, .64, 1.28, .64, 1.92], .82, 'blast'],
    ['胶片人像', 11, '柔光', [2.8, 1.96, 2.48, 3], .12, 'film'],
    ['萌宠日记', 12, '轻快', [1.36, .84, 1.08, 1.96], .55, 'petals'],
    ['雪山航拍', 13, '长镜', [3, 2.48, 1.92, 2.88], .28, 'snow'],
    ['国风江湖', 14, '张弛', [2.16, .72, .6, 1.04, 2.6], .64, 'embers'],
  ].map(([name, cover, rhythm, times, motion, post = 'none']) => ({ name, cover, rhythm, times, motion, post }));
  const hits = [
    ['追浪假期', 6, 8, '舒展慢切', 'none', [50,40,60,50], []],
    ['极速狂飙', 7, 5, '极速切换', 'none', [20,15,25,20,15,30], []],
    ['夏日派对', 8, 5.6, '轻快律动', 'none', [35,25,30,50], []],
    ['赛博疾速', 15, 6, '霓虹追光', 'neon', [18,22,20,26,15,16,33], [2,5]],
    ['高燃卡点', 16, 4.8, '强拍快切', 'blast', [20,12,16,12,20,12,28], [3]],
    ['落日电影', 17, 8.4, '温暖慢镜', 'film', [55,45,40,70], [1,3]],
    ['逆光花火', 18, 6.4, '渐进升温', 'embers', [40,32,24,16,16,32], [4]],
    ['冰雪冲线', 19, 5.2, '加速冲刺', 'snow', [30,24,20,16,12,10,18], [2]],
    ['东方幻境', 20, 7.2, '古风起落', 'petals', [46,30,24,28,52], [1,4]],
  ].map(([name, cover, seconds, rhythm, post = 'none', frames, transitions]) => ({ name, cover, seconds, rhythm, post, frames, transitions }));
  // Timings are in frames at 25 fps. New cuts reuse the project's original demo media.
  const collections = [
    ['山海公路', '旅行', '远景慢推', 'none', [0,13,6,17,0], [65,45,55,50,85], 'drift'],
    ['燃动一刻', '运动', '快慢交替', 'none', [1,7,19,16,1,7,19,1], [26,14,18,14,30,16,20,62], 'rush'],
    ['周末小记', '日常', '轻松叙事', 'none', [2,12,3,8,11,2], [45,35,30,35,40,65], 'lemon'],
    ['街角寻味', '美食', '环境与特写', 'none', [3,4,3,2,3], [55,42,38,45,70], 'lemon'],
    ['不夜之城', '电影感', '城市漫游', 'none', [4,9,15,10,4], [65,40,28,32,85], 'haze'],
    ['新品亮相', '产品', '细节快切', 'none', [5,9,5,15,5], [40,16,24,16,54], 'drift'],
    ['街头脉冲', '卡点', '等拍快切', 'none', [9,7,15,1,4,16,10,9], [20,20,20,20,20,20,20,40], 'rush'],
    ['现场沸点', '卡点', '强弱交错', 'none', [10,16,8,10,18,16,10], [25,15,25,15,25,15,55], 'rush'],
    ['人像日记', '电影感', '逆光人像', 'none', [11,17,2,18,11], [80,65,55,70,105], 'haze'],
    ['毛球放假', '日常', '俏皮跳切', 'none', [12,2,12,0,12], [45,25,35,25,70], 'lemon'],
    ['雪线之上', '旅行', '慢入快出', 'none', [13,0,19,1,13,19,13], [96,74,55,40,25,20,65], 'drift'],
    ['山月入画', '电影感', '由缓入急', 'none', [14,20,13,14,18,20,14], [70,45,27,18,15,30,95], 'silk'],
  ];
  for (const [name, category, rhythm, post, sequence, frames, track] of collections) {
    hits.push({ name, category, rhythm, cover: scenes.length + hits.length, frames, sequence, post, track,
      seconds: frames.reduce((a, b) => a + b, 0) / 25, transitions: [] });
  }
  ['旅行','运动','日常','卡点','卡点','电影感','电影感','运动','电影感'].forEach((category,i) => { hits[i].category = category; });
  const music = {
    drift: '向风而行 · 旅行电子',
    rush: '超速脉冲 · 高燃运动',
    lemon: '柠檬气泡 · 轻快日常',
    haze: '落日来信 · 舒缓钢琴',
    silk: '山月回响 · 国风弦乐',
  };
  // Cover IDs are shared by presets and popular clips and stay stable across releases.
  const recommendations = [
    'drift', 'rush', 'haze', 'lemon', 'drift', 'drift', 'drift', 'rush', 'lemon',
    'rush', 'rush', 'haze', 'lemon', 'drift', 'silk', 'rush', 'rush', 'haze', 'drift', 'rush', 'silk',
  ];
  // One Gemini 3.8 Flash batch, using only built-in scene descriptors and music IDs.
  const musicPicks = {
    0: { track: 'drift', alt: 'silk', volume: 58, reason: '电子铺底配舒展长镜，旅途开阔感足，备选弦乐添东方意境',
      style: '旅行氛围电子，110BPM，合成器铺底与清脆拨弦，首秒风声扫频起势，尾段留白收束。' },
    1: { track: 'rush', alt: 'drift', volume: 75, reason: '高燃脉冲契合短镜头快切，首秒爆发强，备选电子作稳态反差',
      style: '高燃运动电子，138BPM，重低音与紧致军鼓，首秒反拍冲击吸睛，落点干脆利落收尾。' },
    2: { track: 'haze', alt: 'lemon', volume: 36, reason: '舒缓钢琴为慢叙留出原声与口播空间，备选轻快曲调增生活气息',
      style: '温润叙事钢琴，76BPM，原声钢琴与轻柔大提琴，首秒单音泛音点题，末拍自然衰减留白。' },
    3: { track: 'lemon', alt: 'drift', volume: 52, reason: '轻快弹跳节奏咬合特写切换，明快不抢人声，备选电子增摩登感',
      style: '轻快流行律动，104BPM，清亮吉他与轻敲击，首秒气泡弹跳音抓耳，中后段稳态收落。' },
    6: { track: 'drift', alt: 'haze', volume: 55, reason: '舒展电子呼应海风慢切与开阔视野，备选钢琴强化落日松弛感',
      style: '海岸Chill电子，108BPM，温暖电钢与宽广合成器，首秒浪涌滤波渐入，八秒处平稳收尾。' },
    7: { track: 'rush', alt: 'lemon', volume: 78, reason: '紧凑鼓组匹配极速短切，推背感足，备选轻快节奏制造反差张力',
      style: '硬核脉冲电子，140BPM，失真贝斯与急促踩镲，首秒引擎噪点切入，五秒满拍骤停定格。' },
    8: { track: 'lemon', alt: 'rush', volume: 65, reason: '明快律动衬托聚会活力与笑声，备选高燃脉冲适合高潮转场段落',
      style: '阳光放克流行，116BPM，切分吉他与清脆拍手声，首秒明亮和弦抓耳，欢快落于强拍。' },
    15: { track: 'rush', alt: 'silk', volume: 72, reason: '霓虹冷感配高频鼓点契合短切，备选国风弦乐营造东方赛博反差',
      style: '暗夜合成器波，136BPM，琶音器与工业鼓组，首秒霓虹电流脉冲切入，末段低音下潜收束。' },
  };
  const recommendMusic = (style) => style?.track || musicPicks[style?.cover]?.track || recommendations[style?.cover] || 'haze';
  function soundSettings({ muted, musicEnabled, musicTrack = 'drift', musicVolume = 35, musicId, voiceId, voiceVolume = 85 }) {
    if (typeof musicTrack !== 'string' || !Object.hasOwn(music, musicTrack))
      throw Error('请从内置曲库选择背景音乐');
    if (!Number.isInteger(musicVolume) || musicVolume < 1 || musicVolume > 100)
      throw Error('背景音乐音量应为 1 到 100 的整数');
    for (const id of [musicId, voiceId])
      if (id != null && (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id))) throw Error('音频引用无效');
    if (!Number.isInteger(voiceVolume) || voiceVolume < 1 || voiceVolume > 100) throw Error('配音音量应为 1 到 100 的整数');
    return { muted: !!muted, musicEnabled: musicEnabled === true, musicTrack, musicVolume,
      ...(musicId && { musicId }), ...(voiceId && { voiceId, voiceVolume }) };
  }
  const covers = [...scenes, ...hits].sort((a,b) => a.cover - b.cover);
  return { scenes, hits, covers, posts, music, musicPicks, recommendMusic, soundSettings, sheet: { columns: 8, rows: 6, width: 480, height: 270 } };
})();
