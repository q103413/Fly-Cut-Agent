#!/usr/bin/env bash
# Run as root on the intended machine. Values from docker inspect are data, never shell source.
set -Eeuo pipefail
umask 077
export LC_ALL=C
ip=@@TARGET_IP@@
base=/opt/flycut-hk
caddy='caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0'
src=$(cd "$(dirname "$0")/.." && pwd)
die() { echo "部署未完成：$*" >&2; exit 1; }
[[ $EUID == 0 ]] || die '需要服务器 root 用户。'
unset DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
export DOCKER_HOST=unix:///var/run/docker.sock
for cmd in docker tar curl sha256sum openssl flock tac sed awk grep sort date stat install; do
  command -v "$cmd" >/dev/null || die "服务器缺少 $cmd"
done
docker info >/dev/null || die '请检查本机 Docker Engine'
[[ $(docker info -f '{{.OSType}}') == linux ]] || die '需要 Linux 容器'
browser=0
scheme=https
port=443
template="$src/ops/Caddyfile.in"
edge_ports=(-p 80:8080/tcp -p 443:8443/tcp)
if [[ -e $src/ops/http-only ]]; then
  [[ ! -f $src/app/flycut ]] || die '远程浏览器渲染需要安全上下文'
  scheme=http
  port=80
  template="$src/ops/Caddyfile.http.in"
  edge_ports=(-p 80:8080/tcp)
fi
demo=0
if [[ -f $src/ops/public-demo ]]; then
  [[ $scheme == http ]] || die '演示包必须使用 HTTP'
  demo=1
  template="$src/ops/Caddyfile.demo.in"
fi
if [[ -f $src/app/flycut ]]; then
  browser=1
  [[ $(docker info -f '{{.Architecture}}') =~ ^(x86_64|amd64)$ ]] || die '浏览器版部署包需要 x86-64 Docker 主机'
  [[ -s /etc/ssl/certs/ca-certificates.crt ]] || die '缺少系统 CA 证书包'
fi
[[ ! -L $base ]] || die '安装位置不能是符号链接'
if [[ -e "$base" ]]; then
  [[ -f $base/.flycut-installation && $(stat -c %u "$base") == 0 ]] || die "$base 已存在且非本脚本管理"
else
  install -d -m 700 "$base"; touch "$base/.flycut-installation"
fi
cd "$base"
exec 9>"$base/deploy.lock"
flock -n 9 || die '已有部署正在执行'
[[ ! -e pending ]] || die '上次部署中断，请先运行 Rollback-Windows.cmd 恢复'
rid=$(date -u +%Y%m%dT%H%M%S)-$(openssl rand -hex 4)
state=$base/releases/$rid
mkdir -p "$state"
install -m 700 "$src/ops/restore.sh" "$base/rollback.sh"
[[ ! -s active ]] || cp active "$state/previous"
cd "$state"
newapp="fc-app-$rid"; newedge="fc-edge-$rid"; net="fc-net-$rid"
tag="flycut-hk:$rid"
switching=0
on_exit() {
  local rc=$?
  trap - EXIT INT HUP TERM
  if ((rc != 0)); then
    set +e
    if ((switching)); then
      echo '新服务未通过切换检查，正在尝试恢复原服务。' >&2
      bash "$base/rollback.sh" --from-trap || echo '请执行 Rollback-Windows.cmd 检查并继续恢复。' >&2
    else
      if [[ $(docker inspect -f '{{index .Config.Labels "io.flycut.hk.release"}}' "$newapp" 2>/dev/null) == "$rid" ]]; then
        docker stop -t 60 "$newapp" >/dev/null 2>&1
      fi
      echo '未进入切换阶段，旧服务未被此脚本停止。' >&2
    fi
  fi
  exit "$rc"
}
trap on_exit EXIT
trap 'exit 130' HUP INT TERM
echo "[1/6] 检查 $ip 和 Docker 服务，记录位置 $state"
df -h "$base"
docker ps -a --no-trunc --format '{{.ID}} {{.Names}} {{.Image}} {{.Status}} {{.Ports}}' >before.txt
if command -v ss >/dev/null;then
  ss -H -ltnp '( sport = :80 or sport = :443 )' >listeners.txt
elif command -v netstat >/dev/null;then
  netstat -lntp | awk '$4 ~ /:(80|443)$/ {print $0}' >listeners.txt
else
  echo '没有 ss 或 netstat，将通过 Docker 核对端口，切换失败时回滚。' >listeners.txt
