# Millipede Web (PWA)

A simple, fast, 100% offline unit converter Progressive Web App powered by the Millipede conversion engine. Zero dependencies, zero build step.

## Features
- **7 Categories & 45 Units:** Length, Weight, Temperature, Volume (US & Imperial), Area, Pressure, and Torque.
- **Direct Input + Helper Keys:** Type directly into any unit box (supports decimals, fractions like `2 3/8`, feet-inches like `5' 11 1/2"`, and pounds-ounces like `4 lb 8 oz`), plus a compact bar of non-number helper keys (`C`, `±`, `x/x`, `ft' in"`, `lb oz`, and quick fraction buttons `/2`–`/128`).
- **Precision Defaults:** Defaults to `1/64"` fraction cap and `6` decimal places (automatically bumps to `8` decimals when `1/128"` is selected) (configurable in Settings).
- **Theme-Matched Dropdowns:** Custom rounded dropdown menus for categories, units, and settings that match Light and Dark themes across all browsers.
- **Smart Paste & Quick Copy:** Paste values with units anywhere on the page, or hover/click to copy decimals or fractions.
- **100% Offline PWA:** Works without internet and installs to desktop or mobile home screens.

## Deploy to Vercel via GitHub
1. Push the contents of this folder to a GitHub repository (with `index.html` at the root).
2. In Vercel, click **Add New → Project**, select your repo, leave **Framework Preset** as **Other**, and click **Deploy**.
