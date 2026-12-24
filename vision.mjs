// MobileNet v1 feature extractor. The pooled activation vector represents one frame.
import * as tf from '@tensorflow/tfjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
let net;
export async function load(dir) {
  if (net) return;
  const { modelTopology, weightsManifest } = JSON.parse(readFileSync(join(dir, 'model.json')));
  const w = readFileSync(join(dir, 'weights.bin'));
  await tf.setBackend('cpu');
  await tf.ready();
  const m = await tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology,
      weightSpecs: weightsManifest[0].weights,
      weightData: w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength),
    }),
  );
  net = tf.model({ inputs: m.inputs, outputs: m.getLayer('global_average_pooling2d_1').output });
}
export function embed(bytes) {
  const v = tf.tidy(() =>
    net.predict(tf.tensor4d(new Uint8Array(bytes), [1, 224, 224, 3]).div(127.5).sub(1)).dataSync(),
  );
  const n = Math.hypot(...v) || 1;
  return Array.from(v, (x) => x / n);
}
