#!/usr/bin/env bash
# Restore just the recorded switch, never remove application data or Docker volumes.
set -Eeuo pipefail
umask 077
base=/opt/flycut-hk
unset DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
export DOCKER_HOST=unix:///var/run/docker.sock
cd "$base"
if [[ ${1:-} != --from-trap ]]; then
  exec 9>"$base/deploy.lock"
  flock -n 9 || { echo '部署仍在执行。请等待其结束。' >&2; exit 1; }
fi
if [[ -e pending ]]; then marker=pending; elif [[ -e active ]]; then marker=active; else echo '没有要回滚的部署。'; exit 0; fi
rid=$(cat "$marker")
[[ "$rid" =~ ^[0-9]{8}T[0-9]{6}-[a-f0-9]{8}$ ]] || exit 1
state="$base/releases/$rid"
cd "$state"
printf '正在回滚 %s\n' "$rid"
bad=0
for role in edge app; do
  name="fc-$role-$rid"
  if docker container inspect "$name" >/dev/null 2>&1; then
    label=$(docker inspect --format '{{index .Config.Labels "io.flycut.hk.release"}}' "$name")
    [[ "$label" == "$rid" ]] || { echo "名称冲突，跳过 $name"; bad=1; continue; }
    if [[ $(docker inspect --format '{{.State.Running}}' "$name") == true ]]; then
      docker stop -t 60 "$name" >/dev/null || bad=1
    fi
  fi
done
if [[ -f changed.tsv ]]; then
  while IFS=$'\t' read -r cid name policy; do
    [[ -n $cid ]] || continue
    if [[ ! $cid =~ ^[a-f0-9]{64}$ ]] || ! docker inspect "$cid" >/dev/null 2>&1; then
      echo "找不到原容器 $name" >&2; bad=1; continue
    fi
    if [[ $policy == always ]]; then docker update --restart=always "$cid" >/dev/null || bad=1; fi
    if [[ $(docker inspect --format '{{.State.Running}}' "$cid") != true ]]; then
      docker start "$cid" >/dev/null || { echo "未能恢复 $name" >&2; bad=1; continue; }
    fi
    printf '恢复 %s\n' "$name"
    case "$name" in
      *mysql*|*postgres*|*redis*|*mariadb*|fc-app-*)
        for ((n=0;n<45;n++)); do
          status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" || echo unknown)
          [[ $status != starting ]] && break
          sleep 2
        done ;;
    esac
  done < <(tac changed.tsv)
fi
if [[ -s host-unit ]]; then
  read -r unit enabled <host-unit
  case "$unit" in
    nginx|apache2|httpd|openresty|caddy)
      if [[ "$enabled" == enabled ]]; then systemctl enable "$unit" || bad=1; fi
      systemctl start "$unit" || bad=1 ;;
    *) bad=1 ;;
  esac
fi
if [[ -s changed.tsv ]]; then
  sleep 2
  while IFS=$'\t' read -r cid name _; do
    [[ -n $cid ]] || continue
    if [[ $(docker inspect -f '{{.State.Status}}' "$cid" || echo missing) != running ]]; then
      echo "检查 $name 的状态失败" >&2; bad=1
    fi
  done < changed.tsv
fi
if ((bad)); then
  echo "有服务未能恢复，请检查 $state/changed.tsv 和当前 docker ps -a。可重新执行恢复。" >&2
  exit 1
fi
if [[ -s previous ]]; then
  cp previous "$base/.active.tmp"; mv -f "$base/.active.tmp" "$base/active"
else
  rm -f "$base/active"
fi
rm -f "$base/pending"
date -u >rolled-back
echo '已恢复记录中的容器运行状态。未删除旧容器、卷或 FlyCut 作品。'
