# Hellas · CF-Server-Monitor theme

An Ancient-Greek editorial theme for [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor/): marble ground, terracotta accent, ink line-drawn charts, meander dividers, an Ionic capital on the detail page, Roman-numeral server indices. A dark "red-figure" variant follows `preferred_theme`.

- Uses only `/api/config`, `/api/servers`, `/api/server`, `/api/history/all`, `/api/ws`, `/api/theme_options`
- No REST polling; WebSocket `batchUpdate` merged incrementally, rendering throttled to 1/s
- Built output (`index.html` + `assets/`) lives on the `dist` branch

**Install:** Admin → Appearance → Theme URL: `https://github.com/jiuyang5354/cfsm-theme-hellas/tree/dist`

**Build:** `npm install && npm run build`
