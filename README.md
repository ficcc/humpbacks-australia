# Humpback whales around Australia

**Visit the site: https://ficcc.github.io/humpbacks-australia/**

A free website that shows where humpback whales are being seen around Australia, follows real satellite-tagged journeys to Antarctica, and gives every recognised or tagged whale a page of its own. Every fact links to its source.

## What it shows

- **One whale's journey**: a real path from Queensland to Antarctic waters, October 2010 to January 2011.
- **The living map**: sightings from iNaturalist and Happywhale, day by day. Past satellite tracks and the government's important areas can be switched on.
- **Whale profiles**: `whale.html#tag=98129` for a satellite-tagged whale, `whale.html#id=46009` for one recognised from photos.
- **Research and sources**: what is known, how sure it is, and where it comes from.

## What it does not show

- Live positions. The tagged journeys are from 2008 to 2011.
- A count of whales. Sightings show where people look.
- Routes between photos. Nobody knows them, so they are never drawn.

## Running it

You need Node 22 or later.

```
npm ci
npm run collect    # gets the sightings, takes up to an hour the first time
npm run dev        # opens the site for editing
npm run build      # writes the finished site to dist/
```

Checks: `npm run typecheck`, `npm test`, `npm run e2e` (browser tests) and `npm run check:private`.

## How it updates

A GitHub workflow runs once a day. It collects new records, tests them, replaces the `data` branch, and publishes the site. If a source cannot be reached, or suddenly sends far fewer records, the last good copy stays up, the page says how old it is, and the run is marked as failed so the owner is told.

GitHub can pause scheduled workflows in a repository with no activity for 60 days. If the page says its data is old, open the Actions tab and switch the workflow back on.

## Where things are

| Folder | What is in it |
|---|---|
| `collector/` | Fetches, checks and stores sightings |
| `layers/` | Makes the coast, track and area files. Run by hand with `npm run layers` |
| `content/` | Facts, sources and the "right now" sentences |
| `site/` | The website |
| `shared/` | Types, dates, places and geometry used by both |

To change a fact, edit `content/facts.json`, open the source, and update `checked`.

## Privacy

No names of observers or photographers are stored. For each sighting the site keeps only its source, ID, date, rounded position, how exact that position is, licence and, when known, the whale's number. Records link to the original page. When a record is deleted at its source, it leaves this site and the current data at the next refresh.

## Licences

The code is under the MIT licence. The data belongs to its contributors and keeps its own licences: see [DATA-LICENCES.md](DATA-LICENCES.md). Many records are for non-commercial use only.
