// "What would you like to do?" -> a path across the molecule.
// Free Hive plans it with its AI when it's running (POST /api/plan). This built-in matcher is the fallback.
import { ATOMS, GROUPS } from "./data.js";

// Words people use -> atoms that help. Checked in order; every match adds its atoms.
const WORDS = [
  [/\b(game|games|level|platformer|shooter|rpg)\b/, ["godot", "krita", "audacity", "itch"]],
  [/\b(3d|three d|model|sculpt|animation|animate|character)\b/, ["blender"]],
  [/\b(roblox)\b/, ["roblox", "blender"]],
  [/\b(minecraft|voxel|blocky|cube)\b/, ["magicavoxel"]],
  [/\b(robot|robots|robotic|motor|motors|servo)\b/, ["tinkercad", "arduino", "rpi", "python"]],
  [/\b(plant|plants|water|garden|sensor|sensors|temperature|moisture|light up|led|leds|blink)\b/, ["wokwi", "arduino"]],
  [/\b(drone|car|rc)\b/, ["arduino", "rpi"]],
  [/\b(video|youtube|film|movie|vlog|tutorial)\b/, ["obs", "resolve"]],
  [/\b(stream|streaming|twitch)\b/, ["obs"]],
  [/\b(song|songs|music|beat|beats|rap|band)\b/, ["musescore", "lmms", "audacity"]],
  [/\b(podcast|voice|record|recording|sound|sounds)\b/, ["audacity"]],
  [/\b(website|web site|site|webpage|web page|blog|portfolio)\b/, ["vscode", "github", "netlify"]],
  [/\b(app|phone|android|iphone)\b/, ["appinventor"]],
  [/\b(ai|chatbot|chat bot|assistant|bot)\b/, ["ollama", "python", "huggingface"]],
  [/\b(talk|talks|talking|speak|speaks|speech|voice assistant|alexa|siri)\b/, ["whisper", "piper", "ollama"]],
  [/\b(train|training|machine learning|ml|neural)\b/, ["kagglelearn", "python", "kaggle", "huggingface"]],
  [/\b(image|images|picture|pictures|art|draw|drawing|paint|painting|comic|comics)\b/, ["krita"]],
  [/\b(ai art|generate|generated)\b/, ["comfyui"]],
  [/\b(photo|photos|edit photos)\b/, ["photopea", "gimp"]],
  [/\b(logo|sticker|stickers|icon|icons|t-shirt|shirt)\b/, ["inkscape"]],
  [/\b(poster|flyer|slides|presentation)\b/, ["canva"]],
  [/\b(3d print|3d-print|print|printer|part|bracket|case)\b/, ["tinkercad", "cura", "libmaker"]],
  [/\b(laser|cut|wood|sign)\b/, ["inkscape", "fablab"]],
  [/\b(circuit|board|pcb|electronics|solder)\b/, ["wokwi", "kicad"]],
  [/\b(code|coding|program|programming|learn to code)\b/, ["scratch", "python"]],
  [/\b(python)\b/, ["thonny", "python"]],
  [/\b(map|maps|town|city|neighborhood)\b/, ["osm", "qgis"]],
  [/\b(space|planet|planets|stars|star|moon|mars|nasa|rocket)\b/, ["nasa", "stellarium"]],
  [/\b(weather|storm|rain|snow)\b/, ["noaa", "python"]],
  [/\b(earthquake|earthquakes|volcano)\b/, ["usgs", "jupyter"]],
  [/\b(data|chart|charts|graph|graphs|science fair|experiment)\b/, ["jupyter", "datagov"]],
  [/\b(math|algebra|geometry)\b/, ["khan", "desmos"]],
  [/\b(physics|chemistry)\b/, ["phet"]],
  [/\b(server|always on|24\/7|host)\b/, ["oracle", "python"]],
  [/\b(sell|selling|business|shop|store|money|earn)\b/, ["itch", "score"]],
  [/\b(book|books|read|reading|story|stories|write|writing)\b/, ["libby", "gdocs"]],
  [/\b(notes|study|homework|school)\b/, ["notebooklm", "obsidian"]],
  [/\b(radio|ham)\b/, ["hamradio"]],
  [/\b(college|degree|class|classes|course|courses)\b/, ["cs50", "mitocw"]],
  [/\b(friends|together|club|team|help|mentor)\b/, ["discord", "mentors"]],
];

// Rough order work happens in: learn and plan, make the pieces, build, wire it up, share it.
const STAGE = { learn: 0, schools: 0, library: 0, organize: 1, science: 1, data: 1, people: 9, ai: 2, make: 2,
  engineer: 2, local: 3, build: 3, compute: 4, code: 4, hw: 4, world: 5, servers: 6, ship: 7 };

