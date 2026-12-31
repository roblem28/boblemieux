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

Free Hive listens on 8765, or the first free port in 8766-8775. The page probes all of them and uses the first that answers `{"v":1,...}`; plan/install/connect/disconnect_all go to that same port.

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

## Coach ("Hi, I'm Bob. Where would you like to go today?")

The loop is greet, guide, teach, learn, prod, reward. `plan.js` holds the possibility paths and the fallback planner.

- **Greet + show what we can do:** with no goal yet, the coach shows 3-4 possibility paths (`DREAMS`) picked to fit
  what the person already has, plus one wild card far from it. Each path cycles as a glowing gold route on the map;
  hovering a card holds it. Each card shows a stretch badge (good first / real / big). They pick one or type their own.
- **Their own words:** `POST http://127.0.0.1:8765/api/plan {"text": "..."}` -> `{"atoms": [ids in order], "steps": {"id": "first step text"}}`.
  When Free Hive isn't running, `planLocal()` maps words to atoms.
  `/api/skills` may also carry `"style": "gentle" | "steady" | "bold"`.
- **Guide + teach:** the coach leads with one card, "Our next step", for the first plan atom that isn't green, with
  a 30-60 minute step (`FIRST_STEP`), what the tool is in plain words, and a link. Atoms already started get a harder
  "stretch it" step. The plan list shows done / now / later.
- **Learn:** `readPerson()` sets the voice and pace (gentle, steady, bold) from how much is green, how fast things
  turn green, being stuck, and picking the wild card. Free Hive can override it with `"style"` in `/api/skills`.
- **Prod:** after 4 days without activity (live only) a nudge; after 3 days on one step, a "Copy a help note" button
  that writes a ready-to-paste note for a free AI chat.
- **Reward:** atoms that turn green burst into sparks with a toast, and the coach keeps a "this week we turned N green" recap.
- A side road (dashed purple) appears only right after a win, or always for bold people.

## Idea cloud

People think in bursts. The Idea cloud box takes a whole ramble; `splitIdeas()` cuts it into separate ideas, each
becomes a gold star orbiting the molecule, linked to the tools it needs. When two ideas need the same tools the coach
offers to combine them. "Make this our path" turns one into the goal; the old goal goes back into the cloud.
Ideas live in the browser's localStorage only.

## Assisted sign-up (Free Hive does the work, with approval)

| Call | Free Hive does |
|---|---|
| `POST /api/install {"atom": id}` | Shows its own approval screen, then installs the free app (winget on Windows). |
| `POST /api/connect {"atom": id}` | For an account they already have: approval screen ("Connect your Kaggle? Only used to train your model"), then official sign-in where one exists, otherwise one pasted key. Stored in Windows Credential Manager, scoped and short-lived where possible. |
| `POST /api/disconnect_all` | Revokes/deletes every stored token and key. Also runs on an auto-forget timer. |

The page never sees a password or key, and nothing goes to boblem.com. New accounts are always made by the person
(terms, email check, CAPTCHA); atoms with an age rule show "Ask a parent to do this part with you". Done is detected
from `/api/skills` (`installed` / `connected`), and the coach moves on by itself.

## Check it locally

```powershell
cd C:\Users\roble\Projects\boblemieux\public
python -m http.server 8766 --bind 127.0.0.1
start http://127.0.0.1:8766/tools/free-molecule/?demo
```

Click **Play a demo month** to watch atoms turn yellow and green on their own and the coach move.
