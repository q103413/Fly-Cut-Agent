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
    ['追浪假期', 6, 8, '舒展慢切'],
    ['极速狂飙', 7, 5, '极速切换'],
    ['夏日派对', 8, 5.6, '轻快律动'],
    ['赛博疾速', 15, 6, '霓虹追光', 'neon', [18,22,20,26,15,16,33], [2,5]],
    ['高燃卡点', 16, 4.8, '强拍快切', 'blast', [20,12,16,12,20,12,28], [3]],
    ['落日电影', 17, 8.4, '温暖慢镜', 'film', [55,45,40,70], [1,3]],
    ['逆光花火', 18, 6.4, '渐进升温', 'embers', [40,32,24,16,16,32], [4]],
    ['冰雪冲线', 19, 5.2, '加速冲刺', 'snow', [30,24,20,16,12,10,18], [2]],
    ['东方幻境', 20, 7.2, '古风起落', 'petals', [46,30,24,28,52], [1,4]],
  ].map(([name, cover, seconds, rhythm, post = 'none', frames, transitions]) => ({ name, cover, seconds, rhythm, post, frames, transitions }));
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
  const recommendMusic = (style) => recommendations[style?.cover] || 'haze';
  function soundSettings({ muted, musicEnabled, musicTrack = 'drift', musicVolume = 35 }) {
    if (typeof musicTrack !== 'string' || !Object.hasOwn(music, musicTrack))
      throw Error('请从内置曲库选择背景音乐');
    if (!Number.isInteger(musicVolume) || musicVolume < 1 || musicVolume > 100)
      throw Error('背景音乐音量应为 1 到 100 的整数');
    return { muted: !!muted, musicEnabled: musicEnabled === true, musicTrack, musicVolume };
  }
  const covers = [...scenes, ...hits].sort((a,b) => a.cover - b.cover);
  return { scenes, hits, covers, posts, music, recommendMusic, soundSettings, sheet: { columns: 8, rows: 6, width: 480, height: 270 } };
})();