// Small, finishable first steps (30-60 minutes).
export const FIRST_STEP = {
  blender: "Make a low-poly tree or a spinning cube in Blender (search \"Blender beginner low poly\").",
  godot: "Follow Godot's \"Your first 2D game\" tutorial in the docs: a player that moves and dodges.",
  krita: "Draw one character or object for your project in Krita, on a transparent background.",
  audacity: "Record 3 sound effects with your phone or mic and trim them in Audacity.",
  itch: "Make a free itch.io page for your project, even before it's done.",
  tinkercad: "In Tinkercad Circuits, build the \"blink an LED\" starter and press Start Simulation.",
  wokwi: "Open Wokwi, start an Arduino Uno project, and make an LED blink.",
  arduino: "Install the Arduino IDE and open File > Examples > Basics > Blink.",
  rpi: "Flash Raspberry Pi OS with Raspberry Pi Imager and boot the Pi.",
  python: "Install Python and write a 5-line program that asks your name and says hi.",
  thonny: "Install Thonny and run a program that counts to 10.",
  scratch: "Make a sprite that moves with the arrow keys in Scratch.",
  obs: "Record a 1-minute screen video with OBS.",
  resolve: "Cut a 30-second video in DaVinci Resolve and add music.",
  musescore: "Write an 8-bar melody in MuseScore and play it back.",
  lmms: "Make a 4-bar drum beat in LMMS.",
  vscode: "Install VS Code and make an index.html that says hello.",
  github: "Make a GitHub account (13+) and a new public repository.",
  netlify: "Drag a folder with your index.html onto Netlify Drop to put it online.",
  appinventor: "Build App Inventor's \"HelloPurr\" app and run it on a phone.",
  ollama: "Install Ollama and chat with a small model (ollama run llama3.2:1b).",
  huggingface: "Browse Hugging Face for a model that does what you want and read its card.",
  whisper: "Turn a 30-second voice recording into text with Whisper.",
  piper: "Make Piper say a sentence in a voice you like.",
  comfyui: "Install ComfyUI and generate one picture with the default workflow.",
  photopea: "Open a photo in Photopea and remove the background.",
  inkscape: "Draw a simple logo in Inkscape and export it as PNG.",
  canva: "Make a one-page poster for your project in Canva.",
  cura: "Load a model in Cura and slice it to see how long it would take to print.",
  kagglelearn: "Do the first lesson of Kaggle Learn's Python course.",
  kaggle: "Open a Kaggle notebook and run the first cell.",
  nasa: "Get a free NASA API key and show today's space picture (APOD).",
  stellarium: "Find tonight's planets in Stellarium.",
  noaa: "Look up the forecast for your town with the weather.gov API.",
  usgs: "Open the USGS earthquake map and find the biggest quake this week.",
  osm: "Find your street on OpenStreetMap and see what's missing.",
  qgis: "Load OpenStreetMap in QGIS and zoom to your town.",
  jupyter: "Open a notebook (Colab works) and make your first chart.",
  khan: "Do one Khan Academy lesson on the topic you need.",
  desmos: "Graph y = x² in Desmos and add a slider.",
  libby: "Add your library card to Libby and borrow a book on your topic.",
  discord: "With a parent, join the official server for your tool and read the rules.",
  mentors: "Ask one person who's done this: \"How did you start?\"",
};

export function planLocal(text) {
  const t = " " + text.toLowerCase() + " ";
  const ids = [];
  for (const [re, add] of WORDS) if (re.test(t)) ids.push(...add);
  for (const a of ATOMS) { // a tool named outright
    const n = a.name.toLowerCase().replace(/\s*\(.*\)/, "");
    if (n.length > 3 && t.includes(n)) ids.push(a.id);
  }
  const byId = Object.fromEntries(ATOMS.map(a => [a.id, a]));
  const uniq = [...new Set(ids)].filter(id => byId[id]).slice(0, 7);
  uniq.sort((a, b) => (STAGE[byId[a].g] ?? 5) - (STAGE[byId[b].g] ?? 5));
  return { atoms: uniq, source: "built-in" };
}

export const groupName = g => GROUPS[g]?.name || "";

