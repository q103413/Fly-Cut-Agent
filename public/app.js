'use strict';
const pageEngine = window.FlyCutBrowser;
const hosted = document.body.dataset.hosted === 'true';
const publicDemo = document.body.dataset.demo === 'true';
const mediaHome = hosted ? '服务器' : '本机';
if (pageEngine) {
  document.body.classList.add('in-browser');
  document.querySelector('.avatar').textContent = '浏览器版';
  document.querySelector('.sub').textContent = '素材在此设备上处理，关闭页面前请下载成片';
  if (!globalThis.VideoEncoder || !globalThis.VideoDecoder) {
    document.querySelector('.sub').textContent =
      '当前环境缺少 WebCodecs。请下载文件，用新版 Chrome 或 Edge 直接打开。';
    document.querySelector('.sub').classList.add('unsupported');
  }
}
if (hosted) {
  document.querySelector('.avatar').textContent = '香港服务器';
  document.querySelector('.sub').textContent = '上传素材，选择喜欢的风格，一键生成可编辑的短片';
  document.querySelector('.transport').hidden = location.protocol !== 'http:';
}
if (publicDemo) {
  document.querySelector('.avatar').textContent = '公开演示';
  document.querySelector('.sub').textContent = '直接上传或使用示例素材试剪，完成后请及时下载';
  document.querySelector('.model-box').hidden = true;
  document.querySelector('.transport').hidden = false;
  document.querySelector('.transport').textContent =
    '演示文件约 2 小时后清理，刷新将清空当前作品列表。请勿上传敏感素材。';
}
const $ = (id) => document.getElementById(id),
  dlg = $('modal'),
  notice = $('notice');
const icons = {
  workspace: 'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2Z M3 15h18 M9 15v6 M10 7l4 2-4 2Z',
  folder: 'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10q0 2-2 2H4q-2 0-2-2Z M2 10h20',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 11v5 M12 7v.5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4 2.8Q12 12.4 12 14 M12 17v.2',
  cpu: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3 M15 2v3 M9 19v3 M15 19v3 M2 9h3 M2 15h3 M19 9h3 M19 15h3',
  settings: 'M3 7h3m4 0h11M3 17h10m4 0h4 M10 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  frame: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M6 10V8h3 M15 16h3v-2',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2',
  motion: 'M3 5l10 7-10 7z M12 5l10 7-10 7',
  sliders: 'M4 17v-3 M9 20V6 M14 17V3 M19 20V9',
  film: 'M3 4h18v16H3z M7 4v16 M17 4v16 M3 9h4 M3 15h4 M17 9h4 M17 15h4 M7 12h10',
  layers: 'M2 7l10-5 10 5-10 5Z M2 12l10 5 10-5 M2 17l10 5 10-5',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  fire: 'M13 2Q4 9 5 15a7 7 0 0 0 14 0q0-4-3-8l-2 4q-3-4-1-9ZM11 21q-3-3 1-7 4 4 1 7',
  upload: 'M12 16V3m-5 5 5-5 5 5 M3 15v5h18v-5',
  spark: 'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3 M19 2v6M16 5h6',
  game: 'M7 6c3 0 3 1 5 1s2-1 5-1c2 0 3.4 2 4 5l1.1 5.3c.6 3.2-1.9 4.6-4 2.7l-2.6-2.7h-7L5.9 19c-2.1 1.9-4.6.5-4-2.7L3 11c.6-3 2-5 4-5z M6 11.5h4m-2-2v4 M15 12.5h.2 M18 10.5h.2',
  cloud: 'M6 18a4.6 4.6 0 0 1-1-9 7 7 0 0 1 13.5-.6A5 5 0 0 1 18 18M12 21V10m-4 4 4-4 4 4',
  plus: 'M12 4v16M4 12h16',
  check: 'M5 12.5 10 17.5 19 7.5',
  play: 'M6 4v16l14-8Z',
};
const icon = (name, size = 18) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  icons[name] +
  '"/></svg>';
document
  .querySelectorAll('[data-i]')
  .forEach((i) => (i.outerHTML = icon(i.dataset.i, i.closest('h2') ? 23 : 17)));
const { scenes, hits, covers, posts } = globalThis.FlyCutCatalog;
const presets = ['fly', 'spin', 'fade', 'cut', 'zoom', 'whip'],
  fxLabels = ['弧线飞入', '旋转入场', '交叉淡化', '直接切换', '快速推近', '横向甩镜'];
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (v) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
  );
const wait = (n) => new Promise((r) => setTimeout(r, n));
const total = (p) => p.clips.reduce((a, c) => a + c.duration, 0).toFixed(2);
const poster =
  pageEngine?.poster ||
  ((id) =>
    /^p\d+$/.test(id) ? id.slice(1) + '.jpg' : /^r\d+$/.test(id) ? hits[+id.slice(1)].cover + '.jpg' : '/thumb/' + id + '.jpg');
const preview =
  pageEngine?.preview ||
  ((c) =>
    /^p/.test(c.id) || draft.media.find((m) => m.id === c.id)?.type === 'image'
      ? poster(c.id)
      : '/api/frame?id=' + c.id + '&t=' + (c.start + c.duration * 0.5).toFixed(3));
