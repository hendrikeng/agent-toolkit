#!/bin/bash -p
# Toolkit-owned file, not upstream. Starts a script of this skill with a trusted node and claude and a clean environment.
# Usage: toolkit-launch.sh <script.cjs relative to this directory> [args...]
#        toolkit-launch.sh --clone <source> <target>
# -p: bash ignores BASH_ENV and the functions in the environment of the caller.
set -eu
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
die() { printf 'toolkit-launch: %s\n' "$*" >&2; exit 2; }
inside() { case "$1/" in "$2"/*) return 0 ;; esac; return 1; }
case $- in *p*) ;; *) die "run this file directly, not through bash or sh" ;; esac
[ $# -ge 1 ] || die "usage: toolkit-launch.sh <script.cjs> [args...] | --clone <source> <target>"

dir=$(dirname -- "$(realpath -- "$0")")
user=$(id -un)
if [ "$(uname -s)" = Darwin ]; then home=$(dscl . -read "/Users/$user" NFSHomeDirectory | sed 's/^NFSHomeDirectory: *//')
else home=$(getent passwd "$user" | cut -d: -f6); fi
case $home in /*) [ -d "$home" ] && home=$(realpath -- "$home") || die "no home directory for $user" ;; *) die "no home directory for $user" ;; esac

# The caller can write to its working directory and to the temporary directories: never take a program or config from there.
blocked=("$(pwd -P)")
for d in "${TMPDIR:-}" "$(getconf DARWIN_USER_TEMP_DIR 2>/dev/null || true)" /tmp /var/tmp; do
  if [ -n "$d" ] && [ -d "$d" ]; then blocked+=("$(realpath -- "$d")"); fi
done
safe() { for b in "${blocked[@]}"; do if inside "$1" "$b"; then return 1; fi; done; }
# The first fixed location with <name> that resolves to a regular file owned by the user or root, outside the blocked roots.
trusted() {
  local c r
  for c in "$home/.local/bin" "$home/.local/share/fnm/aliases/default/bin" /opt/homebrew/bin /usr/local/bin /usr/bin; do
    [ -x "$c/$1" ] && r=$(realpath -- "$c/$1") && [ -f "$r" ] || continue
    [ -O "$r" ] || [ "$(ls -ldn -- "$r" | awk '{print $3}')" = 0 ] || continue
    if safe "$r"; then printf '%s\n' "$r"; return 0; fi
  done
  return 1
}

envs=(HOME="$home" USER="$user" LOGNAME="$user" LANG=en_US.UTF-8
  GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_COUNT=2
  GIT_CONFIG_KEY_0=core.fsmonitor GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=core.hooksPath GIT_CONFIG_VALUE_1=/dev/null)
if [ -n "${TMPDIR:-}" ] && [ -d "$TMPDIR" ] && [ -O "$TMPDIR" ]; then envs+=("TMPDIR=$TMPDIR"); fi
if [ -n "${CLAUDE_CONFIG_DIR:-}" ]; then
  case $CLAUDE_CONFIG_DIR in /*) ;; *) die "CLAUDE_CONFIG_DIR must be absolute" ;; esac
  ccd=$(realpath -- "$CLAUDE_CONFIG_DIR" 2>/dev/null) || die "CLAUDE_CONFIG_DIR does not exist"
  [ -d "$ccd" ] && [ -O "$ccd" ] && inside "$ccd" "$home" && safe "$ccd" ||
    die "CLAUDE_CONFIG_DIR must be a directory of $user under $home, outside the working and temporary directories"
  envs+=("CLAUDE_CONFIG_DIR=$ccd")
fi
# Authentication, provider, proxy, and certificate variables that a claude child can need. Nothing else passes.
for v in ANTHROPIC_API_KEY CLAUDE_CODE_OAUTH_TOKEN ANTHROPIC_BASE_URL CLAUDE_CODE_USE_BEDROCK CLAUDE_CODE_USE_VERTEX \
  AWS_REGION AWS_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN ANTHROPIC_VERTEX_PROJECT_ID \
  CLOUD_ML_REGION GOOGLE_APPLICATION_CREDENTIALS HTTPS_PROXY HTTP_PROXY NO_PROXY NODE_EXTRA_CA_CERTS; do
  if val=$(printenv "$v"); then envs+=("$v=$val"); fi
done

if [ "$1" = --clone ]; then
  [ $# -eq 3 ] || die "usage: toolkit-launch.sh --clone <source> <target>"
  # --no-local: a local source goes through the Git transport, not a copy of its .git directory.
  exec env -i "${envs[@]}" PATH="$PATH" git clone --no-local -- "$2" "$3"
fi

rel=$1
shift
case $rel in /*|..|../*|*/..|*/../*) die "the script path must be relative to $dir, without ..: $rel" ;; esac
case $rel in *.cjs) ;; *) die "only the .cjs scripts of this skill run: $rel" ;; esac
script=$(realpath -- "$dir/$rel" 2>/dev/null) && inside "$script" "$dir" && [ -f "$script" ] || die "no such script: $rel"
node=$(trusted node) || die "no trusted node in ~/.local/bin, the fnm default, /opt/homebrew/bin, /usr/local/bin, or /usr/bin"
if [ "$script" = "$dir/delegate/run-agents.cjs" ]; then
  for a in "$@"; do case $a in --harness|--launcher|--command) die "$a is set by this launcher" ;; esac; done
  claude=$(trusted claude) || die "no trusted claude in ~/.local/bin, the fnm default, /opt/homebrew/bin, /usr/local/bin, or /usr/bin"
  case $claude in *[[:space:]]*) die "run-agents.cjs splits --launcher at spaces, and the claude path has one: $claude" ;; esac
  # The children load only the user settings and no hooks, plugins, MCP servers, skills, or CLAUDE.md files.
  set -- --harness claude --launcher "$claude --safe-mode --setting-sources user" "$@"
fi
exec env -i "${envs[@]}" PATH="$(dirname -- "$node"):/usr/bin:/bin:/usr/sbin:/sbin" "$node" "$script" "$@"
