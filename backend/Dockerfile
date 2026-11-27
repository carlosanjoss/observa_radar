FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ARG INSTALL_R=false
ARG INSTALL_NLP=false
RUN if [ "$INSTALL_R" = "true" ]; then \
      apt-get update && apt-get install -y --no-install-recommends r-base r-base-dev libicu-dev libxml2-dev libssl-dev libcurl4-openssl-dev libtbb-dev && \
      Rscript -e 'install.packages(c("jsonlite", "quanteda", "quanteda.textmodels"), repos="https://cloud.r-project.org", Ncpus=2); stopifnot(requireNamespace("quanteda.textmodels", quietly=TRUE))' && \
      rm -rf /var/lib/apt/lists/*; \
    fi
COPY requirements*.txt ./
RUN pip install --no-cache-dir -r requirements.txt && \
    if [ "$INSTALL_NLP" = "true" ]; then pip install --no-cache-dir 'torch>=2.4,<3' --index-url https://download.pytorch.org/whl/cpu && pip install --no-cache-dir -r requirements-optional.txt; fi
COPY . .
RUN useradd --create-home radar && mkdir -p /home/radar/.cache/huggingface && chown -R radar:radar /app /home/radar/.cache
USER radar
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