fi
echo '当前正在运行的容器'
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}'
echo '现有 80 和 443 的监听情况'
cat listeners.txt
declare -A ids=() projects=() policies=() auto=() selected=() swarm=() ports=()
declare -a others=()
old=''
if [[ -s previous ]]; then old=$(cat previous); fi
docker ps --no-trunc --filter status=running --format '{{.ID}}' >running.ids
while IFS= read -r id; do
  [[ $id =~ ^[0-9a-f]{64}$ ]] || die '容器 ID 无效'
  meta=$(docker inspect -f '{{.Name}}|{{with index .Config.Labels "com.docker.compose.project"}}{{.}}{{end}}|{{.HostConfig.RestartPolicy.Name}}|{{.HostConfig.AutoRemove}}|{{with index .Config.Labels "com.docker.swarm.service.id"}}{{.}}{{end}}|{{with index .Config.Labels "io.flycut.hk.release"}}{{.}}{{end}}|{{range $k, $v := .NetworkSettings.Ports}}{{range $v}}{{.HostPort}} {{end}}{{end}}' "$id")
  IFS='|' read -r name project policy remove cluster release published <<<"$meta"
  name=${name#/}
  [[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || die '存在无法识别的容器名称'
  ids[$name]=$id; projects[$name]=$project; policies[$name]=$policy; auto[$name]=$remove; swarm[$name]=$cluster; ports[$name]=$published
  if [[ -f $src/ops/take-over-nginx && $name == nginx && " $published " =~ [[:space:]](80|443)[[:space:]] ]]; then
    selected[$name]=1
  elif [[ $name =~ ^ai-studio-(frontend|api|redis|mysql)$ || $project == ai-studio || $project == ai-studio-saas || ( -n $old && $release == "$old" ) ]]; then
    selected[$name]=1
  else
    others+=("$name")
  fi
done < running.ids
printf '计划停用的容器：%s\n' "${!selected[*]}"
if ((${#others[@]})); then
  echo '以下服务归属不确定。请按名称选择需要一并停用的容器，特别注意占用 80/443 的网关。'
  for name in "${others[@]}"; do printf '  %s  项目 %s  发布端口 %s\n' "$name" "${projects[$name]:--}" "${ports[$name]:--}"; done
  printf '输入要停的其他容器名，空格分隔；直接回车保留未识别的容器：'
  IFS= read -r line || die '未收到选择'
  read -r -a extra <<<"$line"
  for name in "${extra[@]}"; do
    [[ $name =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]] || die '容器名称格式错误'
    [[ -v ids[$name] ]] || die "不存在运行中的容器 $name"
    selected[$name]=1
  done
fi
for name in "${!ids[@]}"; do
  if [[ ! -v selected[$name] && " ${ports[$name]} " =~ [[:space:]](80|443)[[:space:]] ]]; then
    die "$name 仍占用网站端口。请先核实它是否是需要停用的网关，未改动其他服务。"
  fi
done
: >order
for name in "${!selected[@]}"; do
  [[ ${auto[$name]} == false && -z ${swarm[$name]} ]] || die "$name 是自动删除或 Swarm 容器，不能用普通停止命令保留实例"
  n=${name,,}
  case "$n" in
    *frontend*|*proxy*|*nginx*|*caddy*|*traefik*|fc-edge-*) rank=10 ;;
    *mysql*|*redis*|*postgres*|*mariadb*|*mongo*|*-db|db) rank=90 ;;
    *) rank=30 ;;
  esac
  printf '%s %s\n' "$rank" "$name" >>order
done
sort -n -o order order
# An existing OS web server may serve other domains. Do not silently disable it.
host=''
if command -v systemctl >/dev/null; then
  for svc in nginx apache2 httpd openresty caddy; do
    if grep -qE "(\"$svc\"|/$svc([[:space:]]|$))" listeners.txt && systemctl is-active --quiet "$svc"; then
      printf '系统服务 %s 占用网站端口。若允许停用它及其承载的站点，输入 %s；否则直接回车取消：' "$svc" "$svc"
      IFS= read -r choice || die '未收到系统服务选择'
      [[ "$choice" == "$svc" && -z $host ]] || die '未改动系统网站'
      host=$svc
      enabled=$(systemctl is-enabled "$host" 2>/dev/null || :)
      [[ $enabled =~ ^(enabled|disabled|static)$ ]] || die '该系统服务自启状态无法安全恢复'
    fi
  done
fi
if ((browser)); then
  echo '[2/6] 从本次上传的 Go 与 Caddy 程序构建镜像。旧站仍在运行。'
  caddy="flycut-edge:$rid"
  for context in edge app; do
    install -m 644 /etc/ssl/certs/ca-certificates.crt "$src/$context/ca-certificates.crt"
  done
  docker build --network none --label "io.flycut.hk.release=$rid" -t "$caddy" "$src/edge"
  docker build --network none --label "io.flycut.hk.release=$rid" -t "$tag" "$src/app"
  echo '[3/6] 检查浏览器工作台、模型配置和 Go 服务。'
  docker run --rm --network none --no-healthcheck --read-only --cap-drop ALL --security-opt no-new-privileges:true "$tag" verify
  data=browser
  access=ro
  probe=(/flycut container health)
else
  echo '[2/6] 拉取指定版本网关并构建 FlyCut。旧站仍在运行。'
  docker image inspect "$caddy" >/dev/null 2>&1 || docker pull "$caddy"
  docker build --label "io.flycut.hk.release=$rid" -t "$tag" "$src/app"
  echo '[3/6] 使用隔离的临时目录测试上传、模拟模型接口、参考剪辑、MP4 和工程导出'
  docker run --rm --network none --no-healthcheck --init --read-only --tmpfs /tmp:rw,nosuid,nodev,size=256m,mode=1777 --cap-drop ALL --security-opt no-new-privileges:true --pids-limit 256 "$tag" node --test --test-concurrency=1 tests/commands.test.mjs tests/full.test.mjs tests/model.test.mjs style/analyze.test.mjs render/render.test.mjs reel/bridge.test.mjs
  data=store
  if ((demo)); then data=demo; fi
  access=rw
  probe=(node health.mjs)
fi
for sub in "$data" certificates; do
  [[ ! -L $base/$sub ]] || die '数据目录异常'
  if [[ ! -d $base/$sub ]]; then install -d -o 1000 -g 1000 -m 700 "$base/$sub"; fi
done
if ((browser)); then
  if [[ ! -e $base/browser/models.json ]]; then
    install -o 1000 -g 1000 -m 600 "$src/ops/models.example.json" "$base/browser/models.json"
  fi
  [[ -f $base/browser/models.json && ! -L $base/browser/models.json ]] || die '模型配置路径异常'
fi
# Keep site credentials separate from SSH. Neither goes into the image or a docker environment variable.
openssl rand -hex 32 >internal.key
chmod 444 internal.key
edgecmd=(docker run --rm --network none --entrypoint /usr/bin/caddy)
if ((browser)); then
  for path in /tmp /data /config; do
    edgecmd+=(--tmpfs "$path:rw,nosuid,nodev,size=16m,mode=1777")
  done
fi
hash=''
if ((!demo)); then
  openssl rand -hex 24 >web-password
  chmod 600 web-password
  hash=$(tr -d '\r\n' <web-password | "${edgecmd[@]}" -i "$caddy" hash-password)
  [[ $hash == \$2* ]] || die '无法生成站点密码摘要'
fi
token=$(<internal.key)
while IFS= read -r line || [[ -n $line ]]; do
  line=${line//@@HASH@@/$hash}
  line=${line//@@TOKEN@@/$token}
  printf '%s\n' "$line"
done <"$template" >Caddyfile
chmod 444 Caddyfile
"${edgecmd[@]}" -v "$state/Caddyfile:/etc/caddy/Caddyfile:ro,z" "$caddy" validate --config /etc/caddy/Caddyfile --adapter caddyfile
docker network create --driver bridge --label "io.flycut.hk.release=$rid" "$net" >/dev/null
common=(--label "io.flycut.hk.release=$rid" --network "$net" --restart unless-stopped --security-opt no-new-privileges:true --cap-drop ALL --read-only --tmpfs '/tmp:rw,nosuid,nodev,size=128m,mode=1777' --log-driver local --log-opt max-size=10m --log-opt max-file=3 --pids-limit 256)
limits=()
if ((demo)); then
  config="$base/demo-models"
  [[ ! -L $config ]] || die '公开模型配置目录异常'
  install -d -o 1000 -g 1000 -m 700 "$config"
  limits+=(-e FLYCUT_DEMO_CONFIG=/run/flycut-models -v "$config:/run/flycut-models:ro,z")
fi
if [[ -n ${FLYCUT_CPUS:-} ]]; then limits+=(--cpus="$FLYCUT_CPUS"); fi
if [[ -n ${FLYCUT_MEMORY:-} ]]; then limits+=(--memory="$FLYCUT_MEMORY"); fi
docker run -d --init "${common[@]}" "${limits[@]}" --name "$newapp" --network-alias flycut-backend \
  -e FLYCUT_PUBLIC_DEMO="$demo" -e FLYCUT_DOCKER=1 -e FLYCUT_GATEWAY_SCHEME="$scheme" -e FLYCUT_GATEWAY_HOST="$ip" -e FLYCUT_GATEWAY_KEY=/opt/app/gateway.key \
  -v "$state/internal.key:/opt/app/gateway.key:ro,z" -v "$base/$data:/data:$access,z" "$tag" >newapp.id
ok=0
for n in {1..18}; do
  if docker exec "$newapp" "${probe[@]}" >/dev/null 2>&1; then ok=1;break;fi
  sleep 2
done
if (( !ok )); then docker logs --tail 15 "$newapp"; die '新应用未通过检查'; fi
echo '[4/6] 新应用预检通过，保存恢复清单，开始切换。'
: >changed.tsv
printf '%s\n' "$rid" >"$base/.pending.tmp"; mv -f "$base/.pending.tmp" "$base/pending"
switching=1
if [[ -n $host ]]; then
  printf '%s %s\n' "$host" "$enabled" >host-unit
  if [[ "$enabled" == enabled ]]; then systemctl disable "$host";fi
  systemctl stop "$host"
fi
while read -r rank name;do
  id=${ids[$name]}
  [[ $(docker inspect -f '{{.State.Status}}' "$id") == running ]] || die "$name 的运行状态变化，取消切换"
  printf '%s\t%s\t%s\n' "$id" "$name" "${policies[$name]}" >>changed.tsv
  if [[ ${policies[$name]} == always ]];then docker update --restart=unless-stopped "$id" >/dev/null;fi
  echo "正在正常停止 $name，保留容器和卷"
  docker stop -t -1 "$id" >/dev/null
done <order
echo "[5/6] 启动 $scheme 网关，使用端口 $port。"
edge_data=(-v "$base/certificates:/data:rw,z")
if [[ $scheme == http ]]; then edge_data=(--tmpfs /data:rw,nosuid,nodev,size=16m,mode=1777); fi
docker run -d "${common[@]}" --name "$newedge" --user 1000:1000 \
  -v "$state/Caddyfile:/etc/caddy/Caddyfile:ro,z" "${edge_data[@]}" \
  --tmpfs /config:rw,nosuid,nodev,size=16m,mode=1777 \
  "${edge_ports[@]}" --entrypoint /usr/bin/caddy "$caddy" run --config /etc/caddy/Caddyfile --adapter caddyfile >newedge.id
echo '[6/6] 检查网关、访问权限与 FlyCut 工作台。'
site="$scheme://$ip"
probe_site=(curl --noproxy '*' --connect-timeout 3 --max-time 5 --connect-to "$ip:$port:127.0.0.1:$port" -s)
web_get() {
  if ((demo)); then "${probe_site[@]}" -f "$site$1"; return; fi
  printf 'user = "flycut:%s"\n' "$(<web-password)" | "${probe_site[@]}" -f -K - "$site$1"
}
check_site() {
  if ((demo)); then
    web_get /healthz | grep -F '"publicDemo":true' >/dev/null &&
      web_get / | grep -F 'data-demo="true"' >/dev/null
  elif ((browser)); then
    web_get /api/models | grep '^\[' >/dev/null &&
      web_get / | grep -F 'data-gateway="true"' >/dev/null
  else
    web_get /healthz | grep -F '"revision":"hk1"' >/dev/null &&
      web_get / | grep -F 'FlyCut' >/dev/null
  fi
}
expected=401
if ((demo)); then expected=200; fi
pass=0; deadline=$((SECONDS+180))
while ((SECONDS < deadline)); do
  if [[ $scheme == http || $(curl --noproxy '*' --max-time 4 -so /dev/null -w '%{http_code}:%{redirect_url}' -H "Host: $ip" http://127.0.0.1/ || :) == "308:https://$ip/" ]] &&
     [[ $("${probe_site[@]}" -o /dev/null -w '%{http_code}' "$site/" || :) == "$expected" ]] &&
     check_site; then pass=1;break;fi
  sleep 3
done
if (( !pass )); then
  docker logs --tail 20 "$newedge" >&2 || :
  die "$scheme 验证失败。请检查端口 $port 和网关日志。"
fi
docker ps --format '{{.Names}} {{.Status}} {{.Ports}}' >after.txt
cp "$base/pending" "$base/.active.tmp"; mv -f "$base/.active.tmp" "$base/active"
rm -f "$base/pending";switching=0
if ((demo)); then
  echo "免登录演示已上线 $site/"
else
  printf '\n香港服务器已通过站内检查。\n%s/\n用户名: flycut\n网站独立密码: %s\n' "$site" "$(<web-password)"
  echo "请妥善保存。仅 root 可在 $state/web-password 再次查看。"
fi
echo "变更清单 $state/changed.tsv。如需恢复，请运行 Rollback-Windows.cmd。"
