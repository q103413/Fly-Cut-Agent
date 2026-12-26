import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { check, ModelError } from './protocol.mjs';

import { suno, hailuo, doubao } from './audio.mjs';

// Local workload weights, not a quote or a settlement from a provider.
// Derive all billable dimensions from validated requests, never from a client quote.
const weights = {
  text: 40, frames: 80,
  audio: { [suno]: 120, [hailuo]: 100, [doubao]: 20 },
  images: { 'gpt-image-2.5': 50, 'gpt-image-2.6': 65, mj_imagine: 65 },
  video: {
    'muse-video': { '720p': 21 },
    'grok-imagine-video-1.5-preview': { '480p': 15, '720p': 21 },
    'minimax-h3': { '768P': 70, '1080P': 25, '2K': 112, '4K': 47 },
    'kling-v4.5-preview': { '480p': 62, '1080p': 231 },
  },
  extraImage: 28,
};

export function mediaPoints({ model, params, prompt }, referencePoints = 0) {
  if (Object.hasOwn(weights.audio, model)) {
    if (model !== doubao) return weights.audio[model];
    check(typeof prompt === 'string' && prompt.trim() && prompt.length <= 1000, '无法计算语音额度');
    return weights.audio[model] * Math.ceil(prompt.length / 100);
  }
  const { duration, resolution, video_url, image_url } = params;
  const videos = video_url?.length || 0;
  check(!videos || referencePoints > 0, '无法核实参考视频的额外计费时长，本地限额模式请改用图片或音频参考');
  if (Object.hasOwn(weights.images, model)) return weights.images[model];
  const rate = weights.video[model]?.[resolution];
  const seconds = Number(duration);
  check(Number.isInteger(rate) && Number.isSafeInteger(seconds) && seconds > 0, '无法计算生成额度');
  return rate * seconds + videos * referencePoints + Math.max(0, (image_url?.length || 0) - 5) * weights.extraImage;
}

function limit(value, fallback) {
  if (value === undefined) return fallback;
  const n = Number(value);
  check(/^\d+$/.test(value) && Number.isSafeInteger(n) && n <= 1000000, '请检查本机测试点上限配置');
  return n;
}

export function createUsage(folder, { env = process.env, now = Date.now } = {}) {
  // Lazy load so a missing SQLite runtime can never disable built-in editing.
  const file = join(folder, 'usage.sqlite');
  const referencePoints = () => limit(env.FLYCUT_H3_REFERENCE_POINTS, 0);
  async function account(points, isAudio = false) {
    let db;
    try {
      const daily = limit(env.FLYCUT_DAILY_POINTS, 500);
      const monthly = limit(env.FLYCUT_MONTHLY_POINTS, 3000);
      const audioDaily = limit(env.FLYCUT_AUDIO_DAILY_POINTS, 240);
      const audioMonthly = limit(env.FLYCUT_AUDIO_MONTHLY_POINTS, 1200);
      const ref = referencePoints();
      const { DatabaseSync } = await import('node:sqlite');
      await mkdir(folder, { recursive: true, mode: 0o700 });
      db = new DatabaseSync(file);
      db.exec('PRAGMA busy_timeout=1000; BEGIN IMMEDIATE');
      db.exec('CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY, points INTEGER NOT NULL CHECK(points >= 0)) STRICT');
      db.exec('CREATE TABLE IF NOT EXISTS audio_usage(day TEXT PRIMARY KEY, points INTEGER NOT NULL CHECK(points >= 0)) STRICT');
      const day = new Date(now() + 8 * 3600000).toISOString().slice(0, 10);
      const month = day.slice(0, 7);
      const last = db.prepare('SELECT MAX(day) AS day FROM usage').get();
      check(!last.day || last.day <= day, '本机时间早于上次模型调用，请检查系统时间');
      const { today, total } = db.prepare(
        'SELECT coalesce(sum(points) FILTER (WHERE day = ?),0) today, coalesce(sum(points),0) total FROM usage WHERE day >= ?'
      ).get(day, month);
      const spent = db.prepare(
        'SELECT coalesce(sum(points) FILTER (WHERE day = ?),0) today, coalesce(sum(points),0) total FROM audio_usage WHERE day >= ?'
      ).get(day, month);
      const audio = { ...spent, daily: audioDaily, monthly: audioMonthly };
      if (points) {
        check(today + points <= daily, '本次需要 ' + points + ' 点，今日剩余 ' + Math.max(0, daily - today) + ' 点');
        check(total + points <= monthly, '本次需要 ' + points + ' 点，本月剩余 ' + Math.max(0, monthly - total) + ' 点');
        if (isAudio) {
          check(audio.today + points <= audioDaily, '今日音频额度不足，剩余 ' + Math.max(0, audioDaily - audio.today) + ' 点');
          check(audio.total + points <= audioMonthly, '本月音频额度不足，剩余 ' + Math.max(0, audioMonthly - audio.total) + ' 点');
          db.prepare('INSERT INTO audio_usage VALUES (?,?) ON CONFLICT(day) DO UPDATE SET points = points + excluded.points')
            .run(day, points);
          audio.today += points;
          audio.total += points;
        }
        db.prepare('INSERT INTO usage VALUES (?,?) ON CONFLICT(day) DO UPDATE SET points = points + excluded.points')
          .run(day, points);
      }
      db.exec('COMMIT');
      return { day, daily, monthly, audio, today: today + points, total: total + points, weights: { ...weights, referencePoints: ref } };
    } catch (e) {
      if (e instanceof ModelError) throw e;
      throw new ModelError('无法核对本机额度，已阻止付费请求。请检查存储和 Node.js 版本（建议 22.13+）');
    } finally {
      db?.close();
    }
  }
  return {
    status: () => account(0),
    chat: (frames = false) => account(frames ? weights.frames : weights.text),
    media: (payload) => account(mediaPoints(payload, referencePoints()), Object.hasOwn(weights.audio, payload.model)),
  };
}
