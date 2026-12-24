// Developer-only import helper. Node 24. The generated module runs on older Node and modern browsers.
import {readFileSync, writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';

const file = 'packages/agentcut/src/studio/reference-measure.ts';
const revision = 'd75d6c2a777d2845322a2967bab977eeab6e1eca';
const text = readFileSync((process.argv[2] || '../../upstream/Agentcut-main') + '/' + file, 'utf8');
function excerpt(begin, end) {
  const a = text.indexOf(begin), b = text.indexOf(end, a + 1);
  if (a < 0 || b < 0) throw new Error('Source changed. Review the upstream diff before vendoring.');
  return text.slice(a,b);
}
const source = [
  excerpt('/** Thumbnails are', '/** Stream raw frames'),
  excerpt('/** Signatures of raw', 'export async function readSignatures'),
  excerpt('export interface MeasuredCut', '// ---------------------------------------------------------------------------')
].join('\n');
const header = [
  '// Vendored Agentcut Style Spy measurements. MIT, Copyright (c) 2026 Vlad. See LICENSE.Agentcut.',
  '// https://github.com/deifos/Agentcut/blob/' + revision + '/' + file,
  '// Extracted and type-stripped by import-agentcut.mjs. Keep the upstream algorithm intact.'
].join('\n');
writeFileSync(new URL('measure.mjs', import.meta.url), header + '\n' +
  stripTypeScriptTypes(source).split('\n').map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n');
