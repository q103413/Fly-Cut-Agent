import { join } from 'node:path';
import { homedir } from 'node:os';
import { access } from 'node:fs/promises';
import { spawn } from 'node:child_process';

export async function recognize(body, getMedia, progress, signal) {
  const m = await getMedia(body.id);
  if (m.type !== 'video' || !m.hasAudio) throw Error('当前镜头没有原声，请选择带语音的视频。');
  const home = process.env.FLYCUT_SPEECH_DIR || join(homedir(),'.flycut-local','speech');
  const python = join(home,'venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const model = join(home,'small');
  try { await access(python); await access(join(model,'model.bin')); }
  catch { throw Error('本机未安装语音引擎，请先运行 python setup/install-speech.py。'); }
  progress(.1, '提取原片语音');
  const lang = ['zh','en','auto'].includes(body.language) ? body.language : 'zh';
  const options={windowsHide:true,signal,stdio:['pipe','pipe','ignore']};
  const decoder=spawn(process.env.FFMPEG_PATH||'ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file',
    '-i',m.path,'-map','0:a:0','-t','600','-af','aresample=16000:async=1:first_pts=0','-ac','1','-f','f32le','pipe:1'],options);
  const worker=spawn(python,['-X','utf8',join(import.meta.dirname,'transcribe.py'),model,lang],options);
  const complete=proc=>new Promise((resolve,reject)=>{
    proc.once('error',reject);
    proc.once('close',code=>code===0?resolve():reject(Error('本地语音识别失败，请检查语音环境或原片音轨。')));
  });
  let result='';
  worker.stdout.setEncoding('utf8');
  worker.stdout.on('data',chunk=>{result+=chunk;});
  worker.stdin.on('error',()=>{});
  decoder.stdout.pipe(worker.stdin);
  decoder.stdout.once('end',()=>progress(.4,'识别人声与停顿'));
  try {
    await Promise.all([complete(worker),complete(decoder)]);
    signal.throwIfAborted();
    return JSON.parse(result);
  } finally {
    if (decoder.exitCode===null) decoder.kill();
    if (worker.exitCode===null) worker.kill();
  }
}
