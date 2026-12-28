#!/usr/bin/env bash
# Offline MySQL 8 client utility. Use a private directory outside all web roots.
set -euo pipefail
umask 077
: "${DB_NAME:?}" "${DB_USER:?}" "${EVGO_BACKUP_SECRET:?Use a separate backup passphrase}"
[[ ${#EVGO_BACKUP_SECRET} -ge 24 && $EVGO_BACKUP_SECRET != *$'\n'* && $DB_NAME =~ ^[a-zA-Z0-9_]+$ ]] || exit 2
pass=$EVGO_BACKUP_SECRET
unset EVGO_BACKUP_SECRET
export MYSQL_PWD="${DB_PASSWORD:-}"
args=(--no-defaults --user="$DB_USER" --default-character-set=utf8mb4)
if [[ -n ${DB_SOCKET:-} ]]; then
  args+=(--socket="$DB_SOCKET")
else
  args+=(--protocol=TCP --host="${DB_HOST:-127.0.0.1}" --port="${DB_PORT:-3306}")
fi
sql() { mysql "${args[@]}" -NB --database="$DB_NAME" "$@"; }
crypt() { gpg --batch --pinentry-mode loopback --no-symkey-cache --passphrase-fd 3 "$@" 3<<<"$pass"; }
file=${2:?Use backup or restore and an absolute .gpg path}
[[ $file == /*.gpg ]] || exit 2
case "$1" in
  backup)
    [[ ! -e $file && $(sql -e 'SELECT revision FROM evgo_meta WHERE id=1') -gt 0 ]]
    mapfile -t tables < <(sql -e "SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND LEFT(table_name,5)='evgo_' ORDER BY table_name")
    (( ${#tables[@]} >= 20 ))
    for name in "${tables[@]}"; do [[ $name =~ ^evgo_[a-z_]+$ ]]; done
    tmp=$(mktemp "${file}.part.XXXXXX")
    trap 'rm -f -- "$tmp"' EXIT
    mysqldump "${args[@]}" --single-transaction --quick --hex-blob --no-tablespaces --skip-triggers \
      --skip-add-drop-table --skip-add-locks --set-gtid-purged=OFF --column-statistics=0 \
      "$DB_NAME" "${tables[@]}" | crypt --symmetric --cipher-algo AES256 --output - > "$tmp"
    crypt --decrypt "$tmp" >/dev/null
    ln "$tmp" "$file"
    echo 'Encrypted snapshot verified.'
    ;;
  restore)
    [[ ${3:-} == "--empty-target=$DB_NAME" && -s $file ]] || exit 2
    [[ $(sql -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()") == 0 ]] ||
      { echo 'Only a fresh empty database may be restored.' >&2; exit 2; }
    # Authenticate the entire snapshot before any SQL reaches the isolated destination.
    crypt --decrypt "$file" >/dev/null
    crypt --decrypt "$file" | sql --binary-mode
    sql -e 'DELETE FROM evgo_sessions; DELETE FROM evgo_locations; UPDATE evgo_temporary_access SET expires_ms=0; SELECT revision FROM evgo_meta WHERE id=1'
    echo 'Restored offline. Verify the file key and reconcile writes before cutover.'
    ;;
  *) exit 2 ;;
esac
