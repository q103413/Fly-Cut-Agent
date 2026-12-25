// Load this ES module directly from the site's public /flycut/ directory.
export const flycutAgent = Object.freeze({
  id: 'flycut',
  name: 'AI 剪辑',
  category: '视频',
  description: '上传素材，按场景、热门爆款或参考视频剪出短片',
  cover: new URL('./studio.jpg', import.meta.url).href,
  url: new URL('./index.html', import.meta.url).href,
});

export function mountFlyCut(container) {
  const frame = document.createElement('iframe');
  frame.title = flycutAgent.name;
  frame.src = flycutAgent.url;
  frame.allowFullscreen = true;
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;background:#0b0b0e';
  container.append(frame);

  // Leave the browsing context mounted so File objects and unfinished cuts survive a switch.
  function setActive(active) {
    frame.hidden = !active;
    frame.style.display = active ? 'block' : 'none';
    frame.contentDocument?.dispatchEvent(new Event('flycutvisibilitychange'));
  }
  return {
    frame,
    show() { setActive(true); },
    hide() { setActive(false); },
    destroy() {
      setActive(false);
      frame.remove();
    },
  };
}
