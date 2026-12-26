/**
 * FlyCut -> OpenReel's portable edit format. Times are in seconds.
 * The bundled upstream serializer makes the final schema and integrity checks.
 */
import { effects, motion } from '../core/motion.mjs';
import { createPortableEdit, parsePortableEdit } from './openreel-core.mjs';

const MAIN = 'flycut-v1';
const MATTE = 'flycut-background';
const round = (value) => Math.round(value * 1e9) / 1e9;

function track(id, name, muted = false) {
  return {
    id,
    name,
    type: 'video',
    locked: false,
    hidden: false,
    muted,
    solo: false,
    transitions: [],
    clips: [],
  };
}

function makeMedia(source, id, { width, height, fps }) {
  const image = source.type === 'image';
  const fileSize = source.size ?? 0;
  const name = source.name.split(/[\\/]/).at(-1);
  const w = source.sourceWidth || width;
  const h = source.sourceHeight || height;
  // OpenReel portable v3 caps placeholder dimensions at 8192. Relinking
  // always restores the original media metadata from the user's file.
  const ratio = Math.min(1, 8192 / Math.max(w, h));
  const hasAudio = !image && source.hasAudio !== false;
  return {
    id,
    type: source.type,
    name,
    sourceFile: { name, size: fileSize, lastModified: source.lastModified ?? 0 },
    metadata: {
      duration: image ? 0 : source.sourceDuration,
      width: Math.round(w * ratio),
      height: Math.round(h * ratio),
      codec: source.codec || 'unknown',
      frameRate: image ? 0 : source.sourceFps || fps,
      fileSize,
      hasAudio,
      hasVideo: !image,
      channels: hasAudio ? source.channels || 2 : 0,
      sampleRate: hasAudio ? source.sampleRate || 48000 : 0,
    },
  };
}

function clip(id, mediaId, trackId, startTime, duration, inPoint, speed, volume) {
  return {
    id,
    mediaId,
    trackId,
    startTime,
    duration,
    inPoint,
    outPoint: round(inPoint + duration * speed),
    speed,
    effects: [],
    audioEffects: [],
    keyframes: [],
    volume,
    transform: {
      fitMode: 'cover',
      position: { x: 0, y: 0 },
      scale: { x: 1, y: 1 },
      anchor: { x: 0.5, y: 0.5 },
      opacity: 1,
      rotation: 0,
    },
  };
}

// FlyCut's FFmpeg renderer freezes the previous frame. The portable format
// has no video freeze primitive. Approximate it with a silent sub-track that
// plays the last few hundredths of a second at the slowest portable rate.
function underlay(background, source, intro, offset, index) {
  const image = source.image;
  const speed = image ? 1 : 0.1;
  const span = Math.min(intro, image ? intro : source.clip.duration / speed);
  const from = image
    ? 0
    : index === 0
      ? source.clip.inPoint
      : Math.max(0, round(source.clip.outPoint - span * speed));
  const item = clip('bg-' + index, source.clip.mediaId, MATTE, offset, span, from, speed, 0);
  if (index === 0)
    item.effects.push({
      id: 'blur-' + index,
      type: 'blur',
      enabled: true,
      params: { radius: 16, type: 'gaussian' },
    });
  background.clips.push(item);
}

