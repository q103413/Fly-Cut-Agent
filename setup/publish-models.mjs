// Administrator-only CLI. No secret in command arguments, web requests or temporary local files.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { isIPv4 } from 'node:net';
import { pathToFileURL } from 'node:url';
import { createModels } from '../model.mjs';

export function makePublication(saved, numbers, dailyLimit) {
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 10000)
    throw Error('全站每日调用上限须为 1 至 10000 的整数。');
  const profiles = [...new Set(numbers)].map((n) => {
    if (!Number.isInteger(n) || n < 1 || n > saved.length) throw Error('模型编号不在列表内。');
    const { label, baseUrl, model, apiKey, protocol = 'chat' } = saved[n - 1];
    if (!baseUrl.startsWith('https://')) throw Error('仅可发布使用 HTTPS 的服务商接口。');
    return { id: randomUUID(), label: label || model, baseUrl, model, apiKey, protocol };
  });
  if (new Set(profiles.map((p) => p.label)).size !== profiles.length)
    throw Error('请为不同模型设置不同的显示名称，方便访客区分。');
  return { dailyLimit, profiles };
}

export function installCommand(hash) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('校验值无效');
  return `set -eu
umask 077
cd /opt/flycut-hk
test -s active && test ! -e pending || exit 2
app="fc-app-$(cat active)"
test "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/run/flycut-models"}}{{.Source}}{{end}}{{end}}' "$app")" = /opt/flycut-hk/demo-models
cd demo-models
stage=$(mktemp .publish.XXXXXXXX)
trap 'rm -f "$stage"' EXIT
cat >"$stage"
echo "${hash}  $stage" | sha256sum --check --status -
chown 1000:1000 "$stage"
chmod 600 "$stage"
mv -f "$stage" models.json`;
}

async function main() {
  const data = resolve(process.env.FLYCUT_DATA || join(homedir(), '.flycut-local'));
  const file = join(data, 'config', 'models.json');
  const profiles = await createModels(data).profiles();
  const ui = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (q) => (await ui.question(q)).trim();
  let host, publication;
  try {
    console.log('FlyCut 公开站模型管理\n仅发布选中项。新名单会替换上次发布的名单，任何访客都能使用这些模型。');
    profiles.forEach((p, i) => console.log(i + 1, p.label || p.model, p.model, new URL(p.baseUrl).host));
    if (!profiles.length) console.log('尚未保存模型。请先在本地工作台的「模型设置」添加并测试。');
    const selection = await ask('输入序号，用空格或逗号分隔。输入 0 撤回全部，回车退出 > ');
    if (!selection) return;
    const numbers = selection === '0' ? [] : selection.split(/[，,\s]+/).map(Number);
    const limit = numbers.length ? Number((await ask('全站每日调用上限，默认 30 次，按 UTC 日期重置 > ')) || 30) : 30;
    let selected = [];
    if (numbers.length) {
      const saved = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')).profiles;
      selected = profiles.map((p) => {
        const stored = saved.find((item) => item.id === p.id);
        if (!stored || stored.baseUrl !== p.baseUrl || stored.model !== p.model ||
            (stored.protocol || 'chat') !== p.protocol || (stored.label || '') !== p.label)
          throw Error('配置已变更，请在工作台重新保存后再发布。');
        return { ...p, apiKey: stored.apiKey };
      });
    }
    publication = makePublication(selected, numbers, limit);
    host = await ask('已核实 SSH 主机指纹的演示站 IPv4 地址 > ');
    if (!isIPv4(host)) throw Error('服务器 IPv4 地址无效。');
    const names = publication.profiles.map((p) => p.label).join('、');
    console.log(host, names ? '发布 ' + names + '，每日共享 ' + limit + ' 次。费用由服务商账户承担。' : '撤回全部模型。');
    if (await ask('输入 YES 继续，其余输入取消 > ') !== 'YES') return;
  } finally {
    ui.close();
  }
  const buffer = Buffer.from(JSON.stringify(publication));
  const hash = createHash('sha256').update(buffer).digest('hex');
  const child = spawn('ssh', ['-T', '-o', 'StrictHostKeyChecking=yes', 'root@' + host, installCommand(hash)],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((accept, reject) => {
    child.once('error', reject);
    child.stdin.on('error', reject);
    child.once('close', (code) => code === 0 ? accept() : reject(Error('SSH 未完成，请核对主机和版本。')));
  });
  child.stdin.end(buffer);
  await done;
  console.log('名单已更新。刷新演示站即可，无需重启。');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main().catch(() => {
    console.error('发布未完成。请检查模型配置、序号、调用上限、SSH 主机指纹及演示站版本。');
    process.exitCode = 1;
  });
