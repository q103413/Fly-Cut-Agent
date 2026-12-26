'use strict';

const modelProviders = [
  ['自定义接口', '', 'chat', '填写服务商提供的 Base URL，选择对应的接口协议。'],
  ['DeepSeek', 'https://api.deepseek.com', 'chat'],
  ['通义千问 · 百炼', 'https://dashscope.aliyuncs.com/compatible-mode/v1', 'chat',
    '请核对地域与工作空间。新工作空间请粘贴控制台提供的专属兼容地址。'],
  ['豆包 · 火山方舟', 'https://ark.cn-beijing.volces.com/api/v3', 'chat',
    '请按方舟控制台填写可用的模型 ID 或推理接入点 ID。'],
  ['Kimi · 月之暗面', 'https://api.moonshot.cn/v1', 'chat'],
  ['智谱 GLM', 'https://open.bigmodel.cn/api/paas/v4', 'chat'],
  ['硅基流动', 'https://api.siliconflow.cn/v1', 'chat'],
  ['OpenAI', 'https://api.openai.com/v1', 'chat'],
  ['OpenAI · Responses', 'https://api.openai.com/v1', 'responses'],
  ['Claude · Anthropic', 'https://api.anthropic.com/v1', 'anthropic'],
  ['Gemini · Google', 'https://generativelanguage.googleapis.com/v1beta', 'gemini'],
  ['VV · Gemini 3.8 Flash', 'https://api.vv666.ai/v1beta', 'gemini', '主地址。与 Sonnet、GPT 及图片和视频生成共用本机密钥。'],
  ['LK · Gemini 3.8 Flash', 'https://api.lk666.ai/v1beta', 'gemini', '备用地址。与 Sonnet、GPT 及图片和视频生成共用本机密钥。'],
  ['OpenRouter', 'https://openrouter.ai/api/v1', 'chat'],
];
const providerIndex = (base, protocol) =>
  Math.max(0, modelProviders.findIndex(([, url, kind]) => url === base && kind === protocol));