function animate(shot, effect, index, { frames, zoom, degrees, arc }, { width, height, fps }) {
  const sign = index % 2 ? 1 : -1;
  const add = (property, frame, value, easing = 'linear') =>
    shot.keyframes.push({
      id: 'k-' + index + '-' + shot.keyframes.length,
      property,
      time: round(frame / fps),
      value: round(value),
      easing,
    });
  if (effect === 'fade' || effect === 'magnet') {
    add('opacity', 0, 0);
    add('opacity', frames, 1);
  } else if (effect === 'zoom') {
    for (const axis of ['scale.x', 'scale.y']) {
      add(axis, 0, 1 + zoom, 'easeOutQuad');
      add(axis, frames, 1);
    }
  } else if (effect === 'whip') {
    add('position.x', 0, sign * width, 'easeOutQuad');
    add('position.x', frames, 0);
  } else {
    add('rotation', 0, sign * degrees, 'easeOutQuad');
    add('rotation', frames, 0);
    if (effect === 'vortex') {
      for (let i = 0; i <= frames; i++) {
        const t = i/frames, r = (1-t)**2;
        add('position.x',i,sign*width*.92*r*Math.cos(Math.PI*t));
        add('position.y',i,-height*.74*r*Math.sin(Math.PI*t));
      }
    } else if (effect === 'fly') {
      add('position.x', 0, sign * 1.04 * width, 'easeOutQuad');
      add('position.x', frames, 0);
      // Store the vertical arc on the same frame clock as the output video.
      for (let n = 0; n <= frames; n++) {
        add('position.y', n, arc * height * Math.sin((n * Math.PI) / frames));
      }
    }
  }
  shot.keyframes.sort((a, b) => a.time - b.time);
}

/** Return a portable openreel-edit object. No media bytes or file paths are included. */
export function toOpenReel(plan) {
  const { width, height, fps, clips } = plan;
  if (!(Number.isFinite(fps) && fps >= 1 && fps <= 120)) throw new Error('无效的工程帧率');
  if (!Array.isArray(clips) || !clips.length) throw new Error('剪辑方案没有镜头');
  const main = track(MAIN, 'FlyCut 主时间线');
  const background = track(MATTE, '转场背景', true);
  const library = new Map((plan.media ?? []).map((m) => [m.id, m]));
  const assets = new Map();
  let cursor = 0;
  let previous;
  let outputFrames = 0;
  for (const [index, ref] of clips.entries()) {
    const source = { ...library.get(ref.id), ...ref };
    const { id, type, start = 0, duration, effect = 'cut' } = source;
    if (!id || !source.name || !['video', 'image'].includes(type)) throw new Error('无效的素材引用');
    if (!effects.includes(effect)) throw new Error('暂不支持这种转场');
    if (![start, duration].every(Number.isFinite) || start < 0 || duration <= 0)
      throw new Error('无效的镜头时间');
    let asset = assets.get(id);
    if (!asset) {
      // OpenReel matches IDs before filenames. Keep source IDs stable when
      // a plan is reordered, and namespace them to avoid existing UI IDs.
      const mediaId = /^[a-zA-Z0-9_.:-]{1,180}$/.test(id)
        ? 'flycut-source-' + id
        : 'flycut-local-' + assets.size;
      asset = makeMedia(source, mediaId, plan);
      assets.set(id, asset);
    } else if (
      asset.name !== source.name.split(/[\\/]/).at(-1) ||
      asset.type !== type ||
      asset.sourceFile.size !== (source.size ?? 0)
    ) {
      throw new Error('同一个素材编号关联了不同的文件');
    }
    const image = type === 'image';
    const shot = clip(
      'shot-' + index,
      asset.id,
      MAIN,
      cursor,
      duration,
      image ? 0 : start,
      1,
      image || source.hasAudio === false || plan.muted ? 0 : (source.volume ?? 1),
    );
    const nextFrame = Math.max(outputFrames + 1, Math.round((cursor + duration) * fps));
    const frameCount = nextFrame - outputFrames;
    outputFrames = nextFrame;
    if (effect !== 'cut' && frameCount > 2) {
      const intro = motion(effect, frameCount, fps, plan.intensity);
      animate(shot, effect, index, intro, plan);
      if (effect !== 'zoom')
        underlay(background, previous ?? { clip: shot, image }, intro.frames / fps, cursor, index);
    }
    main.clips.push(shot);
    previous = { clip: shot, image };
    cursor = round(cursor + duration);
  }
  const project = {
    id: 'flycut-project',
    name: plan.name || plan.title || 'FlyCut 剪辑',
    settings: { width, height, frameRate: fps, sampleRate: 48000, channels: 2 },
    mediaLibrary: { items: [...assets.values()] },
    timeline: {
      tracks: background.clips.length ? [main, background] : [main],
      duration: cursor,
      subtitles: [],
      markers: [],
    },
  };
  return parsePortableEdit(JSON.stringify(createPortableEdit(project)));
}
