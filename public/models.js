'use strict';

let modelProfiles = [];
const modelSelect = $('modelSelect');
const profileName = (p) => (p.label && p.label !== p.model ? p.label + ' · ' + p.model : p.model);
const currentProfile = () => modelProfiles.find((p) => p.id === modelSelect.value);
function displaySelection() {
  const p = currentProfile();
  $('modelOptions').hidden = !p;
  $('sendFrames').checked = false;
  $('modelInfo').textContent = p
    ? '请求将发往 ' + new URL(p.baseUrl).host + '，可能产生费用'
    : '不调用第三方模型';
}
async function refreshProfiles(selected = '') {
  modelProfiles = await api('models');
  modelSelect.replaceChildren(new Option('内置剪辑', ''));
  for (const p of modelProfiles) {
    const item = new Option((p.managed ? '网关 · ' : '') + profileName(p), p.id);
    item.title = p.model + ' · ' + new URL(p.baseUrl).host;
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
modelSelect.onchange = displaySelection;
$('modelSettings').onclick = () => modelDialog(modelSelect.value);
dlg.addEventListener('close', () => {
  if ($('keyInput')) $('keyInput').value = '';
});
function modelDialog(id = '') {
  const p = modelProfiles.find((x) => x.id === id && !x.managed);
  show(
    heading(pageEngine ? '模型设置 · 仅本次使用' : '模型设置') +
      (hosted && location.protocol === 'http:' ? '<p class="model-warning">当前为 HTTP 明文连接，请勿在此页面输入 API 密钥。</p>' : '') +
      '<div class="profile-settings">' +
      '<label>管理模型<select id="profilePicker"><option value="">＋ 新增模型</option></select></label>' +
      '<label>显示名称（选填）<input id="profileLabel" maxlength="60" placeholder="例如，电商短片"></label>' +
      '<label>接口地址 · Base URL<input id="baseInput" type="url" spellcheck="false" maxlength="400" list="providers" placeholder="选择或粘贴兼容接口的 HTTPS 地址"></label>' +
      '<datalist id="providers"><option value="https://api.siliconflow.cn/v1">硅基流动</option><option value="https://api.openai.com/v1">OpenAI</option><option value="https://api.deepseek.com">DeepSeek</option><option value="https://generativelanguage.googleapis.com/v1beta/openai">Gemini</option><option value="https://openrouter.ai/api/v1">OpenRouter</option></datalist>' +
      '<label>接口密钥 · API Key<input type="password" id="keyInput" autocomplete="new-password" spellcheck="false" maxlength="4096"></label>' +
      '<div class="model-id"><label>模型 ID<input id="modelInput" spellcheck="false" maxlength="180" placeholder="按服务商的模型 ID 填写"></label><button id="fetchModels">获取模型列表</button></div>' +
      '<select id="discovered" aria-label="选择服务商模型" hidden></select>' +
      '<p id="modelFeedback" role="status"></p>' +
      '<small>支持 OpenAI 兼容的 Chat Completions 接口。请核对地址，密钥将随请求发给该服务商。测试只发送固定文字，可能计费。</small>' +
      (pageEngine
        ? '<small>此处新增的密钥只保留在当前标签页，关闭或刷新后清除。直连需要服务商允许浏览器跨域请求。网关模型由服务器管理员维护。</small>'
        : '<small>密钥保存在' +
          mediaHome +
          '的配置文件中，不会回显。能进入该工作台的人可以调用、修改或删除已保存的配置。</small>') +
      '<div class="buttons"><button id="removeProfile">删除</button><button id="checkProfile">测试连接</button><button id="cloneProfile">另存为新模型</button><button id="saveProfile" class="primary">保存并选用</button></div></div>',
    'model-dialog',
  );
  for (const item of modelProfiles.filter((x) => !x.managed))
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
  base.oninput = key.oninput = () => {
    list.hidden = true;
    list.replaceChildren();
    const changed = p && base.value.trim() !== p.baseUrl;
    key.placeholder = p && !changed ? '已保存，保持空白沿用原密钥' : '请填写对应服务商的密钥';
    inform(changed ? '已更换地址，请重新输入对应的密钥。' : '');
  };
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
      model: model.value.trim(),
      label: $('profileLabel').value.trim(),
      apiKey: key.value.trim(),
      copy,
    };
    if (action === 'delete') {
      if (!confirm('删除该模型的配置和密钥？已有作品会保留。')) return;
    } else {
      if (!data.baseUrl || (!data.apiKey && (!p || data.baseUrl !== p.baseUrl)))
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
if (!publicDemo) refreshProfiles().catch((e) => {
  $('modelInfo').textContent = '已使用内置剪辑。' + e.message;
});
