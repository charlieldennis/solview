# Solview demo

A clickable demo of Solview for a fictional 100 MW solar farm with a 50 MW / 100 MWh battery. Everything is simulated. One self contained page, no outside requests.

## Source (build/src)

- `data.js`: the site and one simulated day at five minute intervals. `calc()` is the single source for every number.
- `parts.js`: the six cutaway models on Predictive. `leads.js`: Predictive, Performance, Market, Alarms, Approvals, Assets, Portfolio.
- `core.js`: live values, charts, navigation. `pages.js`: every page and record. `scn.js`: the five scenarios. `twin.js`: 3D site and power flow.

    node build/build.js        # writes public/index.html
    node build/tests/all.js    # Playwright, three screen sizes

## Hosting

The demo opens with no sign in. The only secret it needs is `FLY_API_TOKEN`. To put it behind an access code, set `REQUIRE_CODE` to "true" in `fly.toml` and add the `DEMO_CODE` and `SESSION_SECRET` secrets. Analytics are off unless `GA_ID` is set. Pushing to `main` deploys to the Fly app `solview-demo` in Sydney. The workflow attaches solview.rackview.io.
