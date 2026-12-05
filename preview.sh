#!/usr/bin/env bash
set -euo pipefail

BLOG_ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BLOG_SITE_DIR="$BLOG_ROOT_DIR/site"
BLOG_ASTRO_BIN="$BLOG_SITE_DIR/node_modules/.bin/astro"
BLOG_ACTION="start"
BLOG_ACTION_SET=0
BLOG_OPEN=0
BLOG_PORT="${BLOG_PREVIEW_PORT:-4321}"
BLOG_PORT_SET=0

usage() {
  cat <<'HELP'
用法：./preview.sh [start|restart|stop|status|logs] [--open] [--port 端口]

  ./preview.sh                 启动或复用后台预览服务
  ./preview.sh --open          启动预览并打开浏览器
  ./preview.sh restart         重启后台服务
  ./preview.sh stop            停止服务
  ./preview.sh status          查看服务状态
  ./preview.sh logs            持续查看日志，Ctrl+C 退出日志
  ./preview.sh restart --port 4322

默认端口为 4321，可通过 --port 或 BLOG_PREVIEW_PORT 指定。
保存 site/src/content/blog/ 下的文章后，浏览器会自动更新。
HELP
}

fail() {
  printf '错误：%s\n' "$*" >&2
  exit 1
}

while (($#)); do
  case "$1" in
    start|restart|stop|status|logs)
      ((BLOG_ACTION_SET == 0)) || fail "只能指定一个操作。"
      BLOG_ACTION="$1"
      BLOG_ACTION_SET=1
      shift
      ;;
    --open)
      BLOG_OPEN=1
      shift
      ;;
    --port)
      (($# >= 2)) || fail "--port 后面需要提供端口。"
      BLOG_PORT="$2"
      BLOG_PORT_SET=1
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "未知参数：$1。运行 ./preview.sh --help 查看用法。"
      ;;
  esac
done

if [[ "$BLOG_ACTION" != "start" && "$BLOG_ACTION" != "restart" ]]; then
  ((BLOG_OPEN == 0 && BLOG_PORT_SET == 0)) || fail "--open 和 --port 仅适用于 start 或 restart。"
else
  case "$BLOG_PORT" in
    ''|*[!0-9]*) fail "端口必须是 1 到 65535 之间的整数。" ;;
  esac
  ((${#BLOG_PORT} <= 5)) || fail "端口必须是 1 到 65535 之间的整数。"
  BLOG_PORT=$((10#$BLOG_PORT))
  ((BLOG_PORT >= 1 && BLOG_PORT <= 65535)) || fail "端口必须是 1 到 65535 之间的整数。"
fi

command -v node >/dev/null 2>&1 || fail "未找到 Node.js，请先安装 .node-version 指定的版本。"
cd -- "$BLOG_SITE_DIR"

command node <<'NODE'
const fs = require('node:fs');
const minimum = fs.readFileSync('../.node-version', 'utf8').trim().replace(/^v/, '');
const required = minimum.split('.').map(Number);
const actual = process.versions.node.split('.').map(Number);
for (let index = 0; index < 3; index++) {
  if (actual[index] > required[index]) break;
  if (actual[index] < required[index]) {
    console.error('错误：当前 Node.js ' + process.versions.node + '，需要 ' + minimum + ' 或更新版本。');
    process.exit(1);
  }
}
NODE

if [[ ! -f "$BLOG_ASTRO_BIN" ]]; then
  if [[ "$BLOG_ACTION" != "start" && "$BLOG_ACTION" != "restart" ]]; then
    fail "尚未安装预览依赖，请先运行 ./preview.sh。"
  fi
  command -v npm >/dev/null 2>&1 || fail "未找到 npm，请检查 Node.js 安装。"
  printf '首次运行：安装本地预览依赖。\n'
  command npm ci
fi

case "$BLOG_ACTION" in
  stop|status)
    command node "$BLOG_ASTRO_BIN" dev "$BLOG_ACTION"
    exit 0
    ;;
  logs)
    command node "$BLOG_ASTRO_BIN" dev logs --follow
    exit 0
    ;;
  restart)
    command node "$BLOG_ASTRO_BIN" dev stop
    ;;
esac

command node "$BLOG_ASTRO_BIN" dev --background --host 127.0.0.1 --port "$BLOG_PORT"

# Astro records the actual port, including a fallback when the requested port is occupied.
BLOG_URL="$(command node -e 'const fs = require("node:fs"); const state = JSON.parse(fs.readFileSync(".astro/dev.json", "utf8")); console.log(new URL("/blog/", state.url).href);')"
printf '\n预览地址：%s\n' "$BLOG_URL"
printf '保存 site/src/content/blog/ 下的 Markdown 后，页面会自动更新。\n'
printf '停止服务：%s/preview.sh stop\n' "$BLOG_ROOT_DIR"

if ((BLOG_OPEN)); then
  if command -v open >/dev/null 2>&1; then
    command open "$BLOG_URL"
  elif command -v xdg-open >/dev/null 2>&1; then
    command xdg-open "$BLOG_URL"
  else
    printf '请在浏览器中打开上面的预览地址。\n'
  fi
fi
