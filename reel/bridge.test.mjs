import test from 'node:test';
import assert from 'node:assert/strict';
import { toOpenReel } from './bridge.mjs';
import { parsePortableEdit, materializePortableEdit, createPortableEdit } from './openreel-core.mjs';

const movie = {
  id: '1',
  name: '山海.webm',
  size: 12345,
  type: 'video',
  start: 0.5,
  duration: 2,
  sourceDuration: 4,
  sourceWidth: 480,
  sourceHeight: 320,
  hasAudio: false,
  effect: 'fly',
};
const photo = { id: '2', name: '夜色.jpg', size: 256, type: 'image', duration: 1.5, effect: 'spin' };
const project = {
  width: 720,
  height: 1280,
  fps: 25,
  clips: [movie, photo, { ...movie, effect: 'fade' }, { ...movie, effect: 'cut' }],
};

test('OpenReel serializes, parses, relinks and serializes the edit again', () => {
  const doc = toOpenReel(project);
  assert.equal(doc.format, 'openreel-edit');
  assert.equal(doc.version, 3);
  assert.equal(doc.project.media.length, 2);
  assert.equal(doc.project.timeline.duration, 7.5);
  const [main, sub] = doc.project.timeline.tracks;
  assert.deepEqual(
    main.clips.map((c) => c.startTime),
    [0, 2, 3.5, 5.5],
  );
  assert.equal(main.clips[0].inPoint, 0.5);
  assert.equal(main.clips[0].outPoint, 2.5);
  assert.equal(main.clips[0].keyframes.find((k) => k.property === 'position.x').value, -748.8);
  assert.equal(main.clips[1].keyframes[0].value, 160);
  assert.equal(main.clips[2].keyframes[0].property, 'opacity');
  assert.equal(main.clips[3].keyframes.length, 0);
  assert.equal(sub.muted, true);
  assert.equal(sub.clips.length, 3);
  const parsed = parsePortableEdit(JSON.stringify(doc));
  const placeholders = materializePortableEdit(parsed, { id: 'flycut-project', mediaLibrary: { items: [] } });
  assert.deepEqual(placeholders.missing, ['flycut-source-1', 'flycut-source-2']);
  const items = doc.project.media.map((m) => ({ ...m, id: 'other-' + m.id, blob: new Blob([m.name]) }));
  const relinked = materializePortableEdit(parsed, { id: 'flycut-project', mediaLibrary: { items } });
  assert.deepEqual(relinked.missing, []);
  assert.deepEqual(createPortableEdit(relinked.project), doc);
});

test('core rejects source overflow, duplicate IDs and malformed input', () => {
  assert.throws(() => toOpenReel({ ...project, clips: [{ ...movie, start: 3 }] }), /source range/);
  const bad = toOpenReel(project);
  bad.project.timeline.tracks[0].clips[0].id = 'shot-1';
  assert.throws(() => parsePortableEdit(JSON.stringify(bad)), /Duplicate element/);
  assert.throws(() => toOpenReel({ ...project, width: 0 }), /range/);
  assert.throws(() => toOpenReel({ ...project, clips: [] }));
  assert.throws(() => toOpenReel({ ...project, clips: [{ ...movie, effect: 'unknown' }] }));
});

test('tiny clips and image backgrounds never request nonpositive durations', () => {
  for (const fps of [24, 25, 30, 60]) {
    const plan = {
      ...project,
      fps,
      clips: [photo, { ...movie, duration: 1 / fps }, { ...movie, effect: 'spin' }],
    };
    const doc = toOpenReel(plan);
    for (const t of doc.project.timeline.tracks) {
      for (const c of t.clips) {
        assert(c.duration > 0 && c.outPoint > c.inPoint);
        assert(c.keyframes.every((k) => k.time >= 0 && k.time <= c.duration));
      }
    }
  }
});

test('director output can be used directly and never includes server paths', () => {
  const edit = toOpenReel({
    ...project,
    title: '旅行',
    clips: [{ id: '1', duration: 1, start: 2, effect: 'fade' }],
    media: [{ ...movie, path: '/unshared/tmp', sourceWidth: 9000, sourceHeight: 3000 }],
  });
  assert.equal(edit.project.name, '旅行');
  assert.equal(edit.project.media[0].metadata.width, 8192);
  assert.equal(JSON.stringify(edit).includes('/unshared'), false);
  assert.equal(edit.project.timeline.duration, 1);
});

test('zoom and whip use the same intensity and frame boundaries as the renderer', () => {
  const edit = (intensity) => toOpenReel({
    ...project,
    intensity,
    clips: [{ ...movie, effect: 'zoom' }, { ...photo, effect: 'whip' }],
  }).project.timeline.tracks;
  const [main, matte] = edit('bold');
  const [zoom, whip] = main.clips.map((c) => c.keyframes);
  assert.equal(zoom.filter((k) => k.time === 0 && k.property.startsWith('scale.') && k.value > 1).length, 2);
  assert.equal(whip[0].property, 'position.x');
  assert.equal(whip[0].value, project.width);
  assert.equal(whip[1].time, 10 / 25);
  assert.equal(matte.clips.length, 1);
  assert(zoom[0].value > edit('soft')[0].clips[0].keyframes[0].value);
  assert.throws(() => edit('unknown'), /特效强度/);
});