let refs = [],
  assets = [],
  ref = null,
  refUrl = '',
  tab = 0,
  indices = [0, 0],
  draft,
  historyList = [],
  jobID,
  loading = false,
  undo = [],
  lastAction = '';
const show = (html, view = '') => {
  $('styles').querySelector('video')?.pause();
  soundDesk.stop();
  dlg.className = view;
  dlg.innerHTML = html;
  window.FlyCutTalk?.mount(view);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
};
dlg.addEventListener('close', () => soundDesk.stop());
function closeBox() {
  if (!jobID) {
    dlg.querySelector('video')?.pause();
    dlg.close();
  }
}
dlg.oncancel = (e) => {
  if (jobID) {
    e.preventDefault();
    if (stopFlightPreview) stopFlightPreview();
  }
  else dlg.querySelector('video')?.pause();
};
const heading = (t) =>
  '<h2>' + esc(t) + '<button aria-label="关闭" class="right close" onclick="closeBox()">×</button></h2>';
const msg = (t) => {
  notice.textContent = t;
};
async function api(route, body) {
  if (pageEngine) return pageEngine.run(route, body);
  const r = await fetch(
    '/api/' + route,
    body === undefined
      ? {}
      : { method: 'POST', headers: { 'X-FlyCut': '1' }, body: JSON.stringify(body) },
  );
  if (['models/refine', 'models/test'].includes(route)) refreshUsage();
  if (r.status === 401) throw Error('登录已失效，请刷新后重新登录。');
  if (r.status === 413) throw Error('上传文件过大，单个素材最大为 1 GB。');
  const data = await r.json().catch(() => { throw Error('服务器未能处理请求，请稍后重试。'); });
  if (!r.ok) throw Error(data.error || '操作失败');
  return data;
}
function drop(id, upload) {
  const host = $(id);
  host.ondragover = (e) => {
    e.preventDefault();
    host.classList.add('over');
  };
  host.ondragleave = () => host.classList.remove('over');
  host.ondrop = (e) => {
    e.preventDefault();
    host.classList.remove('over');
    loadFiles([...e.dataTransfer.files], upload);
  };
}
function moveAsset(index, delta) {
  if (index + delta < 0 || index + delta >= assets.length) return;
  const top = document.querySelector('.list').scrollTop;
  assets.splice(index + delta, 0, assets.splice(index, 1)[0]);
  library();
  const list = document.querySelector('.list');
  list.scrollTop = top;
  list.children[index + delta].scrollIntoView({ block: 'nearest' });
}
function library() {
  soundDesk.refresh();
  $('count').textContent = assets.length ? assets.length + ' 个素材' : '最多 24 个';
  $('library').innerHTML = assets.length
    ? '<div class="list">' +
      assets
        .map(
          (a, i) =>
            '<div class="row"><img src="' +
            poster(a.id) +
            '" alt=""><span title="' +
            esc(a.name) +
            '">' +
            esc(a.name) +
            '<br><small>' +
            (a.type === 'image' ? '图片' : a.sourceDuration.toFixed(1) + ' 秒 · ' + (a.hasAudio ? '有原声' : '无音轨')) +
            ' · ' +
            a.sourceWidth +
            ' × ' +
            a.sourceHeight +
            '</small></span>' +
            '<button aria-label="上移素材" ' + (i ? '' : 'disabled') + ' onclick="moveAsset(' + i + ',-1)">↑</button>' +
            '<button aria-label="下移素材" ' + (i < assets.length - 1 ? '' : 'disabled') + ' onclick="moveAsset(' + i + ',1)">↓</button>' +
            '<button title="移出列表" onclick="assets.splice(' +
            i +
            ',1);library()">×</button></div>',
        )
        .join('') +
      '</div><div class="buttons"><button class="primary" onclick="$(\'files\').click()">＋ 继续添加</button><button onclick="assets=[];library()">清空列表</button></div>'
    : '<div class="drop" id="dropzone"><div class="fan" aria-hidden="true"><img alt="" src="' +
      poster('p7') +
      '"><img alt="" src="' +
      poster('p8') +
      '"><img alt="" src="' +
      poster('p6') +
      '"><span class="play-mark">' + icon('play', 19) + '</span><i class="launch-ring"><i class="orbit-light"></i><i class="orbit-light"></i></i><i class="beam"></i><span class="rising"></span></div><button class="primary" onclick="$(\'files\').click()">' +
      icon('cloud', 21) +
      (pageEngine ? '选择本地素材' : '上传素材') +
      '</button><p>或将视频和图片拖到这里</p><small>' +
      (pageEngine ? 'MP4、WebM、JPG、PNG 等 · 无需上传' : 'MP4、MOV、WebM、JPG、PNG 等') +
      '</small></div><div class="sample-actions"><button class="demo" onclick="demo()">' +
      icon('play', 15) +
      ' 使用示例素材试剪</button><button type="button" class="try-arcade" onclick="previewComposition()">' +
      icon('game', 18) + ' 动效试玩</button></div>';
  const zone = $('dropzone');
  if (zone) zone.onclick = (e) => {
    if (!e.target.closest('button')) $('files').click();
  };
  drop('library', false);
}
function demo() {
  assets = [0, 1, 6, 2, 4, 7, 8].map((n) => ({
    id: 'p' + n,
    name: covers[n].name + '.jpg',
    type: 'image',
    sourceWidth: 500,
    sourceHeight: 329,
    sourceDuration: 60,
  }));
  assets.unshift({
    id: 'r1',
    name: '运动镜头.webm',
    type: 'video',
    sourceWidth: 480,
    sourceHeight: 320,
    sourceDuration: 5,
  });
  library();
  msg('已添加示例，可更换风格或直接一键剪辑。');
}
async function showRefs() {
  if (publicDemo) return;
  const el = $('savedRefs');
  if (!el) return;
  try {
    refs = await api('refs');
    if (refs.length)
      el.innerHTML =
        '<small>常用参考 · 此工作台</small>' +
        refs
          .map(
            (m, i) =>
              '<button onclick="reuse(' +
              i +
              ')"><img alt="" src="' +
              poster(m.id) +
              '"><span>' +
              esc(m.name) +
              '</span><small>' +
              m.uses +
              ' 次</small></button>',
          )
          .join('');
  } catch {}
}
function reuse(i) {
  URL.revokeObjectURL(refUrl);
  ref = refs[i];
  refUrl = pageEngine ? pageEngine.referenceURL(ref.id) : '/api/reference?id=' + ref.id;
  mode(2);
}
$('fx').onchange = () => {
  const effect = $('fx').value;
  $('intensity').disabled = effect === 'cut';
  $('fx').title = effect === 'match' ? '硬切保持直切，渐变用淡化，镜头开头的闪变用甩镜近似' : '';
};
function activeStyle() {
  return tab === 2 ? null : (tab ? hits : scenes)[indices[tab]];
}
function chosenPost() {
  return $('post').value === 'auto' ? activeStyle()?.post || 'none' : $('post').value;
}
function postOptions(value) {
  return Object.entries(posts).map(([key, label]) =>
    '<option value="' + key + '"' + (key === value ? ' selected' : '') + '>' +
    (key === 'none' ? '无后期' : label) + '</option>').join('');
}
function lightPass(key) {
  if (!key || key === 'none' || !Object.hasOwn(posts, key)) return '';
  const src = pageEngine ? pageEngine.sampleURL('fx-' + key) : 'fx-' + key + '.jpg';
  return '<i class="post-layer" aria-hidden="true" style="background-image:url(' + src + ')"></i>';
}
function refreshPost() {
  const key = chosenPost();
  const summary = key === 'combo' ? '组合转场 + 光效' : key === 'none' ? '保留原画' : posts[key];
  $('postHint').textContent = summary + ' · 可逐镜调整';
  const selected = $('styles').querySelector('.card.on');
  if (selected) {
    selected.querySelector('.post-layer')?.remove();
    selected.insertAdjacentHTML('beforeend', lightPass(key === 'combo' ? 'neon' : key));
  }
}
$('post').innerHTML = '<option value="auto">跟随风格</option><option value="combo">炫酷混搭</option>' + postOptions('auto');
$('post').onchange = refreshPost;

