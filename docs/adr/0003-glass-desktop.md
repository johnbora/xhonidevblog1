# The Home Screen Is a Glass Desktop

The home screen was an hourglass with the site's sections hidden in a lens behind it. Four pages had no visible link. It is now a desktop: seven company folders, a dock for everything else, and one glass window.

## Rules

- A company folder opens its **Planet** in the window. The visitor turns it by hand. Each record of the company (what it does, its systems, its tools) has a mark on the planet and a line beside it; choosing one finds the other.
- The planet is seen from **low orbit**: the eye flies in from far off, the planet fills the view with cloud and air, and the records stand on glass beside it. Each planet also has a page, `/companies/<company>/`, with the same view, to share.
- Each planet acts out its company's mission, products and way of working. McLean's Hearth brings heat, so its ice is thawed round a fire for each record. Silver Properties is a brokerage near Washington, so it is a planned city with an obelisk for each closed transaction; no real client, address or price appears. Antlerthorne takes its cues from the Scottish Highlands, so tartan lies over its hills, with baronial tower houses at the records, antlers on the moor and pines in the glens. ALTUS Mare makes sea charts, so a fast sea runs under a chart that holds still: the Mediterranean coast, the Albanian part of it heavier, and the winds of a portolan chart from a compass rose at each record.
- Water that moves is the one surface worked out as it is drawn (`waves` in `shaders.ts`): five sines and a map read twice, short enough for Direct3D. Its clock stops with the movement switch.
- The planet can be turned without a hand on it: it takes focus, arrow keys turn it, plus and minus go closer and farther.
- What stands on a planet is drawn as shapes in front of the same camera (`standing.ts`), not painted on the ground.
- One can land on McLean's Hearth (`landing.ts`, `ground.ts`), by a stone hearth that is shapes and light worked out once in `refuge.ts`. The planet's zoom ends in cloud and the landing begins in it, so the two pictures need not match. Adding a log is the company's act in the visitor's hand: more fire, more thawed ground.
- Every folder is also a plain link to a full page, so the desktop works without scripts, with a modifier key and for search engines.
- One window at a time. `?open=<pane>` addresses it. The older `?ring=` and `?spec=` addresses still work.
- While the window is open the desktop under it is inert and its planets rest.
- The top bar holds the name, Contact, search, movement and sound. Inner pages add one word, Desktop. There is no footer; About, Privacy, the feed and the server page are in the About folder.
- The wallpaper holds still, so the glass over it costs one blur.
- A planet is a still picture first, then a turning one. Its surface comes as a finished map file (`public/planets/`, made by `scripts/planets/bake.ts`; the still pictures by `stills.ts`); the visitor's machine never works it out.

## Considered Options

- **Surfaces worked out in the browser (tried, dropped):** no files to load, but Direct3D took a minute to build the program on an RTX 3090, with the page frozen and plain balls in the folders.
- **Several windows at once (rejected):** each open planet is a full-size picture to draw every frame, and older laptops cannot hold two.
