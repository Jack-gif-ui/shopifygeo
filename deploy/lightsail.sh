#!/usr/bin/env bash
# Run from the new checkout. The old installation is only touched by replace.
set -Eeuo pipefail
umask 077
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail '请使用 sudo bash 运行'
cd "$(dirname "$0")"
[[ $(pwd -P) == /opt/shopifygeo/deploy ]] || fail '部署目录应为 /opt/shopifygeo/deploy'
exec 9>/run/shopifygeo.lock
flock -n 9 || fail '已有部署正在执行'
export DOCKER_HOST=unix:///var/run/docker.sock
unset DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROJECT_NAME DB_PASSWORD SITE_HOST
dc() { docker compose --env-file .env -p shopifygeo -f compose.yaml "$@"; }
old=/opt/geoflow26
old_project=geoflow-laravel-prod
check_old() { python3 check_old.py "$site"; }
check_login() {
  dc config --format json | python3 -c '
import json, sys
env = json.load(sys.stdin)["services"]["web"]["environment"]
def credentials(prefix):
    return [(env.get(prefix + suffix) or "").strip() for suffix in ("ID", "SECRET")]
login = credentials("GOOGLE_LOGIN_CLIENT_")
if not all(login if any(login) else credentials("GOOGLE_CLIENT_")):
    sys.exit("请先在 deploy/app.env 配置 Google 登录客户端并在 Google Cloud 登记登录回调，再重试。")
print("Google 登录客户端配置完整，回调地址仍需在 Google Cloud 核对。")
'
}
start_site() {
  [[ ! -e "$old" && ! -L "$old" ]] || fail '旧目录仍存在，请先核实替换状态'
  [[ -f .env && -s app.env ]] || fail '新站配置未就绪'
  check_login
  local site
  site=$(sed -n 's/^SITE_HOST=//p' .env)
  dc up -d --wait --wait-timeout 100 db
  dc run --rm -T --no-deps web ../../node_modules/.bin/prisma migrate deploy
  dc up -d --no-build --wait --wait-timeout 150 web proxy
  for n in {1..30}; do
    if curl -fs --noproxy '*' --max-time 6 --resolve "$site:443:127.0.0.1" "https://$site/" | grep -F 'ShopifyGEO' >/dev/null; then
      printf 'HTTPS 正常  https://%s/\n' "$site"
      return
    fi
    sleep 4
  done
  fail 'HTTPS 未就绪。检查域名及 80/443 端口，运行 status 查看状态。修复后可执行 start。'
}
replace() {
  local site=${1:-} answer service
  [[ "$site" =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || fail '请填原网站域名，不含 https:// 和路径'
  [[ -t 0 ]] || fail '请在交互式服务器终端执行'
  docker compose version
  docker compose up --help | grep -F -- '--wait-timeout' >/dev/null || fail '请先更新 Docker Compose'
  docker info >/dev/null
  check_old
  [[ -z $(docker ps -aq --filter label=com.docker.compose.project=shopifygeo) &&
     -z $(docker volume ls -q --filter name=shopifygeo_) ]] || fail '检测到已有新站容器或数据卷，停止替换'
  [[ $(df -Pk /opt | awk 'END {print $4}') -ge 8388608 ]] || fail '请先在 /opt 预留 8 GiB 可用空间'
  getent ahostsv4 "$site" >/dev/null || fail '域名解析失败'
  if [[ ! -e .env && ! -e app.env ]]; then
    printf 'SITE_HOST=%s\nDB_PASSWORD=%s\n' "$site" "$(openssl rand -hex 32)" > .env
    printf 'BETTER_AUTH_SECRET=%s\nSHOPIFY_TOKEN_KEY=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > app.env
  fi
  grep -Fxq "SITE_HOST=$site" .env && grep -Eq '^BETTER_AUTH_SECRET=[a-f0-9]{64}$' app.env &&
    grep -Eq '^SHOPIFY_TOKEN_KEY=[a-f0-9]{64}$' app.env || fail '预生成配置缺失或域名不匹配'
  check_login
  dc pull db proxy
  dc build web
  docker run --rm --network none -e SITE_HOST="$site" -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile
  dc run -T --no-deps --rm web ../../node_modules/.bin/prisma validate
  check_old
  printf '%s\n' '即将永久删除 /opt/geoflow26 的全部文件、旧 PostgreSQL、Redis、上传文件、容器、专属镜像和 Caddy 证书卷。没有自动备份。新站将使用空数据库。'
  read -r -p "输入 DELETE GEOFlow26 $site 继续，其余输入取消: " answer </dev/tty
  [[ $answer == "DELETE GEOFlow26 $site" ]] || fail '已取消，旧站未删除'
  check_old
  (cd "$old" && docker compose -p "$old_project" --env-file .env.prod -f docker-compose.prod.yml -f .env.aws.yml down --volumes)
  [[ -z $(docker ps -aq --filter label=com.docker.compose.project="$old_project") &&
     -z $(docker volume ls -q --filter label=com.docker.compose.project="$old_project") ]] ||
    fail '仍有旧容器或卷，未删除旧目录'
  for service in app web; do
    if docker image inspect "$old_project-$service:latest" >/dev/null 2>&1; then
      docker image rm "$old_project-$service:latest"
    fi
  done
  [[ $(realpath "$old") == /opt/geoflow26 && -f "$old/.env.build-finished" ]] || fail '旧目录检查失败'
  rm -rf --one-file-system -- /opt/geoflow26
  echo '旧站已清理。若后续中断，仅执行 start。'
  start_site
}
case "${1:-}" in
  replace) replace "${2:-}" ;;
  start) start_site ;;
  check-login) check_login ;;
  confirm-google) dc run --rm --no-deps web ../../node_modules/.bin/tsx scripts/confirm-google-owner.ts ;;
  status) dc ps -a ;;
  *) fail '用法 lightsail.sh replace 原域名 | start | check-login | confirm-google | status' ;;
esac
