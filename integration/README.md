# LinkeAI 智能体接入

在主站现有的「智能体 → 视频」分类中增加「AI 剪辑」。FlyCut 只占用右侧内容区，主站继续管理导航、账号和菜单的选中状态。

## 静态部署

1. 在 FlyCut 根目录执行 `npm run build:browser`，产物在 `dist/LinkeAI/`。使用已生成的压缩包时直接解压。
2. 将包内的 `flycut` 目录原样放入主站的静态资源目录。确认同源路径 `/flycut/index.html` 返回剪辑页，`/flycut/flycut-panel.mjs` 返回 JavaScript，避免被主站单页路由重写。静态目录也可以改名，模块和资源需放在一起。
3. 将模块的 `flycutAgent` 字段映射到主站菜单注册表。推荐在「爆款复刻」「故事转视频」旁增加入口。若菜单只支持填写内嵌网页地址，使用 `/flycut/index.html`。
4. 右侧放一个与内容区等高的空容器，推荐 `width:100%;height:100%;min-width:0;min-height:0`。由框内页面处理滚动。主站容器不必重复添加内边距或限制内容宽度。

```js
// 在主站按需加载这个静态 ES 模块。容器由主站创建并保持挂载。
const { flycutAgent, mountFlyCut } = await import('/flycut/flycut-panel.mjs');
const panel = mountFlyCut(document.querySelector('#flycut-pane'));

// 主站的菜单切换回调中调用
function onAgentChange(id) {
  if (id === flycutAgent.id) panel.show();
  else panel.hide();
}
```

切换到其他智能体时调用 `panel.hide()` 会暂停播放器、试听和语音输入。重新选中时调用 `panel.show()`。切换时移除容器会丢失浏览器内的素材和工程。确认用户已下载成片后，可在离开工作台时调用 `panel.destroy()`。

## 功能范围

- 推荐新版 Chrome / Edge。在浏览器支持 WebCodecs 的安全上下文或本机回环地址运行。主站需允许同源框架，剪辑页面需要执行包内脚本并读取 blob 和 data 资源。请沿用站点的安全策略，按目录配置。
- 本包默认使用内置剪辑，示例、音乐和识别模型都随页面提供。可在当前页另配第三方剪辑模型，接口需支持浏览器跨域。主站账号、余额、平台密钥、云端作品和付费素材生成均未自动接通。勿将密钥或会话参数写入静态文件或网址。
- 如需本地 FFmpeg 和 AI 素材生成，使用 FlyCut 的 Node 服务。将独立服务部署到子目录时，反向代理须剥离路径前缀，并将页面、资源和接口一起转发。请勿直接公开本地管理接口。
- 验收时选「试剪示例 → 一键 AI 剪辑」，切换智能体再返回，检查素材仍在。确认合成后检查成片播放和下载。浏览器版作品只保留到当前页面关闭或刷新。
