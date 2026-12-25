import { scenes, hits, music } from './catalog.mjs';
import { check, text } from './protocol.mjs';

export const musicBrief = '你是短视频配乐总监。按电影感、短视频开场抓力、镜头间隔、转场及原声留白，从给定曲库选最合适的两首。' +
  '避免全用快歌，兼顾首秒辨识度和风格反差，旅行重开阔，探店重节奏，口播留空间。只做风格匹配，不能声称有实时热榜或逐拍对齐。' +
  '只返回 JSON {"matches":[{"cover":0,"track":"drift","alt":"lemon","volume":60,"reason":"中文推荐理由","style":"原创纯音乐编曲提示词"}]}。' +
  '每个场景返回一条，cover 按输入。track 和 alt 必须是不同的曲库键。volume 为 10 至 80 的整数。reason 具体简短，限 32 字。' +
  'style 用 60 字以内中文给出音乐类型、速度、乐器、首秒钩子与落点，不写任何现有作品名、歌手名或歌词。';

export function musicContext(body) {
  const entries = body.presets === true ? [...scenes.slice(0, 4), ...hits.slice(0, 4)] :
    [body.cover === -1 ? { cover: -1, name: '自定义参考' } : [...scenes, ...hits].find(s => s.cover === body.cover)];
  check(entries[0], '场景不存在');
  const durations = body.durations ?? [];
  check(Array.isArray(durations) && durations.length <= 60 &&
    durations.every(v => Number.isFinite(v) && v >= .12 && v <= 60), '镜头时长无效');
  return {
    music,
    pulse: { drift: '约110 BPM', rush: '约138 BPM，半拍感69', silk: '约85 BPM' },
    original: !body.presets && body.original === true,
    scenes: entries.map(({ name, cover, rhythm, times, seconds, frames, post }) => ({
      name, cover, rhythm, seconds, post,
      durations: !body.presets && durations.length ? durations : times || frames?.map(f => f/25),
    })),
  };
}

export function musicMatches(context, reply) {
  check(Array.isArray(reply?.matches), '模型未给出有效选曲');
  return context.scenes.map(({ cover }) => {
    const match = reply.matches.find(row => row?.cover === cover);
    const { track, alt, volume } = match || {};
    check([track, alt].every(id => typeof id === 'string' && Object.hasOwn(music, id)) && track !== alt &&
      Number.isInteger(volume) && volume >= 10 && volume <= 80, '模型建议无效，已保留原配乐');
    const reason = text(match.reason).slice(0, 64), style = text(match.style).slice(0, 160);
    check(reason && style && !/sk-[\w-]{12,}/.test(reason + style), '模型未提供有效配乐说明');
    return { cover, track, alt, volume: context.original ? Math.min(30, volume) : volume, reason, style };
  });
}
