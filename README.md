# MaiTaste Chart Preview

Standalone maimai/simai chart preview and hand-mark review tool.

## Usage

1. Use Chrome or Edge to open `src/chart-preview.html` directly.
2. Select a chart project folder containing:
   - `maidata.txt` (or `maidata(reviewed).txt`)
   - `track.mp3`
   - `bg.png` or `bg.jpg`
3. Settings are saved to the project's `config.json`.
4. Reviewed charts are written to `maidata(reviewed).txt`.

## Repository notes

- Web application source: `src/chart-preview.html`, `src/chart-preview.js`.
- Project skill: `.dsh/skills/simai-chart/`.
- Runtime assets: `assets/skin`, `assets/sfx`, `assets/intro`, `assets/fx`.
- Local reference material: `reference/` (ignored by Git).
- Generated artifacts and probe scripts: `.local/` (ignored by Git).
- Image/audio/video binaries are managed with Git LFS. Run `git lfs install` after cloning.
