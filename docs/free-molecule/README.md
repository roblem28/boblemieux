# Bob's Free Molecule

`public/tools/free-molecule/` is a static three.js page served at https://boblem.com/tools/free-molecule/.
Free Hive is the nucleus; 18 clusters (AI, Local AI, Compute, Free servers, Code, Ship, Games & 3D, Make,
Design & engineer, Hardware, Science & math, Open data, Learn, Real schools, Library card, Physical world,
People, Organize) hold 113 free things, joined by 186 bonds that say how two of them work together.

| File | What |
|---|---|
| `data.js` | Atoms, clusters, bonds, missions, demo profile. Edit here to add a tool. Free-tier facts checked 2026-12-14. |
| `app.js` | Layout, rendering, auto levels, coach. |
| `index.html`, `style.css` | Page and look (same palette as Bob's Molecule). |

## How atoms get their color

The user never marks anything. On load the page asks the Free Hive starter app on the same computer:

```
GET http://127.0.0.1:8765/api/skills
```

```json
{
  "v": 1,
  "tools": {
    "blender": { "installed": true, "uses": 12, "projects": 1, "quiz": 0.9,
                 "last_used": "2026-12-14T19:30:00Z", "last_event": "finished your first Blender model" },
    "kaggle":  { "connected": true, "uses": 3 }
  },
  "missions_done": ["game3d"]
}
```

Keys under `tools` are atom ids from `data.js`. Every field is optional.

- **Green** (you know it): `projects >= 1`, or `quiz >= 0.8`, or `uses >= 10`.
- **Yellow** (learning): installed, connected, used at least once, or any quiz score.
- **Red** (new to you): anything else.
- A finished mission (`missions_done`) adds one project to each of its atoms.

The page re-polls every 20 s. When an atom moves up, it shows a toast and the coach updates.
If Free Hive isn't running, the page shows a demo profile (`DEMO_SKILLS` in `data.js`). `?demo` forces it.

**Free Hive side:** the endpoint must send `Access-Control-Allow-Origin` for `https://boblem.com`, and answer
the `OPTIONS` preflight with `Access-Control-Allow-Private-Network: true`, or Chrome blocks an https page
from reading localhost.

## Coach

- **Usual next step:** a neighbor of your most recent atom that isn't green yet, favouring the same cluster,
  atoms already started, and atoms bonded to things you know. Drawn as a solid cyan path.
- **Road less traveled:** a red atom in a cluster you haven't touched, at most two bonds away, preferring a
  direct cross-cluster bond. Drawn as a dashed purple path.

## Check it locally

```powershell
cd C:\Users\roble\Projects\boblemieux\public
python -m http.server 8766 --bind 127.0.0.1
start http://127.0.0.1:8766/tools/free-molecule/?demo
```

Click **Play a demo month** to watch atoms turn yellow and green on their own and the coach move.
