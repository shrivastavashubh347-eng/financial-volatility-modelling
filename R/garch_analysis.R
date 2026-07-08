# ============================================================
# garch_analysis.R
# Core GARCH modelling: fetches stock data, fits GARCH(1,1)
# and GJR-GARCH(1,1), compares via AIC/BIC, and forecasts
# 30-day-ahead volatility. Returns structured JSON output.
# ============================================================

suppressPackageStartupMessages({
  library(quantmod)
  library(rugarch)
  library(jsonlite)
  library(xts)
  library(zoo)
  library(moments)
})

# ── Helper: safe numeric formatter ──────────────────────────
fmt <- function(x, digits = 6) round(as.numeric(x), digits)

# ── Main Analysis Function ───────────────────────────────────
run_garch_analysis <- function(ticker    = "AAPL",
                                start_dt  = "2019-01-01",
                                end_dt    = Sys.Date(),
                                dist_type = "norm") {

  cat(sprintf("[INFO] Fetching %s from %s to %s ...\n", ticker, start_dt, end_dt))

  # ── 1. Fetch Data ────────────────────────────────────────
  tryCatch({
    getSymbols(ticker,
               src   = "yahoo",
               from  = start_dt,
               to    = end_dt,
               auto.assign = TRUE,
               warnings    = FALSE)
  }, error = function(e) {
    stop(paste("Failed to fetch data for ticker:", ticker, "\nError:", e$message))
  })

  prices <- Ad(get(ticker))
  prices <- na.omit(prices)

  if (nrow(prices) < 100) {
    stop("Insufficient data: need at least 100 observations.")
  }

  # ── 2. Compute Log Returns ───────────────────────────────
  log_returns <- diff(log(prices))
  log_returns <- na.omit(log_returns) * 100  # in percentage terms

  dates_vec   <- as.character(index(log_returns))
  returns_vec <- as.numeric(log_returns)

  # Descriptive stats
  desc_stats <- list(
    mean     = fmt(mean(returns_vec)),
    sd       = fmt(sd(returns_vec)),
    skewness = fmt(skewness(returns_vec)),
    kurtosis = fmt(kurtosis(returns_vec)),
    min      = fmt(min(returns_vec)),
    max      = fmt(max(returns_vec)),
    n_obs    = length(returns_vec)
  )

  # Price series for display
  price_dates  <- as.character(index(prices))
  price_values <- as.numeric(prices)

  # ── 3. ARCH LM Test ─────────────────────────────────────
  arch_test_pval <- tryCatch({
    suppressWarnings({
      library(FinTS)
      at <- ArchTest(returns_vec, lags = 5)
      fmt(at$p.value, 4)
    })
  }, error = function(e) NA)

  # ── 4. Specify GARCH Models ──────────────────────────────
  spec_garch <- ugarchspec(
    variance.model = list(model = "sGARCH", garchOrder = c(1, 1)),
    mean.model     = list(armaOrder = c(0, 0), include.mean = TRUE),
    distribution.model = dist_type
  )

  spec_gjr <- ugarchspec(
    variance.model = list(model = "gjrGARCH", garchOrder = c(1, 1)),
    mean.model     = list(armaOrder = c(0, 0), include.mean = TRUE),
    distribution.model = dist_type
  )

  # ── 5. Fit Models ────────────────────────────────────────
  cat("[INFO] Fitting GARCH(1,1) ...\n")
  fit_garch <- tryCatch(
    ugarchfit(spec = spec_garch, data = returns_vec, solver = "hybrid"),
    error = function(e) stop(paste("GARCH(1,1) fit failed:", e$message))
  )

  cat("[INFO] Fitting GJR-GARCH(1,1) ...\n")
  fit_gjr <- tryCatch(
    ugarchfit(spec = spec_gjr, data = returns_vec, solver = "hybrid"),
    error = function(e) stop(paste("GJR-GARCH fit failed:", e$message))
  )

  # ── 6. Extract Information Criteria ─────────────────────
  ic_garch <- infocriteria(fit_garch)
  ic_gjr   <- infocriteria(fit_gjr)

  aic_garch <- fmt(ic_garch["Akaike",])
  bic_garch <- fmt(ic_garch["Bayes",])
  aic_gjr   <- fmt(ic_gjr["Akaike",])
  bic_gjr   <- fmt(ic_gjr["Bayes",])

  # Determine winner
  aic_winner <- ifelse(aic_gjr < aic_garch, "GJR-GARCH", "GARCH(1,1)")
  bic_winner <- ifelse(bic_gjr < bic_garch, "GJR-GARCH", "GARCH(1,1)")

  # ── 7. Extract Coefficients ──────────────────────────────
  coef_garch <- coef(fit_garch)
  coef_gjr   <- coef(fit_gjr)

  extract_coef <- function(cf, names_list) {
    result <- list()
    for (n in names_list) {
      result[[n]] <- if (n %in% names(cf)) fmt(cf[n]) else NA
    }
    result
  }

  garch_coefs <- extract_coef(coef_garch,
    c("mu", "omega", "alpha1", "beta1"))
  gjr_coefs   <- extract_coef(coef_gjr,
    c("mu", "omega", "alpha1", "beta1", "gamma1"))

  # Persistence
  garch_persist <- fmt(garch_coefs$alpha1 + garch_coefs$beta1)
  gjr_persist   <- fmt(gjr_coefs$alpha1 + gjr_coefs$beta1 + 0.5 * gjr_coefs$gamma1)

  # ── 8. Conditional Volatility ────────────────────────────
  cv_garch <- as.numeric(sigma(fit_garch))
  cv_gjr   <- as.numeric(sigma(fit_gjr))

  # ── 9. Standardized Residuals ────────────────────────────
  resid_garch <- as.numeric(residuals(fit_garch, standardize = TRUE))
  resid_gjr   <- as.numeric(residuals(fit_gjr,   standardize = TRUE))

  # ── 10. 30-Day Forecast ──────────────────────────────────
  cat("[INFO] Generating 30-day forecasts ...\n")
  n_ahead <- 30

  fc_garch <- ugarchforecast(fit_garch, n.ahead = n_ahead)
  fc_gjr   <- ugarchforecast(fit_gjr,   n.ahead = n_ahead)

  fc_vol_garch <- as.numeric(sigma(fc_garch))
  fc_vol_gjr   <- as.numeric(sigma(fc_gjr))

  # Forecast mean returns
  fc_mean_garch <- as.numeric(fitted(fc_garch))
  fc_mean_gjr   <- as.numeric(fitted(fc_gjr))

  # 95% CI bands: mean ± 1.96 * sigma
  fc_upper_garch <- fc_mean_garch + 1.96 * fc_vol_garch
  fc_lower_garch <- fc_mean_garch - 1.96 * fc_vol_garch
  fc_upper_gjr   <- fc_mean_gjr   + 1.96 * fc_vol_gjr
  fc_lower_gjr   <- fc_mean_gjr   - 1.96 * fc_vol_gjr

  # Forecast horizon dates
  last_date     <- as.Date(tail(dates_vec, 1))
  fc_dates      <- as.character(seq(last_date + 1, by = "day", length.out = n_ahead))

  # ── 11. Rolling Window Stats (last 60 days highlight) ───
  tail_n <- min(252, length(cv_garch))
  recent_dates  <- tail(dates_vec,  tail_n)
  recent_garch  <- tail(cv_garch,   tail_n)
  recent_gjr    <- tail(cv_gjr,     tail_n)
  recent_ret    <- tail(returns_vec, tail_n)

  # ── 12. Build Output JSON ────────────────────────────────
  output <- list(
    meta = list(
      ticker     = ticker,
      start_date = head(dates_vec, 1),
      end_date   = tail(dates_vec, 1),
      n_obs      = length(returns_vec),
      dist_type  = dist_type,
      generated  = as.character(Sys.time())
    ),
    descriptive_stats = desc_stats,
    arch_test = list(
      p_value    = arch_test_pval,
      conclusion = ifelse(!is.na(arch_test_pval) && arch_test_pval < 0.05,
                          "ARCH effects present — GARCH modelling appropriate",
                          "No significant ARCH effects detected")
    ),
    model_comparison = list(
      garch = list(aic = aic_garch, bic = bic_garch),
      gjr   = list(aic = aic_gjr,   bic = bic_gjr),
      aic_winner = aic_winner,
      bic_winner = bic_winner
    ),
    coefficients = list(
      garch = c(garch_coefs, list(persistence = garch_persist)),
      gjr   = c(gjr_coefs,   list(persistence = gjr_persist))
    ),
    price_series = list(
      dates  = price_dates,
      values = fmt(price_values, 4)
    ),
    returns_series = list(
      dates  = dates_vec,
      values = fmt(returns_vec, 6)
    ),
    conditional_volatility = list(
      dates = dates_vec,
      garch = fmt(cv_garch, 6),
      gjr   = fmt(cv_gjr,   6)
    ),
    recent_volatility = list(
      dates = recent_dates,
      garch = fmt(recent_garch, 6),
      gjr   = fmt(recent_gjr,   6),
      returns = fmt(recent_ret, 6)
    ),
    standardized_residuals = list(
      dates = dates_vec,
      garch = fmt(resid_garch, 6),
      gjr   = fmt(resid_gjr,   6)
    ),
    forecast = list(
      dates       = fc_dates,
      garch = list(
        volatility   = fmt(fc_vol_garch, 6),
        mean_return  = fmt(fc_mean_garch, 6),
        upper_95     = fmt(fc_upper_garch, 6),
        lower_95     = fmt(fc_lower_garch, 6)
      ),
      gjr = list(
        volatility   = fmt(fc_vol_gjr, 6),
        mean_return  = fmt(fc_mean_gjr, 6),
        upper_95     = fmt(fc_upper_gjr, 6),
        lower_95     = fmt(fc_lower_gjr, 6)
      )
    )
  )

  cat("[INFO] Analysis complete.\n")
  return(output)
}

# ── CLI Entry Point (called by Plumber or direct) ────────────
if (!interactive()) {
  args      <- commandArgs(trailingOnly = TRUE)
  ticker    <- if (length(args) >= 1) args[1] else "AAPL"
  start_dt  <- if (length(args) >= 2) args[2] else "2019-01-01"
  end_dt    <- if (length(args) >= 3) args[3] else as.character(Sys.Date())
  dist_type <- if (length(args) >= 4) args[4] else "norm"

  result <- run_garch_analysis(ticker, start_dt, end_dt, dist_type)
  cat(toJSON(result, auto_unbox = TRUE, digits = 8))
}
