# Ebetsu Horizon

A browser-based 3D driving experience set in a stylized Hokkaido / Jozankei area.

**Saito Studios** · New Year 2027 build

## Features
- Drive a Honda Integra DC2 Type R on Hokkaido-inspired roads
- Two mountain passes, two cities, a small highway, rice fields, sea, forest and cherry mountain landmark
- Temples, shrines, churches, a government hall, shops, vending machines, a railway with level crossings
- Loading screen, title screen and options (graphics, view distance, auto optimize)
- Day / dusk / night cycle + quality presets
- UI in English / 日本語 / Español
- Chase + cockpit cameras
- Traffic AI, Japanese road signs, vending machine

## Controls
| Key | Action |
|-----|--------|
| W / ↑ | Accelerate |
| S / ↓ | Brake / Reverse |
| A D / ← → | Steer |
| C | Toggle camera |
| T | Cycle time of day |
| G | Cycle graphics quality |

Garage (in the menu): Integra Type R, Silvia S13, Corolla AE86, Horizon GT, with paint, rims, rear wing and underglow.
| R | Reset car |
| Esc | Menu |
| M | Sound on / off |
| Space | Handbrake / drift |
| G | Cycle graphics (includes Potato for weak computers) |

## Run locally
```bash
# any static server
python -m http.server 8000
# then open http://localhost:8000
```

Or just open the GitHub Pages link once enabled.

## Tech
- Three.js r160
- Procedural terrain, roads & scenery
- GLTF car / sign models
- Custom loading screen

Happy New Year 🎉
