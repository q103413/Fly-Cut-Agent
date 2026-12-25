import { effects } from '../core/motion.mjs';
import { basePath, discoverModels, modelID, parseProviderReply, protocolOf, providerRequest } from '../core/providers.mjs';
import { parseCompletion, validateEdit, material, ModelError, check } from '../core/protocol.mjs';
const local = new Map();
let shared = [];
const hasGateway = document.body.dataset.gateway === 'true';
const uuid = () => crypto.randomUUID();
const publicInfo = ({ id, model, label, baseUrl, revision, protocol }) => ({ id, model, label, baseUrl, revision, protocol });
async function readJSON(response) {
  check(
    response.ok,
    response.status === 401 || response.status === 403
      ? '鉴权失败，请检查权限和密钥'
      : response.status === 429
        ? '额度不足或请求过频'
        : '服务请求失败，HTTP ' + response.status,
  );
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let content = '',
    size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      check(size < 4000000, '模型响应过大');
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}
function fields(data, previous, listing) {
  let url;
  try {
    url = new URL(data.baseUrl);
  } catch {
    throw new ModelError('请检查接口地址');
  }
  check(
    url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash,
    '请使用不含密钥和查询参数的 HTTPS 地址',
  );
  const protocol = protocolOf(data.protocol ?? previous?.protocol);
  const baseUrl = url.origin + basePath(url.pathname, protocol);
  const apiKey = data.apiKey || (previous?.baseUrl === baseUrl && previous.protocol === protocol ? previous.apiKey : '');
  check(/^[!-~]{1,4096}$/.test(apiKey), '更换地址时请重新填写对应密钥');
  const model = listing ? '' : modelID(data.model || '', protocol);
  check(![data.label || '', baseUrl, model].some((x) => apiKey.length >= 8 && x.includes(apiKey)),
    '请只在 API Key 一栏填写密钥');
  return { baseUrl, apiKey, model, label: data.label, protocol };
}
async function call(p, content, signal, timeout = 60000) {
  const deadline = AbortSignal.timeout(timeout);
  const options = {
    signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  };
  try {
    if (p.managed) {
      return await readJSON(
        await fetch('./api/plan', {
          ...options,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-FlyCut': '1' },
          body: JSON.stringify({ id: p.id, revision: p.revision, content }),
        }),
      );
    }
    const listing = content === null;
    const { headers, path, body } = providerRequest(p, content, { browser: true });
    if (!listing) headers['Content-Type'] = 'application/json';
    return await readJSON(
      await fetch(p.baseUrl + path, {
        ...options,
        headers,
        method: listing ? 'GET' : 'POST',
        credentials: 'omit',
        body: listing ? undefined : JSON.stringify(body),
      }),
    );
  } catch (e) {
    signal?.throwIfAborted();
    if (e instanceof ModelError) throw e;
    if (deadline.aborted) throw new ModelError('请求超时');
    throw new ModelError(
      p.managed ? '连接模型网关失败' : '无法直连服务商，请检查网络及跨域权限，或改用 Go 网关',
    );
  }
}
export async function profiles(action = '', data = {}) {
  if (!action) {
    if (hasGateway) {
      const result = await readJSON(
        await fetch('./api/models', {
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(6000),
        }),
      );
      shared = result.map((item) => ({ ...item, managed: true }));
    }
    return [...shared, ...Array.from(local.values(), publicInfo)];
  }
  const previous = local.get(data.id);
  if (data.id) check(previous && previous.revision === data.revision, '仅可修改当前页面新增的模型');
  if (action === 'delete') {
    local.delete(data.id);
    return { ok: true };
  }
  const p = fields(data, previous, action === 'list');
  if (action === 'list') {
    const result = await call(p, null, null, 15000);
    return discoverModels(result, p);
  }
  if (action === 'test') {
    const data = await call(p, '测试连接。只使用候选 1，时长为 1 秒，转场为 cut。', null, 30000);
    validateEdit(parseProviderReply(p, data), [{ clip: { id: 'demo', start: 0, duration: 1, effect: 'cut' } }], 1, effects);
    return { ok: true };
  }
  if (action === 'save') {
    const item = { ...p, id: (!data.copy && previous?.id) || uuid(), revision: uuid() };
    local.set(item.id, item);
    return publicInfo(item);
  }
  throw Error('未知的模型设置操作');
}
export async function assist(options, context, progress, signal) {
  try {
    const p = local.get(options.id) || shared.find((x) => x.id === options.id);
    check(p && p.revision === options.revision, '模型配置已更新，请刷新后重选');
    progress(0.91, options.frames ? '提取已授权的画面' : '整理匿名镜头参数');
    const content = await material(context, options, signal);
    signal.throwIfAborted();
    progress(0.95, '等待所选模型编排镜头');
    const response = await call(p, content, signal);
    const answer = p.managed ? parseCompletion(response) : parseProviderReply(p, response);
    return {
      clips: validateEdit(answer, context.candidates, context.limit, context.effects),
      score: answer.score,
      planning: { mode: 'model', label: p.label || p.model, frames: options.frames === true },
    };
  } catch (e) {
    signal.throwIfAborted();
    return {
      planning: { mode: 'fallback', message: e instanceof ModelError ? e.message : '无法完成模型编排' },
    };
  }
}
