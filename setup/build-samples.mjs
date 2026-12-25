// Rebuild the additional silent demo reels and their posters from the original studio images.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hits } from '../core/catalog.mjs';

const cwd = fileURLToPath(new URL('../public/', import.meta.url));
const run = args => execFileSync(process.env.FFMPEG_PATH || 'ffmpeg',
  ['-loglevel', 'error', '-y', ...args], { cwd, windowsHide: true, stdio: 'inherit' });
for (const [index, item] of hits.entries()) {
  if (!item.sequence) continue;
  const inputs = item.sequence.flatMap(n => ['-i', n + '.jpg']);
  const cuts = item.frames.map((length, i) => {
    const progress = '(on/' + (length - 1) + ')';
    const detail = item.sequence.indexOf(item.sequence[i]) < i && i !== item.sequence.length - 1;
    const from = detail ? 1.32 : i % 2 ? 1.14 : 1;
    const zoom = from + (i % 2 ? '-0.12*' : '+0.11*') + progress;
    const pan = i % 3 === 1 ? '0.35+0.30*' + progress : '0.5';
    return '[' + i + ':v]scale=2400:1600:flags=lanczos,setsar=1,format=yuv444p,' +
      "zoompan=z='" + zoom + "':x='(iw-iw/zoom)*(" + pan + ")':y='(ih-ih/zoom)*0.5':" +
      'd=' + length + ':s=480x320:fps=25,setsar=1,format=yuv420p[v' + i + ']';
  });
  const video = 'r' + index + '.webm';
  const graph = cuts.join(';') + ';' + cuts.map((_, i) => '[v' + i + ']').join('') + 'concat=n=' + cuts.length + ':v=1:a=0[out]';
  run([...inputs, '-filter_complex', graph, '-map', '[out]', '-an', '-c:v', 'libvpx-vp9',
    '-row-mt', '1', '-threads', '4', '-speed', '4', '-crf', '32', '-b:v', '0', video]);
  run(['-i', video, '-frames:v', '1', '-vf', 'scale=500:330', '-q:v', '2', item.cover + '.jpg']);
  console.log(video, item.name, item.seconds);
}