const protocolNames = {
  chat: 'OpenAI Chat Completions',
  responses: 'OpenAI Responses',
  anthropic: 'Claude Messages',
  gemini: 'Gemini generateContent',
};
let modelProfiles = [];
let localUsage, usageVersion = 0;
function usageSummary() {
  const summary = $('usageSummary');
  const selected = Desk.manual() ? null : currentProfile();
  $('estimate').textContent = !selected ? '内置剪辑 · 0 点' : localUsage ?
    '预计 ' + ($('sendFrames').checked ? localUsage.weights.frames : localUsage.weights.text) + ' 本机测试点' :
    '外部模型 · 按服务商计费';
  $('promptHelp').textContent = selected ? '剪辑要求和镜头参数将发送给 ' + profileName(selected) +
    ($('sendFrames').checked ? '，含缩略图' : '，不含画面') : '内置剪辑支持镜头、转场和声音短指令';
  if (!localUsage) return;
  const { today, daily, total, monthly, weights } = localUsage;
  const chat = currentProfile() ? ' · 本次编排 ' + ($('sendFrames').checked ? weights.frames : weights.text) + ' 点' : '';
  summary.textContent = '本机测试点  ·  今日 ' + today + ' / ' + daily + '  ·  本月 ' + total + ' / ' + monthly + chat +
    '  ·  按北京时间重置，实际费用以平台为准';
  summary.classList.toggle('warning', today >= daily * .8 || total >= monthly * .8);
  summary.hidden = false;
}
async function refreshUsage() {
  if (pageEngine || hosted || publicDemo) return;
  const version = ++usageVersion;
  try {
    const data = await api('usage');
    if (version !== usageVersion) return;
    localUsage = data;
    usageSummary();
  } catch {
    if (version !== usageVersion) return;
    localUsage = null;
    const summary = $('usageSummary');
    summary.hidden = false;
    summary.textContent = '无法核对本机测试点，请检查本机服务。';
  }
}
window.addEventListener('focus', refreshUsage);
$('sendFrames').addEventListener('change', usageSummary);
const modelSelect = $('modelSelect');
const profileName = (p) => {
  if (!p.model || p.linked) return p.label;
  const provider = providerIndex(p.baseUrl, p.protocol || 'chat');
  const label = p.label || (provider ? modelProviders[provider][0] : '');
  return label && label !== p.model ? label + ' · ' + p.model : p.model;
};
const currentProfile = () => modelProfiles.find((p) => p.id === modelSelect.value);
usageSummary();
refreshUsage();
function displaySelection() {
  const p = currentProfile();
  $('modelOptions').hidden = !p;
  $('sendFrames').checked = false;
  $('sendFrames').disabled = !!p?.linked && p.model === 'gpt-6.2-sol';
  $('modelInfo').textContent = p
    ? $('sendFrames').disabled ? '此接口内联图片计费较高，仅发送文字与镜头参数' : publicDemo ? '将使用站点共享额度，剪辑要求会发送给所选模型' : '请求将发往 ' + new URL(p.baseUrl).host + '，可能产生费用'
    : '不调用第三方模型';
  usageSummary();
}
async function refreshProfiles(selected = '') {
  modelProfiles = await api('models');
  if (publicDemo) document.querySelector('.model-box').hidden = !modelProfiles.length;
  modelSelect.replaceChildren(new Option('内置剪辑', ''));
  for (const p of modelProfiles) {
    const item = new Option((p.managed && !publicDemo ? '网关 · ' : '') + profileName(p), p.id);
    item.title = p.baseUrl ? p.model + ' · ' + new URL(p.baseUrl).host : p.label;
    modelSelect.add(item);
  }
  modelSelect.value = modelProfiles.some((p) => p.id === selected) ? selected : '';
  displaySelection();
}
function selectedAssistant() {
  const p = currentProfile();
  if (!p) return;
  const assist = {
    id: p.id,
    revision: p.revision,
    prompt: $('modelPrompt').value.trim(),
    frames: $('sendFrames').checked,
  };
  $('sendFrames').checked = false;
  usageSummary();
  return assist;
}
function planningNotice(planning) {
  if (planning?.mode === 'fallback')
    return '<p class="model-warning">' + esc(planning.message) + '。本次使用内置剪辑方案。</p>';
  if (planning?.mode === 'model')
    return (
      '<p class="model-success">已由 ' +
      esc(planning.label) +
      ' 编排镜头 · ' +
      (planning.frames ? '已附带缩略图' : '仅发送文字和参数') +
      '</p>'
    );
  return '';
}
modelSelect.onchange = () => { displaySelection();sameCut.summary(); };
$('modelSettings').hidden = publicDemo;
if (!publicDemo) $('modelSettings').onclick = () => modelDialog(currentProfile()?.linked || modelSelect.value);
dlg.addEventListener('close', () => {
  if ($('keyInput')) $('keyInput').value = '';
});
function modelDialog(id = '') {
  if (publicDemo) return;
  const p = modelProfiles.find((x) => x.id === id && !x.managed);
  show(
    heading(pageEngine ? '模型设置 · 仅本次使用' : '模型设置') +
      (hosted && location.protocol === 'http:' ? '<p class="model-warning">当前为 HTTP 明文连接，请勿在此页面输入 API 密钥。</p>' : '') +
      '<div class="profile-settings">' +
      '<div class="model-fields"><label>管理模型<select id="profilePicker"><option value="">＋ 新增模型</option></select></label>' +
      '<label>显示名称（选填）<input id="profileLabel" maxlength="60" placeholder="例如，旅行选镜"></label></div>' +
      '<div class="provider-panel"><div class="model-fields">' +
      '<label>服务商<select id="providerPicker"></select></label>' +
      '<label>接口协议<select id="protocolPicker"></select></label></div>' +
      '<label>接口地址 · Base URL<input id="baseInput" type="url" spellcheck="false" maxlength="400" placeholder="https://…"></label>' +
      '<small id="providerHint"></small></div>' +
      '<label>接口密钥 · API Key<input type="password" id="keyInput" autocomplete="new-password" spellcheck="false" maxlength="4096"></label>' +
      '<div class="model-id"><label>模型 ID<input id="modelInput" spellcheck="false" maxlength="180" placeholder="按服务商的模型 ID 填写"></label><button id="fetchModels">获取模型列表</button></div>' +
      '<select id="discovered" aria-label="选择服务商模型" hidden></select>' +
      '<p id="modelFeedback" role="status"></p>' +
      '<small>请核对接口地址。测试使用固定文字，可能计费。' +
      (localUsage ? '每次测试使用 ' + localUsage.weights.text + ' 个本机测试点。' : '') + '保存不会触发调用。</small>' +
      (pageEngine
        ? '<small>本页新增的密钥在刷新后清除。直连需服务商允许跨域请求，网关模型由管理员维护。</small>'
        : hosted
          ? '<small>密钥保存在服务器。能进入工作台的人都可以使用和编辑这些配置。</small>'
          : '<small>配置仅保存在本机，不会自动发布。留空可沿用同一配置的密钥。</small>') +
      '<div class="buttons"><button id="removeProfile">删除</button><button id="checkProfile">测试连接</button><button id="cloneProfile">另存为新模型</button><button id="saveProfile" class="primary">保存并选用</button></div></div>',
    'model-dialog',
  );
  for (const item of modelProfiles.filter((x) => !x.managed && !x.linked))
    $('profilePicker').add(new Option(profileName(item), item.id));
  $('profilePicker').value = p?.id || '';
  $('profilePicker').onchange = (e) => modelDialog(e.target.value);
  $('profileLabel').value = p?.label || '';
  $('baseInput').value = p?.baseUrl || '';
  $('modelInput').value = p?.model || '';
  $('keyInput').placeholder = p ? '已保存，保持空白沿用原密钥' : '请填写对应服务商的密钥';
  $('cloneProfile').hidden = $('removeProfile').hidden = !p;
  const feedback = $('modelFeedback');
  const list = $('discovered');
  const form = dlg.querySelector('.profile-settings');
  const base = $('baseInput'),
    key = $('keyInput'),
    model = $('modelInput');
  function inform(message, problem = false) {
    feedback.textContent = message;
    feedback.classList.toggle('problem', problem);
  }
  const provider = $('providerPicker'), protocol = $('protocolPicker');
  modelProviders.forEach(([name], index) => provider.add(new Option(name, String(index))));
  for (const [value, name] of Object.entries(protocolNames)) protocol.add(new Option(name, value));
  protocol.value = p?.protocol || 'chat';
  function sameEndpoint() {
    return p && base.value.trim() === p.baseUrl && (p.protocol || 'chat') === protocol.value;
  }
  function syncProvider() {
    provider.selectedIndex = providerIndex(base.value.trim(), protocol.value);
    $('providerHint').textContent = modelProviders[provider.selectedIndex][3] ||
      '按账户权限获取可用模型，列表不可用时可直接填写模型 ID。';
    key.placeholder = sameEndpoint() ? '已保存，留空沿用原密钥' : '请填写对应服务商的密钥';
  }
  function resetCatalog() {
    list.hidden = true;
    list.replaceChildren();
    inform('');
  }
  function endpointChanged() {
    const hadKey = !!key.value;
    key.value = '';
    resetCatalog();
    syncProvider();
    if (hadKey || (p && !sameEndpoint())) inform('已更换地址或协议，请重新填写对应密钥。');
  }
  syncProvider();
  provider.onchange = () => {
    const [, url, kind] = modelProviders[provider.selectedIndex];
    base.value = url;
    protocol.value = kind;
    model.value = /^https:\/\/api\.(?:vv|lk)666\.ai\/v1beta$/.test(url) ? 'gemini-3.8-flash' : '';
    endpointChanged();
  };
  base.oninput = protocol.onchange = endpointChanged;
  key.oninput = resetCatalog;
  model.oninput = () => {
    list.value = '';
    inform('');
  };
  list.onchange = () => {
    if (list.value) model.value = list.value;
    inform('请确认所选模型支持对话，然后测试连接。');
  };
  async function submit(action, copy = false) {
    const data = {
      id: p?.id,
      revision: p?.revision,
      baseUrl: base.value.trim(),
      protocol: protocol.value,
      model: model.value.trim(),
      label: $('profileLabel').value.trim(),
      apiKey: key.value.trim(),
      copy,
    };
    if (action === 'delete') {
      const linked = modelProfiles.some((item) => item.linked === p?.id);
      if (!confirm(linked ? '删除这份共享密钥？关联剪辑模型和 AI 生成将停用，未完成任务将无法继续查询。' :
        '删除该模型的配置和密钥？已有作品会保留。')) return;
    } else {
      if (!data.baseUrl || (!data.apiKey && !sameEndpoint()))
        return inform('请填写接口地址和对应的 API Key。', true);
      if (action !== 'list' && !data.model) return inform('请先填写或选择模型 ID。', true);
    }
    const lock = (enabled) =>
      form.querySelectorAll('button,input,select').forEach((el) => (el.disabled = enabled));
    lock(true);
    inform(
      action === 'test' ? '正在请求一个测试方案…' : action === 'list' ? '正在获取可用模型…' : '正在更新配置…',
    );
    try {
      const result = await api(
        'models/' + action,
        action === 'delete' ? { id: p.id, revision: p.revision } : data,
      );
      if (action === 'list') {
        list.replaceChildren(new Option('选择模型并填入 ID', ''));
        for (const name of result.models) list.add(new Option(name, name));
        list.hidden = false;
        inform('已获取 ' + result.models.length + ' 个模型，请选择支持对话的模型。');
      } else if (action === 'test') {
        inform('连接成功，模型已返回有效的文字剪辑方案。图片能力需单独试剪。');
      } else {
        key.value = '';
        const selected = action === 'save' ? result.id : modelSelect.value;
        await refreshProfiles(selected);
        if (form.isConnected) closeBox();
        msg(action === 'save' ? '已保存。可在「剪辑模型」中随时切换。' : '已删除模型配置。');
      }
    } catch (e) {
      inform(e.message + (action === 'list' ? '。可直接手动填写模型 ID。' : ''), true);
    } finally {
      lock(false);
    }
  }
  $('checkProfile').onclick = () => submit('test');
  $('fetchModels').onclick = () => submit('list');
  $('saveProfile').onclick = () => submit('save');
  $('cloneProfile').onclick = () => submit('save', true);
  $('removeProfile').onclick = () => submit('delete');
}
refreshProfiles().catch((e) => {
  $('modelInfo').textContent = '已使用内置剪辑。' + e.message;
});
