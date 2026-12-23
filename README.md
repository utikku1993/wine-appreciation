# The Cellar Book

An offline wine appreciation app: a full course, and a private tasting journal. Plain HTML, CSS and JavaScript with no build step,
no dependencies and no server-side code. Notes and progress stay in the browser's private storage on your device.

- **Course**: 32 lessons in seven units, each with a short quiz, from looking at colour to collecting. Seven glasses fill as you progress.
- **Library**: 18 icon wines, 36 grapes, 36 regions, 11 styles and a glossary, all searchable.
- **Tasting**: a guided tasting in five steps. It suggests which grapes your wine resembles and keeps your notes.
- **Table**: wine for 36 dishes, with a vegetarian filter.

## Commands
    npm test        # content, links, journal and backup
    npm run check   # size budget, no network calls, CSP, offline cache list
    npm run bump    # new version number: run before pushing a change to app/
    npm run serve   # http://localhost:8080

Pushing to `main` runs both checks and publishes `app/` to GitHub Pages.

## Installing on a phone
Open the published address, then choose *Add to Home Screen* (Safari: Share menu; Chrome: menu). It then works offline.

## Photos
From Wikimedia Commons under open licences, resized. Author, licence and source are shown with each photo and listed in `app/js/photos.js`.
`scripts/photos_find.py` collects candidates and `scripts/photos_export.py` adds the chosen ones.

Fonts: Bodoni Moda and EB Garamond, SIL Open Font License (`app/fonts/`). Enjoy wine in moderation.