function styleGallery(n, el) {
  const items = n ? hits : scenes;
  const selected = indices[n];
  const current = items[selected];
  el.innerHTML = '<div class="grid style-grid ' + (n ? 'hits' : 'scenes') + '">' +
    items.map((item,i) => {
      const on = selected === i;
      const meta = n ? item.seconds + 's' : item.rhythm;
      return '<button type="button" class="card' + (on ? ' on' : '') +
        '" aria-label="' + item.name + '" title="' + item.name + ' · ' + item.rhythm + ' · ' + posts[item.post] +
        '" aria-pressed="' + on + '" data-choice="' + i + '"><img alt="" src="' + poster('p' + item.cover) +
        '"><strong>' + item.name + '</strong><span class="card-meta">' + meta + '</span>' +
        (!on ? lightPass(item.post) : '') + '</button>';
    }).join('') + '</div>';
  for (const button of el.querySelectorAll('[data-choice]')) {
    button.onclick = () => {
      const i = Number(button.dataset.choice);
      if (indices[n] === i) return;
      indices[n] = i;
      mode(n);
      el.querySelector('.on').focus({ preventScroll: true });
    };
  }
  if (n) {
    const id = 'r' + selected;
    const url = pageEngine ? pageEngine.sampleURL(id) : id + '.webm';
    el.insertAdjacentHTML('beforeend',
      '<div class="with-video"><video controls playsinline loop preload="metadata" poster="' +
      poster('p' + current.cover) + '" src="' + url + '"></video><div><b>' + current.name +
      '</b><p>' + current.rhythm + ' · ' + current.seconds + ' 秒</p><small>内置样片 · 非实时热榜</small>' +
      '</div></div><div class="saved" id="savedRefs"></div>');
    soundDesk.sample(el.querySelector('.with-video video'));
    showRefs();
  }
  refreshPost();
}
function mode(n) {
  $('styles').querySelector('video')?.pause();
  tab = n;
  $('styleCount').textContent = n === 2 ? '自选参考片' : n ? hits.length + ' 条样片' : scenes.length + ' 个场景';
  $('matchFx').disabled = $('matchFx').hidden = !n;
  if (!n && $('fx').value === 'match') $('fx').value = 'fly';
  $('fx').onchange();
  const el = $('styles');
  document.querySelectorAll('.tabs button').forEach((b, i) => {
    b.classList.toggle('on', i === n);
    b.setAttribute('aria-pressed', i === n);
  });
  if (n === 2) {
    el.innerHTML = ref
      ? '<video id="refview" controls playsinline src="' +
        refUrl +
        '"></video><p>' +
        esc(ref.name) +
        ' · ' +
        ref.sourceDuration.toFixed(1) +
        ' 秒</p><button onclick="$(\'reference\').click()">更换参考</button><button onclick="URL.revokeObjectURL(refUrl);ref=null;mode(2)">移除</button>'
      : '<div class="drop"><button class="primary" onclick="$(\'reference\').click()">' +
        icon('upload') +
        '上传参考视频</button><p>将喜欢的视频拖到这里</p><small>分析镜头时长和运动节奏，不混入参考画面和声音</small></div>';
    refreshPost();
    soundDesk.refresh();
    drop('styles', true);
    el.insertAdjacentHTML('beforeend', '<div class="saved" id="savedRefs"></div>');
    showRefs();
    return;
  }
  el.ondrop = null;
  el.ondragover = null;
  styleGallery(n, el);
  soundDesk.refresh();
}
// The upload meter follows actual transmitted bytes, including multiple files.
function sendMedia(file, signal, update) {
  const route = 'upload?name=' + encodeURIComponent(file.name);
  if (pageEngine) return api(route, file);
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/' + route);
    request.setRequestHeader('X-FlyCut', '1');
    request.responseType = 'json';
    request.upload.onprogress = (e) => update(e.loaded);
    request.onload = () => {
      if (request.status === 200 && request.response?.id) return resolve(request.response);
      const fallback = request.status === 413 ? '单个素材最大为 1 GB' : '导入失败，请检查网络与登录状态';
      reject(Error(request.response?.error || fallback));
    };
    request.onerror = () => reject(Error('连接中断，请检查网络后重试'));
    request.onabort = () => reject(Error('已取消导入'));
    const abort = () => request.abort();
    signal.addEventListener('abort', abort, { once: true });
    request.onloadend = () => signal.removeEventListener('abort', abort);
    request.send(file);
  });
}
async function loadFiles(list, isRef) {
  if (loading || jobID || !list.length) return;
  if (isRef) list = list.slice(0, 1);
  if (!isRef && assets.length + list.length > 24) return msg('一次最多 24 个素材，请减少文件。');
  loading = true;
  const errors = [], controller = new AbortController();
  const size = list.reduce((n, f) => n + f.size, 0) || 1;
  let sent = 0;
  msg('');
  $('ingest').hidden = false;
  $('stopUpload').onclick = () => controller.abort();
  $('library').inert = true;
  for (const [i, file] of list.entries()) {
    if (controller.signal.aborted) break;
    const update = (bytes) => {
      $('ingestProgress').value = (sent + bytes) / size;
      const status = pageEngine || bytes === file.size ? '正在读取' : '上传 ' + Math.floor(bytes * 100 / file.size) + '%';
      $('ingestName').textContent = status + ' · ' + (i + 1) + '/' + list.length + ' · ' + file.name;
    };
    update(0);
    try {
      if (file.size > 1024 ** 3) throw Error('单文件超过 1 GB');
      if (!file.size) throw Error('文件为空');
      if (isRef && file.type.startsWith('image/')) throw Error('请将图片放入左侧素材库');
      const m = await sendMedia(file, controller.signal, update);
      if (isRef) {
        if (m.type !== 'video') throw Error('参考素材需要是视频');
        if (refUrl) URL.revokeObjectURL(refUrl);
        ref = m;
        refUrl = URL.createObjectURL(file);
        mode(2);
      } else {
        assets.push(m);
        library();
      }
    } catch (e) {
      if (!controller.signal.aborted) errors.push(file.name + ' · ' + e.message);
    }
    sent += file.size;
  }
  $('ingest').hidden = true;
  $('library').inert = false;
  $('stopUpload').onclick = null;
  loading = false;
  window.FlyCutTalk?.notice(errors.length ? errors.join(' / ') : isRef ? '参考片已导入。' : '素材库现在有 ' + assets.length + ' 个素材。');
  if (controller.signal.aborted) errors.push('已停止导入，已完成的素材仍会保留。');
  msg(
    errors.join(' / ') ||
      (pageEngine ? '已在本页面读取素材，未上传原文件。' : '导入完成，素材副本已保存到' + mediaHome + '。'),
  );
}
for (const id of ['files', 'reference'])
  $(id).onchange = (e) => {
    loadFiles([...e.target.files], id === 'reference');
    e.target.value = '';
  };
