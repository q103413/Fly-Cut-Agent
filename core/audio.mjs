import { check, text } from './protocol.mjs';

export const suno = 'suno-v6', hailuo = 'music-2.5+', doubao = 'doubao-seed-tts-3.0';
export const audioModels = [
  { id: suno, name: 'Suno V6', audio: 'music', versions: ['v6', 'v6-wild', 'v6-mini'] },
  { id: hailuo, name: '海螺音乐 2.5+', audio: 'music',
    rates: ['16000', '24000', '32000', '44100'], bitrates: ['32000', '64000', '128000', '256000'] },
  { id: doubao, name: '豆包语音 3.0', audio: 'voice',
    languages: {
      auto: '自动识别', zh: '普通话', yue: '粤语',
      ...Object.fromEntries(Object.entries({
        beijing: '北京话', changsha: '长沙话', dongbei: '东北话', henan: '河南话',
        hubei: '湖北话', kejia: '客家话', minnan: '闽南语', nanchang: '南昌话',
        nanjing: '南京话', shaanxi: '陕西话', shandong: '山东话', shanghai: '上海话',
        sichuan: '四川话', taiwan: '台湾口音', tangshan: '唐山话', tianjin: '天津话',
      }).map(([k,v]) => ['zh-CN-x-' + k, v])),
    },
    scales: ['0.5', '0.75', '1.0', '1.25', '1.5', '2.0'],
    pitches: ['-12', '-6', '-3', '0', '3', '6', '12'],
    rates: ['8000', '16000', '22050', '24000', '32000', '44100', '48000'],
  },
];

export function audioPayload(input, config) {
  const model = config.id, prompt = text(input.prompt);
  const lyrics = text(input.lyrics), instructions = text(input.instructions);
  check(!/sk-[a-zA-Z0-9_-]{12,}/.test([prompt, lyrics, instructions, input.voice_id].join(' ')), '请勿提交密钥');
  check(prompt.length <= 1000, '朗读文本或音乐描述限 1000 字');
  const pick = (key, list, fallback) => {
    const v = input[key] ?? fallback;
    check(list.includes(v), '音频参数无效，请检查 ' + key);
    return v;
  };
  if (model === doubao) {
    check(prompt, '请填写朗读文本');
    const voice = text(input.voice_id);
    check(!voice || /^[\w-]{1,128}$/.test(voice), '请使用豆包 3.0 音色 ID');
    check(instructions.length <= 120, '表达指令限 120 字');
    const format = pick('format', ['mp3', 'wav', 'ogg_opus'], 'mp3');
    const params = {
      language_code: pick('language_code', Object.keys(config.languages), 'auto'),
      speed: pick('speed', config.scales, '1.0'), volume: pick('volume', config.scales, '1.0'),
      pitch: pick('pitch', config.pitches, '0'), format,
      sample_rate: format === 'ogg_opus' ? '48000' : pick('sample_rate', config.rates, '24000'),
    };
    if (voice) params.voice_id = voice;
    if (instructions && instructions !== 'none') params.instructions = instructions;
    return { model, prompt, params };
  }
  const mode = pick('mode', ['song', 'instrumental'], 'instrumental');
  check(lyrics.length <= 5000, '歌词限 5000 字');
  check(prompt || (mode === 'song' && lyrics), '请填写音乐风格或歌词');
  if (model === hailuo && mode === 'song') check(lyrics, '海螺歌曲模式请填写歌词');
  const params = model === suno ? {
    make_instrumental: mode, mv: pick('mv', config.versions, 'v6'),
  } : {
    is_instrumental: mode, sample_rate: pick('sample_rate', config.rates, '44100'),
    bitrate: pick('bitrate', config.bitrates, '256000'),
  };
  if (mode === 'song') {
    if (lyrics) params.lyrics = lyrics;
    if (model === suno) params.vocal_gender = pick('vocal_gender', ['auto','m','f'], 'auto');
  }
  return { model, prompt, params };
}

// Only accept provider result fields. The caller validates each URL before storage and download.
export function audioResults(status, model) {
  let values = status.result_urls ?? status.result_url;
  if (typeof values === 'string' && values.trim().startsWith('[')) {
    try { values = JSON.parse(values); } catch { values = []; }
  }
  if (!Array.isArray(values)) values = [values];
  const list = values.map(v => typeof v === 'string' ? v : v?.audio_url ?? v?.url);
  check(list.length && list.length <= (model === suno ? 2 : 1) &&
    list.every(v => typeof v === 'string' && v.length && v.length <= 16384), '待核对音频结果链接，请继续查询原任务');
  return [...new Set(list)];
}
