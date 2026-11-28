# MahoyoREbuild

*WITCH ON THE HOLY NIGHT* (*Mahou Tsukai no Yoru*, the 2022 HD remake) rebuilt to play in a web browser, on Android, and as an app on Windows. It runs on the engine of [TsukiREbuild](https://github.com/waifwu/TsukiREbuild), the Tsukihime remake's port: the two games share HuneX's engine and their scripts are the same language, so this port decompiles Mahoyo's own scripts into the commands that engine already plays, and shows the game's own pictures, voices, music and movies. Wherever the port has to decide how something looks, sounds or moves, the answer is taken from the game itself.

It plays in **Brazilian Portuguese** (the GMR VN Translations fan translation), **English**, **Japanese**, **Simplified Chinese** (`简体中文`) and **Traditional Chinese** (`繁體中文`).

> An unofficial, non-commercial fan project, not affiliated with TYPE-MOON, Aniplex or Nintendo. Please support the official release.

**Status: complete.** The whole story, all five languages, the opening launcher, save export/import (including PC `.sud` and Switch `savedata000`), touch controls, Extras (Archive, CG mode, Sound mode), Tea Time, WIK mode, Ploys speech balloons (`nz1`–`nz6`), original vectorized game fonts with CCIT line-breaking, audio packs and the full test & smoketest suite are integrated. Details of each completed front are in [docs/frentes/](docs/frentes/README.md), and the technical summary is in [CONTINUAR_AQUI.md](CONTINUAR_AQUI.md).

## Contents

- [Play it](#play-it): on your own computer, on Windows, on Android
- [Controls](#controls)
- [How it plays](#how-it-plays): language, saves, the 100% save
- [Under the hood](#under-the-hood): how Mahoyo's scripts run on Tsukihime's engine
- [The repository](#the-repository): what is where, making the assets
- [Credits](#credits)

## Play it

There is no hosted version or download yet. The game's files are copyrighted and are not in this repository: they are made from your own copy of the Steam release (see [Making the assets](#making-the-assets)).

### On your own computer

```bash
python web/server.py 8765
```

Then open http://localhost:8765 in Chrome or Firefox. It needs Python 3, with no packages, and the `web` folder with `web/assets/` made. The browser needs WebGL2, AVIF, Opus and H.264 video.

### On Windows

The same port in a window of its own (Electron), with every file inside it and no connection needed. From `web-dev/desktop`:

```bash
npm install
npx electron-builder --win zip --x64     # out/Mahoyo-win-x64.zip
```

### On Android

`python web-dev/android/build_apk.py` builds `web-dev/android/out/mahoyo.apk`: the whole game in one app, in landscape, played by touch. It needs Android 8 or newer.

## Controls

Mouse and keyboard as in the port it is built on: a click or Enter advances, the right button or Escape opens the system menu, the wheel up opens the backlog, the middle button hides the text. Moving the mouse to the top of the picture brings down the mode panel (rewind, backlog, auto, skip, fast forward, quick save, quick load, voice again). A controller works too: A advances, B goes back, Y opens the menu, X the backlog, R skip, L auto, ZR fast forward while held.

## How it plays

- **Language.** Five languages are supported: `pt` (Português), `en` (English), `ja` (日本語), `zc` (简体中文) and `zt` (繁體中文). The opening launcher and Config's text page switch languages, and `?lang=pt|en|ja|zc|zt` chooses one for a single visit. Portuguese uses the English edition's scripts with the fan translation's lines, interface art, redrawn pictures and diacritic glyphs.
- **Saves.** Bookmarks as the game has them: nine pages of four, and the QUICK page with the quick save and automatic saves, each with its thumbnail, kept in IndexedDB. The opening launcher's Save Data dialog exports and imports the port's JSON backup and imports bookmarks from PC `.sud` files and Switch `savedata000`.
- **Extras, Tea Time, WIK & Ploys balloons.** Extra from the title opens Archive (20 books / 73 entries), CG mode (401 thumbnails / 21 pages) and Sound mode (57 tracks). Chapter intermissions show the Tea Time screen (`X13c`), WIK mode includes the 14-suspect visual selector (`X164`), and `nz1`–`nz6` render their speech balloons (`nz13/19/26`).
- **The 100% save.** Extra → 100% Save (or Save Data on the opening launcher, or `?save100`) marks every line as read, unlocks all Extras, raises every global flag the scripts raise, and fills empty bookmarks from `save100.json`.

## Under the hood

| Piece | Where it comes from |
|---|---|
| Script machine, WebGL2 renderer, text box, audio, motion tracks, effects, keys, preloading, languages | TsukiREbuild (`web/app/js/*.js`), with the few changes Mahoyo needs commented in place |
| `web/app/js/mahoyo/vm.js` | The commands Mahoyo runs its own way: jumps (`JPLB` / `JPSC` / `JPGO`), `PAGE`, `WREL`, four-argument `STBR`, `SNX4`, `STQK`, choices (`SELR` / `SELS`) |
| `web/app/js/mahoyo/main.js` | The port's `main.js` without what is Tsukihime's alone |
| `web/app/js/mahoyo/ui.js`, `web/app/mahoyo.css` | Mahoyo's screens, drawn with the game's own interface art |
| `web/app/js/mahoyo/store.js` | Saves in IndexedDB |

Mahoyo stores its pictures at screen size, so the engine's scale is 1 (Tsukihime's is 1.5); a sprite is its body with its expression drawn over it, placed by the pivot of the game's picture table; the 74 pictures with writing on them keep their four languages stacked, and the renderer shows the block of the language in use. How each of these was read from the game is in [CONTINUAR_AQUI.md](CONTINUAR_AQUI.md).

### Sounds in packs

When `/assets/pack/index.json` is available, the player can load several voices or sound effects with one request. It reads individual files when the index or a pack is unavailable. Run `python web-dev/tools/build_packs.py --check` to verify the files on disk.

### Opening a particular scene

| | |
|---|---|
| `/?script=1_2` | Opens that script by name |
| `/?script=1_2&pc=360` | Runs through to command 360, then plays normally |
| `&mute` | No sound |

## The repository

| Folder | What is in it |
|---|---|
| `web/` | The game as served: `app/` (engine, interface, styles, fonts), `assets/` (the game's converted files: not in the repository) and `server.py`. It runs by itself. |
| `web-dev/` | What makes and checks it: `tools/mahoyo/` (the conversions from the game), `tools/mahoyo_tools/` (reading the Steam release's archives), `tests/`, `smoketest/`, `android/` (the Android app), `desktop/` (the Windows app) |
| `web-research/` | TsukiREbuild's first size research, kept as it was |
| `docs/frentes/` | The work in progress, one file per front |

Some of `web/app/js` and `web-dev/tools` is still TsukiREbuild's Tsukihime-only code (its flowchart, gallery, opening page, tools); the shared engine keeps that code available. Mahoyo skips the legacy gallery and flowchart downloads at startup.

### Making the assets

Everything in `web/assets` is made from the Steam release by one command, which can be stopped and run again (it skips what is already there):

```bash
python -X utf8 web-dev/tools/mahoyo/build.py --jobs 10
```

Its steps are `switch tables scripts msgindex text font images ui uiart balloons audio voices movies zh case sizes layers clean`, and any of them can be named alone. It needs Python 3.11 with Pillow, NumPy, fontTools and PyAV, the game (`MAHOYO_GAME`), the Portuguese translation's repository (`MAHOYO_PTBR`) and, for the `switch` step, the Nintendo Switch release's update with the keys to read it (`MAHOYO_SWITCH`): the motion tracks and colour presets are kept in the Switch build's executable, where the PC build keeps them encrypted.

### Testing

```sh
node --test web-dev/tests/*.test.mjs web-dev/tests/mahoyo/*.test.mjs
python -B web-dev/tests/mahoyo/test_build_packs.py
```

The Node suite includes static checks for the image and audio references in all local scripts. Those checks skip a checkout where the local assets are absent. The Python test uses synthetic audio bytes to check pack integrity and repair.

Run `python web-dev/tools/dev_server.py 8707` from the repository and open `http://127.0.0.1:8707/smoketest.html?lang=en` in a WebGL2 browser for the smoke test. It runs each script from its default entry, takes the first choice, and stops at the end or the first jump to another script. The JSON report includes counts and the first location of each problem. Actual image decoding, sound playback, and alternate paths are outside this run.

## Credits

- **The game.** *WITCH ON THE HOLY NIGHT* and all of its story, art, music and voices belong to TYPE-MOON, Aniplex and the other rights holders. This project is unofficial and non-commercial, and is not affiliated with or endorsed by them.
- **Engine.** [TsukiREbuild](https://github.com/waifwu/TsukiREbuild), the Tsukihime remake's port, which this repository starts from.
- **Portuguese text.** The Brazilian Portuguese fan translation by GMR VN Translations (`gitlab.com/GMR_VN_Translations/mahoyo-pt-br`): its lines, interface art and pictures.
- **Reading the game's files.** Tools by loicfrance for the Steam release's archives, pictures and fonts. [mahoyo_tools](https://github.com/loicfrance/mahoyo_tools).
- **Fonts.** Gelasio and the other faces in `web/app/fonts/`, each with its licence beside it.
