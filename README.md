# 📊 VolatilityLab — Financial Volatility Modelling Suite

A professional GARCH volatility modelling application powered by **R** with an interactive web dashboard frontend.

---

## ✨ Features

| Feature | Details |
|---|---|
| 📡 **Live Data** | Fetches stock data via `quantmod` from Yahoo Finance |
| ⚙️ **GARCH(1,1)** | Standard symmetric GARCH model via `rugarch` |
| 🔧 **GJR-GARCH(1,1)** | Asymmetric model capturing leverage effects |
| 🏆 **AIC / BIC** | Automated model comparison with winner badge |
| 📈 **Conditional Volatility** | Full history + recent 252-day chart |
| 🔮 **30-Day Forecast** | Forward volatility with 95% confidence bands |
| 🔬 **Diagnostics** | Standardized residuals + squared residuals |
| 📊 **Coefficients** | μ, ω, α₁, β₁, γ₁ + persistence measure |

---

## 🚀 Quick Start

### Prerequisites
- [R](https://cran.r-project.org/) (version ≥ 4.1)
- Internet connection (for package installation & Yahoo Finance data)

### Step 1 — Start the R API

Open a terminal / PowerShell in the project folder and run:

```powershell
Rscript start.R
```

This will:
1. Automatically install all required R packages
2. Start the Plumber API on `http://localhost:8000`

> **First run may take 3–5 minutes** as packages are downloaded and compiled.

### Step 2 — Open the Dashboard

Open `frontend/index.html` in your browser:

```powershell
start frontend\index.html
```

Or simply double-click `frontend/index.html` in File Explorer.

### Step 3 — Run Analysis

1. Enter a stock ticker (e.g. `AAPL`, `TSLA`, `SPY`, `BTC-USD`)
2. Select date range (default: 5 years)
3. Choose error distribution (Normal, Student-t, etc.)
4. Click **⚡ Analyze** — results appear in ~15–30 seconds

---

## 📁 Project Structure

```
financial-volatility-modelling/
├── R/
│   ├── install_packages.R    # Standalone package installer
│   ├── garch_analysis.R      # Core modelling engine (outputs JSON)
│   └── plumber_api.R         # REST API endpoints
├── frontend/
│   ├── index.html            # Main dashboard SPA
│   ├── css/style.css         # Warm cream + indigo/purple styling
│   └── js/app.js             # Chart.js + API integration
├── start.R                   # ← ONE-CLICK LAUNCHER
└── README.md
```

---

## 📦 R Packages Used

| Package | Purpose |
|---|---|
| `quantmod` | Fetch stock data from Yahoo Finance |
| `rugarch` | GARCH model specification, fitting, forecasting |
| `plumber` | REST API server |
| `jsonlite` | JSON serialization |
| `FinTS` | ARCH LM test |
| `moments` | Skewness & kurtosis |
| `xts`, `zoo` | Time series handling |

---

## 🎛️ API Endpoints

Once `start.R` is running:

| Endpoint | Description |
|---|---|
| `GET /health` | API status check |
| `GET /analyze?ticker=AAPL&start_date=2020-01-01&end_date=2024-12-31&dist=norm` | Run GARCH analysis |
| `GET /tickers` | List of popular tickers |

### Distribution Options
| Value | Distribution |
|---|---|
| `norm` | Normal (default) |
| `std` | Student-t |
| `sstd` | Skewed Student-t |
| `ged` | Generalized Error Distribution |

---

## 📊 GARCH Models Explained

### GARCH(1,1)
The conditional variance evolves as:

σ²ₜ = ω + α₁ε²ₜ₋₁ + β₁σ²ₜ₋₁

- **ω**: long-run variance intercept
- **α₁**: ARCH effect (reaction to shocks)
- **β₁**: GARCH effect (volatility persistence)

### GJR-GARCH(1,1)
Extends GARCH with a leverage term:

σ²ₜ = ω + (α₁ + γ₁·I[εₜ₋₁<0])ε²ₜ₋₁ + β₁σ²ₜ₋₁

- **γ₁**: leverage parameter — captures asymmetry (negative shocks increase volatility more)

---

## 🔧 Troubleshooting

| Problem | Solution |
|---|---|
| `API Offline` badge | Run `Rscript start.R` in terminal |
| Package install fails | Run `Rscript R/install_packages.R` separately |
| Yahoo Finance data error | Check ticker symbol and internet connection |
| Slow first analysis | Normal — R needs to load packages into memory |
| CORS error in browser | API must be running on port 8000 |

---

## 📄 License

MIT — free for academic and personal use.
