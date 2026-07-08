# ============================================================
# start.R
# One-click launcher: installs packages then starts Plumber API
# Usage: Rscript start.R
# ============================================================

cat("\n")
cat("╔══════════════════════════════════════════════════════╗\n")
cat("║    Financial Volatility Modelling — API Launcher     ║\n")
cat("╚══════════════════════════════════════════════════════╝\n\n")

# ── Step 1: Install missing packages ────────────────────────
required_packages <- c(
  "quantmod", "rugarch", "jsonlite", "plumber",
  "xts", "zoo", "PerformanceAnalytics", "FinTS", "moments", "lubridate"
)

cat("[1/3] Checking required packages...\n")

# ── Ensure a writable user library ──────────────────────────
user_lib <- Sys.getenv("R_LIBS_USER")
if (user_lib == "" || !nzchar(user_lib)) {
  user_lib <- file.path(Sys.getenv("USERPROFILE"), "R", "win-library",
                        paste(R.version$major, substr(R.version$minor, 1, 1), sep = "."))
}
if (!dir.exists(user_lib)) dir.create(user_lib, recursive = TRUE)
.libPaths(c(user_lib, .libPaths()))
cat(sprintf("      Library: %s\n", user_lib))

for (pkg in required_packages) {
  if (!requireNamespace(pkg, quietly = TRUE)) {
    cat(sprintf("      Installing %s ...\n", pkg))
    install.packages(pkg, repos = "https://cran.rstudio.com/", lib = user_lib, quiet = TRUE)
  } else {
    cat(sprintf("      ✓ %s\n", pkg))
  }
}

# ── Step 2: Load plumber ─────────────────────────────────────
cat("\n[2/3] Loading plumber...\n")
library(plumber)

# ── Step 3: Start API ────────────────────────────────────────
port <- 8000

# Robust script-directory detection (works with Rscript, source(), and .bat)
script_dir <- tryCatch({
  args <- commandArgs(trailingOnly = FALSE)
  file_arg <- grep("--file=", args, value = TRUE)
  if (length(file_arg) > 0) {
    dirname(normalizePath(sub("--file=", "", file_arg[1])))
  } else {
    getwd()  # fallback
  }
}, error = function(e) getwd())

api_file <- file.path(script_dir, "R", "plumber_api.R")

cat(sprintf("\n[3/3] Starting API on http://localhost:%d\n", port))
cat("      Endpoints:\n")
cat(sprintf("        GET http://localhost:%d/health\n", port))
cat(sprintf("        GET http://localhost:%d/analyze?ticker=AAPL\n", port))
cat(sprintf("        GET http://localhost:%d/tickers\n", port))
cat("\n      Open frontend/index.html in your browser.\n")
cat("      Press Ctrl+C to stop the server.\n\n")

pr(api_file) %>%
  pr_run(host = "0.0.0.0", port = port)
