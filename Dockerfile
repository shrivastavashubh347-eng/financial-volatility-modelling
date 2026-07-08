# ============================================================
# Dockerfile — VolatilityLab R Plumber API
# Base: rocker/r-ver (official R Docker image)
# ============================================================

FROM rocker/r-ver:4.6.1

LABEL maintainer="VolatilityLab"
LABEL description="GARCH Financial Volatility Modelling API"

# ── System dependencies ──────────────────────────────────────
RUN apt-get update && apt-get install -y --no-install-recommends \
    libcurl4-openssl-dev \
    libssl-dev \
    libxml2-dev \
    libfontconfig1-dev \
    libharfbuzz-dev \
    libfribidi-dev \
    libfreetype6-dev \
    libpng-dev \
    libtiff5-dev \
    libjpeg-dev \
    libgit2-dev \
    zlib1g-dev \
    pandoc \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# ── Set CRAN mirror & install R packages ─────────────────────
RUN R -e "options(repos = c(CRAN = 'https://packagemanager.posit.co/cran/latest')); \
    install.packages(c( \
      'quantmod', \
      'rugarch', \
      'jsonlite', \
      'plumber', \
      'xts', \
      'zoo', \
      'PerformanceAnalytics', \
      'FinTS', \
      'moments', \
      'lubridate' \
    ), dependencies = TRUE)"

# ── Copy application files ───────────────────────────────────
WORKDIR /app
COPY R/ ./R/

# ── Expose port ──────────────────────────────────────────────
EXPOSE 8000

# ── Health check ─────────────────────────────────────────────
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

# ── Start Plumber API ────────────────────────────────────────
CMD ["Rscript", "-e", "\
  library(plumber); \
  pr('/app/R/plumber_api.R') |> \
  pr_run(host='0.0.0.0', port=8000) \
"]
