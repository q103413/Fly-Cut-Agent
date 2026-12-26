'use strict';
// Clip times use the same 25 fps grid as both exporters. No DOM or network here.
globalThis.FlyCutProject = (() => {
  const sizes = { '16:9':[1280,720], '3:2':[1080,720], '4:3':[960,720], '3:4':[810,1080],
    '1:1':[960,960], '9:16':[720,1280], '4:5':[864,1080] };
  const platforms = {
    base: ['通用', 'auto'], douyin: ['抖音','9:16'], red: ['小红书','3:4'], bili: ['B站','16:9'],
  };
  // Ordered formats must preserve continuity, especially speech, lessons and screen recordings.
  const topics = {
    general: ['综合',2,'按素材特点选择镜头','fade'],
    lesson: ['教学',2,'按步骤保留讲解，完整展示课件','cut','contain'],
    family: ['宝妈亲子',2,'按时间顺序记录成长，保留现场声','fade','cover'],
    finance: ['金融',5,'保留图表边缘和解读顺序，少用转场','cut','contain'],
    talk: ['口播',2,'保留连续人声，直接切换','cut','cover'],
    travel: ['旅行',0,'长短镜头交替，舒展运镜','fade'],
    food: ['美食',3,'突出食材和成品特写','zoom'],
    shop: ['产品',5,'聚焦产品细节和使用场景','zoom'],
    sport: ['运动',1,'高运动量优先，快速切镜','whip'],
  };
  function ordered(media, ratio, topic, limit, effect, post) {
    const [width,height] = sizes[ratio], fit = topics[topic][4] || 'cover';
    let budget = limit * 25;
    const clips = [];
    for (const item of media) {
      const frames = Math.min(budget, item.type === 'image' ? 75 : Math.floor(item.sourceDuration * 25 + 1e-5));
      if (frames < 3) continue;
      clips.push({ id:item.id, start:0, duration:frames/25, fit, effect: clips.length ? effect : 'cut',
        post, reason:'按导入顺序' });
      budget -= frames;
    }
    if (!clips.length) throw Error('素材不足 3 帧，请添加其他片段。');
    return { width,height, fps:25, clips, media:structuredClone(media), intensity:'normal',
      note:budget < 3 ? '已达到时长上限，请核对末镜和未使用的素材' : '按导入顺序排列，图片默认 3 秒' };
  }
  function split(clip, offset) {
    const left = Math.round(offset * 25), right = Math.round(clip.duration * 25) - left;
    if (!Number.isFinite(left) || Math.min(left,right) < 3) throw Error('请移动播放头，切点两侧各需至少 0.12 秒。');
    return [{...clip,duration:left/25}, {...clip,start:(Math.round(clip.start*25)+left)/25,
      effect:'cut', duration:right/25}];
  }
  function validate(p) {
    if (!p?.clips?.length || p.clips.length > 60) throw Error('工程需保留 1 至 60 个镜头。');
    if (!Object.values(sizes).some(([w,h])=>w===p.width && h===p.height)) throw Error('画布尺寸无效。');
    let frames = 0;
    for (const c of p.clips) {
      const m = p.media.find(item=>item.id===c.id);
      if (!m || !/^(?:[pr]\d{1,2}|[a-f0-9]{32})$/.test(c.id) || !Number.isFinite(c.start) ||
          !Number.isFinite(c.duration) || c.start < 0 || c.duration < .12 ||
          c.start+c.duration > m.sourceDuration+.0001) throw Error('镜头超出素材范围，请调整入点或时长。');
      frames += Math.round(c.duration*25);
    }
    const limit = p.projectLimit === 600 ? 600 : 60;
    if (frames > limit*25) throw Error('工程总时长不能超过 '+limit+' 秒。');
  }
  function variant(p, key, originalSize) {
    const copy = structuredClone(p);
    const [w,h] = key === 'base' ? originalSize : sizes[platforms[key][1]];
    copy.width = w;
    copy.height = h;
    return copy;
  }
  function autoSound(p) {
    if (!p.autoMusic || p.musicId) return;
    const spoken = p.clips.some(c => p.media.some(m=>m.id===c.id && m.hasAudio));
    p.musicEnabled = !spoken && !p.voiceId;
  }
  return { sizes, platforms, topics, ordered, split, validate, variant, autoSound };
})();
