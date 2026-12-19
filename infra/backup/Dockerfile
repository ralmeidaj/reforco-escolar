FROM postgres:16-alpine

RUN apk add --no-cache aws-cli coreutils

COPY backup.sh /backup.sh
RUN chmod +x /backup.sh

ENTRYPOINT ["/backup.sh"]
