# ============================================================
# plumber_api.R
# Plumber REST API — serves GARCH analysis results as JSON
# Enables CORS so the frontend HTML file can call it directly
# ============================================================

library(plumber)

#* @apiTitle Financial Volatility Modelling API
#* @apiDescription GARCH(1,1) and GJR-GARCH analysis via rugarch + quantmod

# Robust script-directory detection
.script_dir <- tryCatch({
  args     <- commandArgs(trailingOnly = FALSE)
  file_arg <- grep("--file=", args, value = TRUE)
  if (length(file_arg) > 0) {
    dirname(normalizePath(sub("--file=", "", file_arg[1])))
  } else {
    dirname(normalizePath(sys.frame(1)$ofile))
  }
}, error = function(e) getwd())

# Source the core analysis function
source(file.path(.script_dir, "garch_analysis.R"))

# ── CORS Filter ──────────────────────────────────────────────
#* @filter cors
function(req, res) {
  res$setHeader("Access-Control-Allow-Origin",  "*")
  res$setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  res$setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization")
  if (req$REQUEST_METHOD == "OPTIONS") {
    res$status <- 200
    return(list())
  }
  plumber::forward()
}

# ── Health Check ─────────────────────────────────────────────
#* @get /health
#* @serializer json
function() {
  list(
    status    = "ok",
    message   = "Financial Volatility Modelling API is running",
    timestamp = as.character(Sys.time()),
    version   = "1.0.0"
  )
}

# ── Main Analysis Endpoint ───────────────────────────────────
#* @get /analyze
#* @param ticker:character Stock ticker symbol (e.g. AAPL)
#* @param start_date:character Start date YYYY-MM-DD (default: 5 years ago)
#* @param end_date:character End date YYYY-MM-DD (default: today)
#* @param dist:character Distribution: norm or std (default: norm)
#* @serializer json list(digits = 8, auto_unbox = TRUE)
function(ticker    = "AAPL",
         start_date = format(Sys.Date() - 5*365, "%Y-%m-%d"),
         end_date   = format(Sys.Date(), "%Y-%m-%d"),
         dist       = "norm",
         res) {

  cat(sprintf("\n[API] /analyze called — ticker=%s, from=%s, to=%s, dist=%s\n",
              ticker, start_date, end_date, dist))

  result <- tryCatch({
    run_garch_analysis(
      ticker    = toupper(trimws(ticker)),
      start_dt  = start_date,
      end_dt    = end_date,
      dist_type = dist
    )
  }, error = function(e) {
    res$status <- 400
    list(error = TRUE, message = as.character(e$message))
  })

  return(result)
}

# ── Available Tickers Info ───────────────────────────────────
#* @get /tickers
#* @serializer json
function() {
  list(
    popular = list(
      list(symbol = "AAPL",  name = "Apple Inc."),
      list(symbol = "MSFT",  name = "Microsoft Corp."),
      list(symbol = "GOOGL", name = "Alphabet Inc."),
      list(symbol = "AMZN",  name = "Amazon.com Inc."),
      list(symbol = "TSLA",  name = "Tesla Inc."),
      list(symbol = "META",  name = "Meta Platforms"),
      list(symbol = "NVDA",  name = "NVIDIA Corp."),
      list(symbol = "JPM",   name = "JPMorgan Chase"),
      list(symbol = "GS",    name = "Goldman Sachs"),
      list(symbol = "SPY",   name = "S&P 500 ETF"),
      list(symbol = "QQQ",   name = "Nasdaq-100 ETF"),
      list(symbol = "BTC-USD", name = "Bitcoin USD"),
      list(symbol = "ETH-USD", name = "Ethereum USD")
    )
  )
}
