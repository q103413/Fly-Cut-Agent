import { addFile, clearMedia, getMedia, relink, plan, poster, sampleURL, referenceURL, preview } from './media.mjs';
import { render, reel } from './export.mjs';
import { profiles, assist } from './profiles.mjs';

const jobs = new Map(),
  history = new Map(),
  references = new Map();
let active;
const uuid = () => crypto.randomUUID().replaceAll('-', '');
function start(action, draft) {
  if (active) throw Error('已有任务进行中');
  const id = uuid(),
    controller = new AbortController(),
    { signal } = controller;
  const state = { value: 0, label: '准备本地素材' };
  const progress = (value, label, focus, index) => Object.assign(state, { value, label, focus, index });
  jobs.clear();
  jobs.set(id, { state, controller });
  active = id;
  setTimeout(async () => {
    try {
      let result;
      if (action === 'plan') {
        result = await plan(draft, getMedia, null, progress, signal, { assist });
        if (draft.mode === 2 && !draft.template && !draft.analyzeOnly) {
          const ref = await getMedia(draft.ref);
          const previous = references.get(ref.id);
          references.set(ref.id, { ...ref, uses: (previous?.uses || 0) + 1 });
        }
      } else {
        const { video, project, ext } = await render(draft, progress, signal);
        result = {
          ...structuredClone(draft),
          key: id,
          ext,
          date: Date.now(),
          videoURL: URL.createObjectURL(video),
          projectURL: URL.createObjectURL(project),
        };
        history.set(id, result);
      }
      Object.assign(state, { done: true, result, value: 1 });
    } catch (e) {
      state.error = signal.aborted
        ? '任务已停止'
        : /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : '处理失败，请检查浏览器视频编码能力及素材格式。' + String(e.message).slice(0, 120);
    } finally {
      active = null;
    }
  }, 20);
  return { id };
}

function remove(key) {
  const item = history.get(key);
  if (!item) return;
  URL.revokeObjectURL(item.videoURL);
  URL.revokeObjectURL(item.projectURL);
  history.delete(key);
}

async function run(route, body) {
  const [action, sub] = route.split('?')[0].split('/');
  switch (action) {
    case 'models':
      return profiles(sub, body);
    case 'upload':
      return addFile(body);
    case 'refs':
      return [...references.values()].sort((a, b) => b.uses - a.uses);
    case 'plan':
    case 'render':
      return start(action, body);
    case 'reel':
      return reel(body);
    case 'cancel':
      jobs.get(body.id)?.controller.abort();
      return {};
    case 'job': {
      const job = jobs.get(new URLSearchParams(route.split('?')[1]).get('id'));
      if (!job) throw Error('当前任务已过期');
      return job.state;
    }
    case 'works':
      return [...history.values()].reverse().map((x) => structuredClone(x));
    case 'remove':
      remove(body.key);
      return {};
    case 'clear':
      if (active) throw Error('请先结束当前任务');
      references.clear();
      clearMedia();
      jobs.clear();
      return {};
    default:
      throw Error('未知的浏览器操作');
  }
}
window.FlyCutBrowser = { run, poster, sampleURL, referenceURL, preview, getMedia, relink };
