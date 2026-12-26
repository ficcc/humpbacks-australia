# Humpback whales around Australia

**Visit the site: https://ficcc.github.io/humpbacks-australia/**

A free website that shows where humpback whales are being seen around Australia, follows real satellite-tagged journeys to Antarctic waters, lets children aged 7 to 12 follow one real whale's journey and play their way along it, and gives every recognised or tagged whale a page of its own. Every fact links to its source.

It is one of the [Australian Animal Stories](https://ficcc.github.io/bush-and-burrow/).

## What it shows

- **The front page**: a humpback in 3D to spin around. Tap a part to see what it does and how we know. Below it are the seven chapters of its story, and more to play. Devices without 3D get a picture and the same words.
- **One whale's journey** (`journey.html`): scroll along the real path of one tagged whale, from Queensland to Antarctic waters, October 2010 to January 2011, in seven chapters. On the way, measure a whale with a rope, count your breaths, catch krill in a ring of bubbles, race the whale for a week, hear a real song and match a tail. Every part says how we know.
- **The travelling song** (`song.html`): listen to real recordings from Queensland, near Antarctica and New Caledonia, work out whose song it is, then mix your own from real pieces.
- **Beat the forecast** (`forecast.html`): guess when people report humpbacks near five places, then see our own forecast and what really happened. Each season’s forecast is locked on 1 May and marked in public. Below it are two things we found in the reports ourselves.
- **The living map** (`map.html`): sightings from iNaturalist and Happywhale, day by day. Past satellite tracks and the government's important areas can be switched on.
- **Meet the whales** (`whales.html`) and their profiles: `whale.html#tag=98129` for a satellite-tagged whale, `whale.html#id=46009` for one recognised from photos.
- **Research and sources** (`research.html`): what is known, how sure it is, and where it comes from.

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

The same run counts well placed reports by week for the forecast page. The first good run from 1 May each year also saves that season’s forecast in `content/forecasts.json`. Never edit that file: it is what makes the forecast fair. The sums are in `shared/forecast.ts`. Our own findings were worked out once with `npx tsx scripts/findings.ts <data folder>`. If you run it again, update the words in `site/forecast.html` too.

GitHub can pause scheduled workflows in a repository with no activity for 60 days. If the page says its data is old, open the Actions tab and switch the workflow back on.

## Where things are

| Folder | What is in it |
|---|---|
| `collector/` | Fetches, checks and stores sightings |
| `layers/` | Makes the coast, track and area files. Run by hand with `npm run layers` |
| `content/` | Facts, sources and the "right now" sentences |
| `site/` | The website |
| `shared/` | Types, dates, places and geometry used by both |

To change a fact, edit `content/facts.json`, open the source, and update `checked`. The children's facts are in `content/story.json`, `content/dive.json`, `content/whale.json` and `content/travel.json`, and their short wording is in `site/journey.html`, `site/index.html` and `site/song.html`. Every date and distance in the story is typed on the page and checked against the real track by `tests/unit/story-words.test.ts`, so a wrong one fails the tests. If the whale's shape changes, take its pictures again with `npx tsx scripts/card-pictures.ts`. The pieces of the travelling song were cut once from four published recordings, with `layers/song_pieces.py`; the daily job never does this.

The site is made for browsers from early 2022 on, such as those on iPhones that stop at iOS 15. `tests/e2e/old-browsers.spec.ts` looks at every page as they show it. Visitors who ask their device for less motion get the same words and activities on a still page. Nothing is collected from anyone, and no sound plays until it is asked for.

## Privacy

No names of observers or photographers are stored. For each sighting the site keeps only its source, ID, date, rounded position, how exact that position is, licence and, when known, the whale's number. Records link to the original page. When a record is deleted at its source, it leaves this site and the current data at the next refresh.

## Licences

The code is under the MIT licence. The 3D whale is drawn with [three.js](https://threejs.org), also under the MIT licence. Its shape is our own: an illustration made from sums and checked against published measurements, not a scan of a real whale. The lettering is Source Serif 4 and Source Sans 3, under the SIL Open Font License. A build puts the licences of the lettering and of three.js beside the pages, in `licences.txt`. The data belongs to its contributors and keeps its own licences: see [DATA-LICENCES.md](DATA-LICENCES.md). Many records are for non-commercial use only.
