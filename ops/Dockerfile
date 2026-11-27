FROM postgres:17-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/* && mkdir /backups && chown postgres:postgres /backups
COPY backup.py /opt/radar-backup.py
USER postgres
ENTRYPOINT ["python3", "/opt/radar-backup.py"]
