# MaiTaste Chart Preview

Standalone maimai/simai chart preview and hand-mark review tool.

## Usage

1. Use Chrome or Edge to open `chart-preview.html` directly.
2. Select a chart project folder containing:
   - `maidata.txt` (or `maidata(reviewed).txt`)
   - `track.mp3`
   - `bg.png` or `bg.jpg`
3. Settings are saved to the project's `config.json`.
4. Reviewed charts are written to `maidata(reviewed).txt`.

## Repository notes

- Web application source: `chart-preview.html`, `chart-preview.js`.
- Project skill: `.dsh/skills/simai-chart/`.
- Runtime assets: `assets/` and `参考资料/Skin`, `参考资料/SFX`.
- Large reference charts, temporary browser profiles, probe scripts and local reference repositories are intentionally ignored.
- Image/audio/video binaries are managed with Git LFS. Run `git lfs install` after cloning.
