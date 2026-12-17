#!/usr/bin/env bash
# Sauvegarde de la base de production (Supabase) dans backend/backups/.
#
# Usage :
#   BACKUP_DATABASE_URL="postgresql://postgres.<ref>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres" npm run db:backup
#
# - Mettre l'URL du « session pooler » (port 5432) SANS le mot de passe : il est demandé
#   au lancement, sans s'afficher, et n'est écrit nulle part.
# - Le fichier produit contient les données personnelles des utilisateurs : il est réservé
#   à toi (droits 600) et le dossier backups/ est ignoré par git. Ne l'envoie à personne.
# - Restauration : voir README.md, section « Sauvegardes ».
set -euo pipefail

url="${BACKUP_DATABASE_URL:-}"
if [[ -z "$url" ]]; then
  echo "BACKUP_DATABASE_URL manquante (URL du session pooler Supabase, port 5432, sans mot de passe)." >&2
  exit 1
fi
case "$url" in
  *://*:*@*) echo "Retire le mot de passe de BACKUP_DATABASE_URL : il te sera demandé." >&2; exit 1 ;;
esac
case "$url" in
  *sslmode=*) ;;
  *\?*) url="$url&sslmode=require" ;;
  *) url="$url?sslmode=require" ;;
esac

PG_DUMP="${PG_DUMP:-pg_dump}"
PSQL="${PSQL:-psql}"
command -v "$PG_DUMP" >/dev/null || { echo "pg_dump introuvable : brew install postgresql@17" >&2; exit 1; }
command -v "$PSQL" >/dev/null || { echo "psql introuvable : brew install postgresql@17" >&2; exit 1; }

read -r -s -p "Mot de passe de la base : " PGPASSWORD
echo
export PGPASSWORD
trap 'unset PGPASSWORD' EXIT

# pg_dump refuse un serveur plus récent que lui : on vérifie avant pour donner un message clair.
server_major=$("$PSQL" "$url" -XAtc "SHOW server_version_num" | cut -c1-2)
dump_major=$("$PG_DUMP" --version | grep -oE '[0-9]+' | head -1)
if (( dump_major < server_major )); then
  echo "pg_dump $dump_major est trop ancien pour le serveur PostgreSQL $server_major." >&2
  echo "Installe la bonne version : brew install postgresql@$server_major" >&2
  echo "puis relance avec : PG_DUMP=\"\$(brew --prefix postgresql@$server_major)/bin/pg_dump\" npm run db:backup" >&2
  exit 1
fi

dir="$(cd "$(dirname "$0")/.." && pwd)/backups"
mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/shareflix-$(date +%Y%m%d-%H%M%S).dump"

umask 077
# Uniquement le schéma de l'app (public) : les schémas internes de Supabase ne sont pas à nous.
"$PG_DUMP" "$url" --format=custom --schema=public --no-owner --no-privileges --file="$file"

echo "Sauvegarde créée : $file ($(du -h "$file" | cut -f1))"
