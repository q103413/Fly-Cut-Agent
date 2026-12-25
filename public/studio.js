'use strict';

// Hiding an iframe with CSS does not trigger the browser's visibilitychange event.
function studioHidden() {
  return document.hidden || !!window.frameElement?.hidden;
}
document.addEventListener('flycutvisibilitychange', () => {
  if (!studioHidden()) return;
  soundDesk.stop();
  for (const video of document.querySelectorAll('#styles video, #refview, dialog.movie video, audio')) video.pause();
});

function revealSources() {
  $('sources').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
$('heroImport').onclick = () => {
  mode(1);
  $('looks').scrollIntoView({ block: 'start', behavior: 'smooth' });
};
$('heroUpload').onclick = () => {
  mode(2);
  $('looks').scrollIntoView({ block: 'start' });
  if (!ref && !sameCut.template() && !loading) $('reference').click();
};

// History belongs to the current runtime. Only request video metadata for the visible shelf.
function workCards(container, items, full = false) {
  container.replaceChildren();
  if (!items.length) {
    const empty = $('emptyProjects').content.cloneNode(true);
    empty.querySelector('button').onclick = () => {
      closeBox();
      $('looks').scrollIntoView({ block: 'start' });
    };
    container.append(empty);
    return;
  }
  items.forEach((work, i) => {
    const card = document.createElement('article');
    card.innerHTML = '<button type="button" class="work-open">' +
      '<video preload="metadata" muted playsinline></video>' + icon('play', 18) +
      '<strong></strong><small></small></button>';
    card.querySelector('video').src = movieURL(work) + '#t=0.1';
    card.querySelector('strong').textContent = work.title;
    card.querySelector('small').textContent = new Date(work.date).toLocaleDateString() + ' · ' +
      work.clips.length + ' 镜头 · ' + total(work) + ' 秒';
    card.querySelector('button').onclick = () => {
      draft = structuredClone(work);
      undo = [];
      lastAction = '';
      finished(draft);
    };
    if (full) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'work-remove';
      remove.textContent = publicDemo ? '移出列表' : '删除';
      remove.onclick = () => removeWork(i);
      card.append(remove);
    }
    container.append(card);
  });
}
async function refreshShelf() {
  const row = $('recentProjects');
  try {
    const items = publicDemo ? historyList : await api('works');
    workCards(row, items.slice(0, 4));
  } catch {
    row.textContent = '暂时无法加载作品，请点击「查看全部」重试。';
  }
}
refreshShelf();
