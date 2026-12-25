# Sweep

A small menu bar app that clears copied screenshots. Copy a screenshot and the file goes to the Trash, while the copy still pastes.

Sweep is a Claude artifact that you install as a Mac app. It is plain JavaScript and CSS, with no build step.

## What it does

- Works when you copy the file in Finder, or the whole picture in an app like Preview.
- Touches only files that macOS marked as screenshots, directly in the folder where your Mac saves them.
- Puts a file back for up to an hour, and then leaves that file alone.
- Keeps working from the menu bar with its window closed.

## Install

You need a Mac with the Claude desktop app. Nothing else is needed.

1. Download this repo with **Code > Download ZIP**.
2. In the Claude desktop app, attach the zip and ask:

   > Create an artifact from the files in this zip, exactly as they are, titled Sweep. Declare the capabilities desktop.

3. Open the artifact and click **Install App**.

## Before you install

- Sweep asks for full access, because it reads the clipboard and moves screenshots to the Trash.
- It keeps its own copy of each cleared screenshot for about an hour, or longer while that copy is on the clipboard.
- It never empties the Trash.

## Look at it in a browser

In this folder, run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. You see a preview with sample data. The Mac features work only in the installed app.

## Credits

- Fonts: Oswald, Onest and IBM Plex Mono, under the SIL Open Font License. See `ds/fonts/LICENSES.txt`.
- Look: the [Cutaway design system](https://github.com/Yoshitd/cutaway-design-system).

## Licence

MIT. See `LICENSE`. The fonts keep their own licence. See `ds/fonts/LICENSES.txt`.
