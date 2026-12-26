// Produces a self-contained, classic-script HTML document that also works via file://.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { covers, hits, posts, music } from '../core/catalog.mjs';
import { system } from '../core/protocol.mjs';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const text = (path) => readFile(path, 'utf8');
const encoded = async (path) => (await readFile(path)).toString('base64');
const data = {
  topology: JSON.parse(await text('models/model.json')),
  weights: await encoded('models/weights.bin'),
  examples: {},
  music: {},
};
for (const key of Object.keys(music)) data.music[key] = await encoded('public/bgm-' + key + '.mp3');
for (const [count, ext] of [
  [covers.length, '.jpg'],
  [hits.length, '.webm'],
]) {
  for (let n = 0; n < count; n++) {
    const name = (ext === '.jpg' ? '' : 'r') + n + ext;
    data.examples[name] = await encoded('public/' + name);
  }
}
for (const key of Object.keys(posts)) {
  if (key !== 'none') data.examples['fx-' + key + '.jpg'] = await encoded('public/fx-' + key + '.jpg');
}
const bundle = await build({
  entryPoints: ['browser/main.mjs'],
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  minify: true,
  legalComments: 'eof',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
  supported: { 'inline-script': false },
});
const notices = [
  'FlyCut includes Mediabunny 1.66.8 (MPL 2.0). Unmodified source: https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz',
  'AAC fallback: @mediabunny/aac-encoder 1.66.8. Sources and rebuild instructions: https://registry.npmjs.org/@mediabunny/aac-encoder/-/aac-encoder-1.66.8.tgz',
  ...(await Promise.all(
    [
      'node_modules/@mediabunny/aac-encoder/licenses/ffmpeg/COPYING.LGPLv2.1',
      'node_modules/@mediabunny/aac-encoder/licenses/ffmpeg/LICENSE.md',
      'node_modules/@mediabunny/aac-encoder/README.md',
      'node_modules/mediabunny/LICENSE',
      'vendor/Apache-2.0.txt',
      'reel/OPENREEL-LICENSE',
      'style/LICENSE.Agentcut',
    ].map(text),
  )),
];
const css = (await text('public/style.css')) + '\n' + (await text('public/studio.css')) + '\n' + (await text('public/workspace.css')) + '\n' + (await text('browser/browser.css'));
const scripts = [
  bundle.outputFiles[0].text,
  ...(await Promise.all(['commands', 'blast', 'arcade', 'flight-effects', 'composition', 'magnetic', 'planning', 'sound', 'references', 'project', 'transcript', 'speech-edit', 'workspace', 'app', 'models', 'dialogue', 'studio', 'home'].map((name) => text('public/' + name + '.js')))),
];
const emblem = 'data:image/svg+xml;base64,' + await encoded('public/flycut.svg');
const studio = 'data:image/jpeg;base64,' + await encoded('public/studio.jpg');
const html = (await text('public/index.html'))
  .replaceAll('"flycut.svg"', '"' + emblem + '"')
  .replace('    <link rel="stylesheet" href="studio.css" />', '')
  .replace('    <link rel="stylesheet" href="workspace.css" />', '')
  .replace('"studio.jpg"', '"' + studio + '"')
  .replace(
    '<link rel="stylesheet" href="style.css" />',
    () => '<style>' + css + '</style>',
  )
  .replace('<body data-hosted="false">', '<body data-hosted="false" data-gateway="false">')
  .replace(/    <script src="commands\.js"[\s\S]*?<\/body>/, () => {
    const doc =
      '<script type="application/json" id="flycut-data">' +
      JSON.stringify(data).replaceAll('<', '\\u003c') +
      '</script>';
    const source = scripts
      .map((s) => '<script>' + s.replace(/<\/script/gi, '<\\/script') + '</script>')
      .join('\n');
    return (
      '<noscript>剪辑需要启用 JavaScript。请在浏览器打开此文件。</noscript>' +
      doc +
      '\n' +
      source +
      '\n<script type="application/json" id="notices">' +
      JSON.stringify(notices).replaceAll('<', '\\u003c') +
      '</script></body>'
    );
  });
if (/<script[^>]+src=|<link[^>]+stylesheet/.test(html)) throw Error('Unexpected external dependency');
await mkdir('dist', { recursive: true });
await mkdir('gateway/embed', { recursive: true });
await writeFile('dist/FlyCut.html', html);
const panel = 'dist/LinkeAI/flycut';
await mkdir(panel, { recursive: true });
await Promise.all([
  copyFile('dist/FlyCut.html', panel + '/index.html'),
  copyFile('integration/flycut-panel.mjs', panel + '/flycut-panel.mjs'),
  copyFile('public/studio.jpg', panel + '/studio.jpg'),
  copyFile('integration/README.md', 'dist/LinkeAI/README.md'),
]);
await writeFile('gateway/embed/index.html', html.replace('data-gateway="false"', 'data-gateway="true"'));
await writeFile('gateway/embed/instructions.txt', system);
console.log('Standalone HTML built:', Buffer.byteLength(html), 'bytes');
