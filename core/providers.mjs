import { system, check, parseCompletion } from './protocol.mjs';

const endpoints = {
  chat: '/chat/completions',
  responses: '/responses',
  anthropic: '/messages',
  gemini: '/models',
};
export function protocolOf(value = 'chat') {
  check(typeof value === 'string' && Object.hasOwn(endpoints, value), '不支持的模型接口协议');
  return value;
}
export function basePath(path, protocol) {
  const clean = path.replace(/\/+$/, '');
  const suffix = endpoints[protocolOf(protocol)];
  return clean.endsWith(suffix) ? clean.slice(0, -suffix.length) : clean;
}
export function modelID(name, protocol) {
  check(typeof name === 'string', '请填写服务商提供的模型 ID');
  const id = protocol === 'gemini' ? name.replace(/^models\//, '') : name;
  // Only Gemini uses the model ID as part of the URL.
  const pattern = protocol === 'gemini' ? /^[a-z0-9][\w.-]{0,179}$/i : /^[\w.:/+=@~-]{1,180}$/;
  check(pattern.test(id), '请填写服务商提供的模型 ID');
  return id;
}

export function discoverModels(result, p) {
  const gemini = p.protocol === 'gemini';
  const rows = gemini ? result?.models : result?.data;
  check(Array.isArray(rows), '接口不支持获取列表，请手动填写模型 ID');
  const names = new Set();
  for (const row of rows) {
    if (gemini && row?.supportedGenerationMethods && (!Array.isArray(row.supportedGenerationMethods) || !row.supportedGenerationMethods.includes('generateContent'))) continue;
    const name = gemini ? row?.name : row?.id;
    if (typeof name !== 'string' || name.includes(p.apiKey)) continue;
    try {
      const id = modelID(name, p.protocol);
      if (!id.includes(p.apiKey)) names.add(id);
    } catch { /* Skip invalid entries from model catalogs. */ }
    if (names.size === 2500) break;
  }
  check(names.size, '没有获取到模型，请手动填写模型 ID');
  return { models: [...names].sort() };
}

function asParts(content, protocol) {
  const parts = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
  return parts.map((part) => {
    if (part.type === 'text') {
      if (protocol === 'gemini') return { text: part.text };
      return { type: protocol === 'responses' ? 'input_text' : 'text', text: part.text };
    }
    const url = part.image_url?.url;
    check(typeof url === 'string' && url.startsWith('data:image/jpeg;base64,'), '缩略图格式无效');
    const data = url.slice(url.indexOf(',') + 1);
    if (protocol === 'responses') return { type: 'input_image', image_url: url };
    if (protocol === 'gemini') return { inlineData: { mimeType: 'image/jpeg', data } };
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } };
  });
}

// Both the Node service and the standalone browser client use these wire formats.
export function providerRequest(p, content, { browser = false, limited = false, instruction = system } = {}) {
  const protocol = protocolOf(p.protocol);
  const headers = { Accept: 'application/json' };
  if (protocol === 'anthropic') {
    headers['x-api-key'] = p.apiKey;
    headers['anthropic-version'] = '2023-06-01';
    if (browser) headers['anthropic-dangerous-direct-browser-access'] = 'true';
  } else if (protocol === 'gemini') {
    headers['x-goog-api-key'] = p.apiKey;
  } else headers.Authorization = 'Bearer ' + p.apiKey;
  if (content === null) {
    return { headers, path: protocol === 'gemini' ? '/models?pageSize=1000' : '/models', body: null };
  }
  const model = modelID(p.model, protocol);
  let path = endpoints[protocol];
  let body;
  if (protocol === 'anthropic') {
    body = { model, system: instruction, max_tokens: 4096, messages: [{ role: 'user', content: asParts(content, protocol) }] };
  } else if (protocol === 'gemini') {
    path = '/models/' + model + ':generateContent';
    body = {
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: 'user', parts: asParts(content, protocol) }],
      generationConfig: { responseMimeType: 'application/json', maxOutputTokens: limited ? 4096 : 8192 },
    };
  } else if (protocol === 'responses') {
    body = {
      model, instructions: instruction, store: false, max_output_tokens: limited ? 4096 : 8192,
      input: [{ role: 'user', content: asParts(content, protocol) }],
    };
  } else {
    body = {
      model, stream: false,
      messages: [{ role: 'system', content: instruction }, { role: 'user', content }],
    };
    if (limited) {
      if (new URL(p.baseUrl).hostname === 'api.openai.com') body.max_completion_tokens = 4096;
      else body.max_tokens = 4096;
    }
  }
  return { path, body, headers };
}

export function parseProviderReply(p, response) {
  const protocol = protocolOf(p.protocol);
  if (protocol === 'chat') return parseCompletion(response);
  let blocks;
  if (protocol === 'anthropic') blocks = response?.content?.filter((x) => x?.type === 'text');
  if (protocol === 'gemini') blocks = response?.candidates?.[0]?.content?.parts?.filter((x) => !x?.thought);
  if (protocol === 'responses') {
    blocks = response?.output?.filter((x) => x?.type === 'message')
      .flatMap((x) => x.content ?? []).filter((x) => x?.type === 'output_text');
  }
  const answer = blocks?.map((x) => x?.text).filter((s) => typeof s === 'string').join('');
  check(answer, '模型没有返回可用的文字剪辑方案');
  return parseCompletion({ choices: [{ message: { content: answer } }] });
}