function help() {
  if (publicDemo)
    return show(
      heading('免登录演示') +
        '<p>点击「使用示例素材试剪」或拖入自己的视频与图片。选择预设、内置样片或上传参考片，即可生成时间线。</p>' +
        '<p>可以调整镜头顺序、时长和转场，也可以输入「第2段移到开头」等短指令。确认合成后可下载 MP4 和工程。</p>' +
        '<p>默认使用内置剪辑。管理员发布模型后可按需切换，使用第三方模型会发送剪辑要求和镜头参数。文件在服务器临时处理，约 2 小时后清理。作品列表仅在当前页面保留，请及时下载。请勿上传私密内容。</p>' +
        '<div class="buttons"><button class="primary" onclick="closeBox()">知道了</button></div>',
    );
  if (pageEngine)
    return show(
      heading('浏览器剪辑指南') +
        '<p>选择本机视频或图片，也可以直接使用示例素材。素材不会上传，关闭或刷新页面后本次工作区会被释放。请先下载成片和工程。</p>' +
        '<p>使用预设、内置参考或自选参考视频，参考模式分析前 60 秒中的至多 36 个有效镜头。选好比例和特效后，一键生成可调整的时间线。可用短指令「第2段移到开头」「全部淡入」微调。</p>' +
        '<p>内置模式可完全离线。可临时配置支持浏览器跨域的对话模型，或使用 Go 网关提供的模型。外部模型会收到文字和匿名镜头参数，缩略图仅在勾选后发送。</p>' +
        '<p>支持浏览器可解码的 MP4、MOV、WebM 和常见图片。单个视频不超过 10 分钟或 1 GB，成片不超过 60 秒。优先导出 MP4，编码器不可用时自动尝试 WebM。工程文件需保留原素材。</p>' +
        '<div class="buttons"><button onclick="purge()">释放素材缓存</button><button class="primary" onclick="closeBox()">知道了</button></div>',
    );
  show(
    heading('剪辑指南') +
      (hosted
        ? '<p>本工作台由香港服务器处理素材。能登录此工作台的人可以查看、导出和删除全部作品。</p>'
        : '<p>素材和作品都保存在本机。点「语音」或按 Alt + V 开始连续对话，浏览器可能联网识别。说“用示例素材剪一条竖屏旅行大片”，生成后可以说“第二镜短一点”“再短一点”“撤销”“合成”。说“停止监听”可关闭麦克风。</p>') +
      '<p>一般视频请使用 MP4 或 WebM，单文件最多 1 GB、10 分钟。浏览器无法播放的参考片仍可由 FFmpeg 分析。</p><p>预设按场景模板选择镜头。参考模式分析前 60 秒内最多 36 个有效镜头，匹配内容、明暗和运动强度。素材不够长时会缩短成片。</p><p>在方案里可以调整顺序、截取区间和转场。选「跟随参考」会近似匹配硬切、渐变和闪变。默认确认后渲染 MP4，也可在执行方式中选择自动合成。</p><p>想直接播放或分享，请下载 MP4。OpenReel 工程是给其他剪辑软件继续编辑的 JSON 文件，记录镜头、时长和转场。请保留原素材，动态光效只写入成片。在本机可从「我的作品」点「查看」再「继续精修」。</p><p>「模型设置」支持 OpenAI 兼容接口、Responses、Claude 和 Gemini，可保存多个模型。每次可在「剪辑模型」中选择。选用外部模型会发送剪辑要求和镜头参数，缩略图需单独勾选。调用失败会标明原因并保留内置方案。</p><p>短指令支持按序号调整镜头，如「删除第2段」「第3段移到开头」「第1段改成2秒」「增加炫酷特效」「第2镜加飞雪」「去掉后期」「关闭原声」「开启背景音乐」「静音」。多条以逗号分隔，按修改后的顺序执行。</p><p>移出工作台不会删除已保存的副本。清理缓存会删除本应用保存的全部素材副本，历史 MP4 仍可观看。</p><div class="buttons"><button onclick="purge()">清理素材缓存</button><button class="primary" onclick="closeBox()">知道了</button></div>',
  );
}
async function purge() {
  if (loading || !confirm('清空全部原素材缓存及分析结果？历史作品将无法直接重新剪辑，已导出的文件不受影响。'))
    return;
  try {
    await api('clear', {});
  } catch (e) {
    closeBox();
    return msg(e.message);
  }
  assets = [];
  ref = null;
  draft = null;
  $('resume').hidden = true;
  URL.revokeObjectURL(refUrl);
  library();
  mode(0);
  closeBox();
  msg('素材缓存已清理。');
}
function planningProgress(media) {
  show(
    '<h2>' + icon('spark', 24) + 'AI 正在剪辑' +
      '<small id="percent" class="right">0%</small></h2><div id="stage" class="scan-stack"></div>' +
      '<div class="strip" id="progressStrip"></div><p id="tasktext" role="status">准备中</p>' +
      '<progress id="meter" max="1" value="0"></progress>' +
      '<div class="buttons"><button id="canceljob" onclick="cancelJob()">取消任务</button></div>',
    'progress',
  );
  const stage = $('stage'), strip = $('progressStrip');
  const thumbs = (items) => items.map((m) => {
    const image = new Image();
    image.src = poster(m.id);
    image.dataset.id = m.id;
    image.alt = '';
    return image;
  });
  strip.replaceChildren(...thumbs(media));
  let last = -1;
  function highlight(index, complete) {
    if (index === last && !complete) return;
    last = index;
    const items = Array.from(strip.children);
    items.forEach((img, i) => img.classList.toggle('lit', complete || i <= index));
    const start = Math.max(0, Math.min(index - 2, items.length - 5));
    const cards = items.slice(start, start + 5).map((img, i) => {
      const card = img.cloneNode();
      const d = start + i - index;
      card.style.setProperty('--offset', d);
      card.style.setProperty('--depth', Math.abs(d));
      card.className = d === 0 ? 'focus' : '';
      return card;
    });
    stage.replaceChildren(...cards);
    stage.classList.toggle('scanning', !complete);
    if (!complete || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const active = stage.querySelector('.focus');
    const from = stage.getBoundingClientRect(), to = items[index].getBoundingClientRect();
    const dx = to.x + to.width / 2 - from.x - from.width / 2;
    const dy = to.y + to.height / 2 - from.y - from.height / 2;
    active.animate([
      { transform: 'translateY(-28px) scale(.75)', opacity: 0 },
      { transform: 'none', opacity: 1, offset: 0.42 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.2)', opacity: 0.25 },
    ], { duration: 420, easing: 'ease-in-out' });
  }
  highlight(0, false);
  const update = (result) => {
    $('meter').value = result.value;
    $('percent').textContent = Math.round(result.value * 100) + '%';
    $('tasktext').textContent = result.done ? '镜头已排入时间线' : result.label;
    if (result.done) strip.replaceChildren(...thumbs(result.result.clips));
    const index = media.findIndex((m) => m.id === result.focus);
    if (result.done) highlight(strip.children.length - 1, true);
    else if (index >= 0) highlight(index, false);
  };
  return { update, finish: () => wait(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 430) };
}
async function cancelJob() {
  if (!jobID) return;
  if (stopFlightPreview) return stopFlightPreview();
  $('canceljob').disabled = true;
  $('tasktext').textContent = '停止中…';
  await api('cancel', { id: jobID }).catch(() => {});
}
async function run(action, body, auto = false) {
  if (jobID || loading) return;
  const rendering = action === 'render';
  jobID = 'starting';
  msg('');
  let progress;
  try {
    progress = rendering ? compositionProgress(body) : planningProgress(assets);
    $('canceljob').disabled = true;
    jobID = (await api(action, body)).id;
    $('canceljob').disabled = false;
    while (true) {
      const result = await api('job?id=' + jobID);
      if (result.error) throw Error(result.error);
      progress.update(result);
      if (result.done) {
        $('canceljob').disabled = true;
        await progress.finish();
        jobID = null;
        if (rendering) {
          if (publicDemo) historyList.unshift(result.result);
          finished(result.result);
          window.FlyCutTalk?.notice('合成完成，可以说“播放”“下载成片”或“继续精修”。');
          return;
        }
        draft = body.combo ? changePlan(result.result, '增加炫酷特效') : result.result;
        window.FlyCutTalk?.newDraft();
        undo = [];
        lastAction = '';
        $('resume').hidden = false;
        if (auto && draft.planning?.mode !== 'fallback') return run('render', draft);
        edit();
        return;
      }
      await wait(pageEngine ? 100 : 260);
    }
  } catch (e) {
    jobID = null;
    window.FlyCutTalk?.notice(e.message);
    if (rendering) {
      lastAction = e.message;
      edit();
    } else {
      closeBox();
      msg(e.message);
    }
  } finally {
    if (!rendering && body.assist) refreshUsage();
    progress?.dispose?.();
  }
}
function begin(review = false) {
  if (loading) return msg('请等待素材读取完成');
  if (!assets.length) {
    msg('请添加视频或图片，也可以先使用示例素材。');
    $('files').click();
    return;
  }
  if (tab === 2 && !ref) return msg('请先上传参考视频');
  run('plan', {
    ...soundDesk.home(),
    ids: assets.map((m) => m.id),
    mode: tab,
    ref: ref?.id,
    choice: indices[tab],
    ratio: $('ratio').value,
    limit: +$('lengths').value,
    effect: $('fx').value,
    intensity: $('intensity').value,
    post: chosenPost() === 'combo' ? 'none' : chosenPost(),
    combo: chosenPost() === 'combo',
    assist: selectedAssistant(),
  }, !review && $('execution').value === 'auto');
}
function alter(fn, s = '') {
  const top = dlg.querySelector('.shotlist')?.scrollTop || 0;
  undo.push(structuredClone(draft));
  if (undo.length > 30) undo.shift();
  const y = dlg.scrollTop;
  fn();
  lastAction = s;
  edit();
  dlg.scrollTop = y;
  dlg.querySelector('.shotlist').scrollTop = top;
}
function setClip(i, k, v) {
  alter(() => {
    const c = draft.clips[i];
    c[k] = v;
    const m = draft.media.find((m) => m.id === c.id);
    if (k === 'id') {
      c.start = 0;
      c.reason = '手动替换';
    }
    if (!Number.isFinite(c.start)) c.start = 0;
    c.start = Math.max(
      0,
      Math.min(Math.floor((m.sourceDuration - 0.12) * 25) / 25, Math.round(c.start * 25) / 25),
    );
    c.duration = Math.max(
      0.12,
      Math.min(
        Math.floor((m.sourceDuration - c.start + 0.00001) * 25) / 25,
        Math.round((c.duration || 0.12) * 25) / 25,
      ),
    );
  });
}
function move(i, delta) {
  alter(() => draft.clips.splice(i + delta, 0, draft.clips.splice(i, 1)[0]));
}
function referenceSummary(shots) {
  if (!shots?.length) return '';
  const titles = { start: '开场', transition: '渐变', cut: '硬切', flash: '闪变' };
  return '<details class="rhythm"><summary>查看参考片节奏 · ' + shots.length + ' 个镜头</summary><div>' +
    shots.map((s, i) => '<span>' + (i + 1) + ' · ' + (titles[s.kind] || '切换') + '<br>' +
      s.start.toFixed(2) + '–' + s.end.toFixed(2) + ' 秒</span>').join('') +
    '</div><small>跟随参考时，硬切保持直切，渐变用淡化，闪变用甩镜近似。参考片不参与合成。</small></details>';
}
function edit() {
  dlg.querySelector('video')?.pause();
  const p = draft;
  const strip =
    '<div class="strip tracks">' +
    p.clips
      .map(
        (c, i) =>
          '<button title="查看镜头 ' +
          (i + 1) +
          '" onclick="$(\'shot' +
          i +
          "').scrollIntoView({block:'center'})\" style=\"flex:" +
          c.duration +
          ';background-image:url(' +
          preview(c) +
          ')">' +
          (i + 1) +
          '</button>',
      )
      .join('') +
    '</div>';
  show(
    heading(p.title + ' · 剪辑方案') +
      planningNotice(p.planning) +
      '<p>' +
      esc(p.note) +
      '。可修改入点、时长和效果，确认后合成。</p>' +
      referenceSummary(p.referenceShots) +
      strip +
      '<div class="shotlist">' +
      p.clips
        .map((c, i) => {
          const m = p.media.find((m) => m.id === c.id);
          return (
            '<div id="shot' +
            i +
            '" class="shot"><div class="shot-pic"><img alt="" src="' +
            preview(c) +
            '">' + lightPass(c.post) + '</div><div><select aria-label="镜头 ' +
            (i + 1) +
            ' 素材" onchange="setClip(' +
            i +
            ",'id',this.value)\">" +
            p.media
              .map(
                (a) =>
                  '<option value="' +
                  a.id +
                  '" ' +
                  (a.id === c.id ? 'selected' : '') +
                  '>' +
                  esc(a.name) +
                  '</option>',
              )
              .join('') +
            '</select><small>' +
            (i + 1) +
            ' · ' +
            esc(c.reason || '已选镜头') +
            '</small></div>' +
            '<label>入点 / 秒<input type="number" min="0" step=".04" value="' +
            c.start +
            '" ' +
            (m.type === 'image' ? 'disabled' : '') +
            ' onchange="setClip(' +
            i +
            ",'start',+this.value)\"></label>" +
            '<label>时长 / 秒<input type="number" step=".04" min=".12" value="' +
            c.duration +
            '" onchange="setClip(' +
            i +
            ",'duration',+this.value)\"></label>" +
            '<div class="shot-effects"><select aria-label="入场效果" onchange="setClip(' +
            i +
            ",'effect',this.value)\">" +
            presets
              .map(
                (v, k) =>
                  '<option value="' +
                  v +
                  '" ' +
                  (v === c.effect ? 'selected' : '') +
                  '>' +
                  fxLabels[k] +
                  '</option>',
              )
              .join('') +
            '</select><select aria-label="镜头 ' + (i+1) + ' 后期" onchange="setClip(' + i +
            ",'post',this.value)\">" + postOptions(c.post || 'none') + '</select></div><div class="ops">' +
            '<button ' +
            (i === 0 ? 'disabled' : '') +
            ' onclick="move(' +
            i +
            ',-1)">前移</button><button ' +
            (i === p.clips.length - 1 ? 'disabled' : '') +
            ' onclick="move(' +
            i +
            ',1)">后移</button><button ' +
            (p.clips.length === 1 ? 'disabled' : '') +
            ' onclick="alter(()=>draft.clips.splice(' +
            i +
            ',1))">删除</button></div></div>'
          );
        })
        .join('') +
      '</div><div class="adjust"><button onclick="alter(()=>draft.clips.forEach(c=>c.duration=Math.max(.16,Math.round(c.duration*20)/25)),\'已缩短各镜头时长\')">加快节奏</button><button class="mix-fx" onclick="FlyCutTalk.send(\'增加炫酷特效\')">炫酷混搭</button><button onclick="FlyCutTalk.send(\'减少特效\')">减少特效</button><button ' +
      (p.clips.length >= 60 ? 'disabled' : '') +
      ' onclick="alter(()=>draft.clips.push({...draft.clips.at(-1)}))">复制末镜</button><button ' +
      (!undo.length ? 'disabled' : '') +
      ' onclick="draft=undo.pop();lastAction=\'\';edit()">撤销</button><button id="previewFlight" type="button" onclick="previewComposition()">' + icon('spark', 15) + '预演动效</button></div>' +
      '<div id="editSound" class="sound-desk" role="group" aria-label="成片声音"></div>' +
      '<div class="talk-slot"></div><p class="feedback" role="status">' +
      esc(lastAction) +
      '</p><div class="confirm"><b>' +
      p.clips.length +
      ' 镜头 · ' +
      total(p) +
      ' 秒</b><small>' +
      p.width +
      ' × ' +
      p.height +
      '</small><button onclick="saveEdit()" title="下载 OpenReel 时间线 JSON，需保留原素材。要观看视频请选择确认并合成。">下载工程</button><button class="primary" onclick="run(\'render\',draft)">确认并合成</button></div>',
    'editor',
  );
  soundDesk.mount($('editSound'), p);
  $('resume').hidden = false;
}
async function saveEdit() {
  try {
    const data = await api('reel', draft);
    const el = document.createElement('a');
    el.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    el.download = 'FlyCut.openreel.json';
    el.click();
    setTimeout(() => URL.revokeObjectURL(el.href), 5000);
    const feedback = dlg.querySelector('.feedback');
    if (feedback) feedback.textContent = '已导出 OpenReel 时间线 JSON。请保留原素材，动态光效只写入成片。';
    return true;
  } catch (e) {
    lastAction = e.message;
    edit();
  }
}
const movieURL = (w) => (pageEngine ? w.videoURL : '/out/' + w.key + '.mp4');
function finished(w) {
  const video = movieURL(w);
  const project = pageEngine ? w.projectURL : '/out/' + w.key + '.json?download';
  const ext = pageEngine ? w.ext : 'mp4';
  show(
    heading(w.title + ' · 成片') +
      '<video controls playsinline preload="auto" src="' +
      video +
      '"></video><p>' +
      w.width +
      ' × ' +
      w.height +
      ' · ' +
      total(w) +
      ' 秒 · ' +
      w.clips.length +
      ' 个镜头 · ' +
      ext.toUpperCase() +
      '</p><div class="audio-result">' + esc(soundDesk.summary(w, true)) +
      '<button id="playMovie" type="button" hidden>点击播放</button></div>' +
      '<div class="buttons"><button onclick="edit()">继续精修</button><a href="' +
      project +
      '" download="FlyCut.openreel.json" title="可导入支持 OpenReel v3 的编辑器，需重新关联素材">OpenReel 工程 · JSON</a><a class="primary" href="' +
      video +
      (pageEngine ? '' : '?download') +
      '" download="FlyCut.' +
      ext +
      '">下载 ' +
      ext.toUpperCase() +
      '</a></div><p><small>' +
      'OpenReel 工程记录镜头、时长和转场，不包含原素材。' +
      (w.musicEnabled ? '配乐已写入成片，不随 JSON 导出。' : '') +
      (w.clips.some(c => c.post && c.post !== 'none') ? '动态光效只写入成片。' : '') +
      (publicDemo
        ? '演示作品约 2 小时后清理，请在刷新或离开前下载成片和工程。'
        : pageEngine
          ? '影片仅保留在当前页面，请在关闭前下载。工程需保留原始素材。'
        : '成片已存入「我的作品」，可随时继续精修。') +
      '</small></p>',
    'movie',
  );
  const player = dlg.querySelector('video'), start = $('playMovie');
  player.onplaying = () => { start.hidden = true; };
  const play = () => player.play().catch(() => { start.hidden = false; });
  start.onclick = play;
  play();
}
async function works() {
  if (jobID) return;
  if (!publicDemo) historyList = await api('works');
  show(
    heading(pageEngine || publicDemo ? '我的作品 · 当前页面' : '我的作品') +
      (historyList.length
        ? historyList
            .map(
              (w, i) =>
                '<div class="row"><video style="width:78px;height:60px" preload="metadata" muted src="' +
                movieURL(w) +
                '#t=0.1"></video><span>' +
                esc(w.title) +
                '<br><small>' +
                new Date(w.date).toLocaleDateString() +
                ' · ' +
                total(w) +
                ' 秒</small></span><button onclick="draft=structuredClone(historyList[' +
                i +
                ']);undo=[];lastAction=\'\';finished(draft)">查看</button><button onclick="removeWork(' +
                i +
                ')">' + (publicDemo ? '移出列表' : '删除') + '</button></div>',
            )
            .join('')
        : '<p>这里会保存已合成的影片。使用示例素材，试剪第一条视频。</p><div class="buttons"><button class="primary" onclick="closeBox();demo()">试剪示例</button></div>'),
  );
}
async function removeWork(i) {
  if (publicDemo) {
    historyList.splice(i, 1);
    return works();
  }
  if (confirm('删除这条成片和工程记录？')) {
    await api('remove', { key: historyList[i].key });
    works();
  }
}
library();
mode(0);
const previewName = new URLSearchParams(location.search).get('preview');
const previewTheme = flightThemes.find((theme) => theme.id === previewName);
if (previewName === 'arcade' || previewTheme) {
  document.addEventListener('DOMContentLoaded', () => previewComposition(previewTheme), { once: true });
}
