#!/bin/sh
set -eu

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
BUCKET="${R2_BUCKET_NAME}"
PREFIX="backups"
ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

export AWS_ACCESS_KEY_ID="${R2_ACCESS_KEY_ID}"
export AWS_SECRET_ACCESS_KEY="${R2_SECRET_ACCESS_KEY}"
export AWS_DEFAULT_REGION=auto

run_backup() {
  timestamp=$(date -u +%Y-%m-%dT%H-%M-%SZ)
  file="/tmp/backup-${timestamp}.sql.gz"
  echo "[backup] iniciando dump em ${timestamp}"
  PGPASSWORD="${DB_PASSWORD}" pg_dump -h "${DB_HOST:-postgres}" -U "${DB_USER}" -d "${DB_NAME}" | gzip > "${file}"
  aws s3 cp "${file}" "s3://${BUCKET}/${PREFIX}/$(basename "${file}")" --endpoint-url "${ENDPOINT}"
  rm -f "${file}"
  echo "[backup] enviado para R2: ${PREFIX}/$(basename "${file}")"

  cutoff=$(date -u -d "-${RETENTION_DAYS} days" +%s)
  aws s3 ls "s3://${BUCKET}/${PREFIX}/" --endpoint-url "${ENDPOINT}" | while read -r line; do
    fdate=$(echo "${line}" | awk '{print $1" "$2}')
    fname=$(echo "${line}" | awk '{print $4}')
    [ -z "${fname}" ] && continue
    fepoch=$(date -u -d "${fdate}" +%s 2>/dev/null || echo 0)
    if [ "${fepoch}" -gt 0 ] && [ "${fepoch}" -lt "${cutoff}" ]; then
      echo "[backup] removendo backup expirado (> ${RETENTION_DAYS} dias): ${fname}"
      aws s3 rm "s3://${BUCKET}/${PREFIX}/${fname}" --endpoint-url "${ENDPOINT}"
    fi
  done
}

# Executa diariamente às 03:00 UTC
while true; do
  now_h=$(date -u +%H); now_m=$(date -u +%M); now_s=$(date -u +%S)
  secs_now=$(( (10#${now_h} * 3600) + (10#${now_m} * 60) + 10#${now_s} ))
  target=$(( 3 * 3600 ))
  if [ "${secs_now}" -ge "${target}" ]; then
    sleep_secs=$(( 86400 - secs_now + target ))
  else
    sleep_secs=$(( target - secs_now ))
  fi
  echo "[backup] próxima execução em ${sleep_secs}s (03:00 UTC)"
  sleep "${sleep_secs}"
  run_backup || echo "[backup] ERRO durante o backup — será tentado novamente amanhã"
done