// Possibility paths: what this can do and be for you. Ordered steps; the coach leads through them.
export const DREAMS = [
  { id: "talkbot", title: "Turn a Raspberry Pi into a robot that talks",
    pitch: "It hears you, thinks with its own AI, and answers out loud. No cloud, no bill.",
    atoms: ["tinkercad", "arduino", "rpi", "python", "whisper", "ollama", "piper"] },
  { id: "game", title: "Ship your own game to your friends this month",
    pitch: "Your characters, your sounds, your world, playable from a link you send them.",
    atoms: ["krita", "audacity", "blender", "godot", "github", "itch"] },
  { id: "myai", title: "Train your own AI on something you love",
    pitch: "Teach a model your favorite thing, then give it a web page anyone can try.",
    atoms: ["kagglelearn", "python", "kaggle", "huggingface", "hfspaces"] },
  { id: "biz", title: "Start a side business with free tools",
    pitch: "A logo, a website, a shop page and a real mentor. Total cost: $0.",
    atoms: ["inkscape", "canva", "figma", "vscode", "github", "netlify", "score"] },
  { id: "film", title: "Make a short film with your own art and music",
    pitch: "Paint it, score it, record the voices, cut it like a pro studio would.",
    atoms: ["krita", "comfyui", "musescore", "lmms", "audacity", "resolve"] },
  { id: "town", title: "Build your town in 3D and walk around it",
    pitch: "Real streets from real map data, turned into a world you can explore.",
    atoms: ["osm", "qgis", "blender", "godot"] },
  { id: "weather", title: "Build a weather station that checks itself against NOAA",
    pitch: "Your sensors, your data, graphed next to the National Weather Service.",
    atoms: ["wokwi", "arduino", "rpi", "python", "noaa", "jupyter"] },
  { id: "server", title: "Run a free 24/7 server for your club",
    pitch: "A bot, a website or a game server that never sleeps, on a free cloud machine.",
    atoms: ["python", "github", "ghactions", "oracle", "discord"] },
  { id: "print", title: "Design something real and 3D-print it",
    pitch: "From an idea to a thing in your hand, using the library's printer.",
    atoms: ["tinkercad", "onshape", "cura", "libmaker"] },
  { id: "college", title: "Get real college credit before high school ends",
    pitch: "Harvard, MIT and your local college, free or close to it.",
    atoms: ["khan", "cs50", "edx", "mitocw", "ccollege"] },
  { id: "space", title: "Track planets and asteroids with real NASA data",
    pitch: "Your own space dashboard, fed by the same data NASA scientists use.",
    atoms: ["stellarium", "nasa", "python", "jupyter", "netlify"] },
  { id: "web", title: "Go from zero code to your own website",
    pitch: "Blocks first, then real code, then a site with your name on it.",
    atoms: ["scratch", "python", "vscode", "freecodecamp", "github", "ghpages"] },
];

// Pick the paths that fit this person: most of what they already have, plus one wild card far from it.
export function pickDreams(levels, n = 4) {
  const fit = d => d.atoms.reduce((s, id) => s + (levels[id] === 2 ? 2 : levels[id] === 1 ? 1 : 0), 0) / d.atoms.length;
  const ranked = DREAMS.filter(d => d.atoms.some(id => levels[id] < 2)) // skip ones already done
    .map(d => ({ ...d, fit: fit(d) })).sort((a, b) => b.fit - a.fit);
  const top = ranked.slice(0, n - 1), wild = ranked.slice(n - 1).sort((a, b) => a.fit - b.fit)[0];
  return wild ? [...top, { ...wild, wild: true }] : top;
}

// Streams of thought: split a ramble into separate ideas.
export function splitIdeas(text) {
  return text
    .replace(/\b(and also|also|plus|oh and|and then|what if|maybe|or maybe|another idea|another one)\b/gi, "\n")
    .split(/[\n;•]+|(?<=[.!?])\s+/)
    .map(t => t.replace(/^[\s,\-–—:]+|[\s,.!?]+$/g, "").replace(/^(and|or|but|so|i want to|i wanna|i'd like to|we could)\s+/i, ""))
    .filter(t => t.split(/\s+/).length >= 2 || t.length >= 6);
}
// Two ideas fit together when they need the same tools.
export function overlap(a, b) {
  const A = new Set(a), shared = b.filter(x => A.has(x));
  const j = shared.length / new Set([...a, ...b]).size;
  return { shared, j };
}

// Assisted sign-up. Free Hive does the work on the person's own computer, always behind its own approval screen:
// installs free software (winget on Windows), and connects accounts the person already has (official sign-in
// where it exists, otherwise one pasted key, kept in Windows Credential Manager and wiped when they're done).
// The page never sees a password or key. New accounts are always made by the person, with a parent if needed.
export const ACCOUNT = new Set(["claude", "chatgpt", "gemini", "aistudio", "notebooklm", "mscopilot", "lechat", "perplexity",
  "copilot", "huggingface", "colab", "kaggle", "lightning", "codespaces", "oracle", "cfworkers", "hfspaces", "ghactions",
  "github", "ghpages", "netlify", "cfpages", "vercel", "itch", "figma", "canva", "tinkercad", "onshape", "fusion", "wokwi",
  "nasa", "census", "osm", "codeorg", "freecodecamp", "exercism", "kagglelearn", "edx", "coursera", "ghstudent", "libby",
  "hoopla", "kanopy", "linkedinlearning", "discord", "gdocs", "roblox", "unity", "unreal", "scratch", "khan"]);
export const INSTALL = new Set(["blender", "godot", "unity", "unreal", "vscode", "python", "git", "thonny", "krita", "gimp",
  "inkscape", "audacity", "obs", "resolve", "kdenlive", "lmms", "musescore", "ollama", "lmstudio", "jan", "comfyui", "arduino",
  "freecad", "kicad", "cura", "qgis", "stellarium", "obsidian", "libreoffice", "fusion", "magicavoxel", "roblox"]);
