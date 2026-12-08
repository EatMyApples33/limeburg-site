# Limeburg Studio website

Static site for Limeburg Studio: a home page with a playable mini Munch, the games, Meet the Munchers and music, plus the privacy policy, terms and data deletion pages that Google Play and AdMob need.

**Managed from Librex Creator › 🌐 Website.** It edits `site.json` (which games show, their status, text and screenshots, and the Munchers), renders the pictures from the games' voxel models, and builds the generated parts of `index.html` (between the `<!-- site:… -->` markers; don't edit those by hand). Everything else in the pages is hand-written.

- `index.html`, `privacy.html`, `terms.html`, `delete-data.html`
- `assets/style.css`, `assets/site.js` (mini game, wandering critters, music, sounds, coins)
- `assets/img`: critters, food and logo rendered from the games' models; `assets/img/games`: store screenshots copied from each game's `exports/store`
- `assets/audio/snowfall-meadow.mp3`: Munch Isles menu music, played from the visitor's first tap
- `assets/fonts`: Fredoka and Lilita One (SIL Open Font License)

Hosted on GitHub Pages at https://limeburg.librex.ch (`CNAME` file; DNS CNAME `limeburg` -> `eatmyapples33.github.io` at the librex.ch DNS). `site.json` stays local (gitignored).

Preview: Librex Creator › Website › 👁 Preview, or `python3 -m http.server 8812` in this folder and open http://127.0.0.1:8812/
