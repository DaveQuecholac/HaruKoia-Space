#!/bin/sh
# Arranque de la imagen. Orquestador y web ejecutan su proceso tal cual.
# El host, además, abre el secret-service: la identidad de la sala vive ahí.
set -eu

if [ "${APP}" = "host" ]; then
  export HOME=/motor/data/home
  export XDG_RUNTIME_DIR=/motor/data/runtime
  mkdir -p "$HOME/.ssh" "$XDG_RUNTIME_DIR"
  chmod 700 "$HOME/.ssh" "$XDG_RUNTIME_DIR"

  if [ -n "${GIT_SSH_PRIVATE_KEY:-}" ]; then
    printf '%s\n' "$GIT_SSH_PRIVATE_KEY" > "$HOME/.ssh/id_ed25519"
    chmod 600 "$HOME/.ssh/id_ed25519"
    export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/id_ed25519 -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
  fi

  if [ -z "${DBUS_SESSION_BUS_ADDRESS:-}" ]; then
    eval "$(dbus-launch --sh-syntax)"
  fi
  eval "$(printf '\n' | gnome-keyring-daemon --unlock --components=secrets)"
fi

exec node "apps/${APP}/src/main.ts"
