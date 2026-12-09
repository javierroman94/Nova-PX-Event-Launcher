'use strict';
// Temas del launcher. Los 4 primeros viven en styles.css y «contraste» (alto contraste) en workspace.css; los demás se añadieron en 1.0.64.
const BASE = ['nova', 'dark', 'light', 'oled', 'contraste'];
const EXTRA = [
  {
    "id": "catppuccin",
    "name": "Catppuccin",
    "accent": "#cba6f7"
  },
  {
    "id": "tokyonight",
    "name": "Tokyo Night",
    "accent": "#7aa2f7"
  },
  {
    "id": "dracula",
    "name": "Dracula",
    "accent": "#bd93f9"
  },
  {
    "id": "rosepine",
    "name": "Rosé Pine",
    "accent": "#ebbcba"
  },
  {
    "id": "synthwave",
    "name": "Synthwave",
    "accent": "#ff2fb9"
  },
  {
    "id": "cyberpunk",
    "name": "Cyberpunk",
    "accent": "#fcee0a"
  },
  {
    "id": "sakura",
    "name": "Sakura",
    "accent": "#e0679a"
  },
  {
    "id": "deepdark",
    "name": "Deep Dark",
    "accent": "#2ee6d6"
  },
  {
    "id": "nether",
    "name": "Nether",
    "accent": "#ff6a2b"
  },
  {
    "id": "end",
    "name": "The End",
    "accent": "#b86bff"
  },
  {
    "id": "eclipse",
    "name": "Nova Eclipse",
    "accent": "#e8334a"
  },
  {
    "id": "vicesunset",
    "name": "Vice Sunset",
    "accent": "#ff3d8b"
  },
  {
    "id": "xp",
    "name": "Windows XP",
    "accent": "#245edb"
  },
  {
    "id": "win7",
    "name": "Windows 7 Aero",
    "accent": "#3b9be0"
  }
];
const ALL = [...BASE, ...EXTRA.map((t) => t.id)];
module.exports = { BASE, EXTRA, ALL };
