# Changelog

## [Unreleased]

- Answer the agent by keyboard: `j` and `k` walk onto a question or an approval, or `g r` goes there; `j k h l`, `gg` and
  `G` move between its choices, `Space` picks, `Enter` sends or presses, `i` writes in its field.
- The same keys move between the controls of a dialog. `j` and `k` scrolled there; `C-e C-y` and `C-d C-u` do.
- `j k h l`, `gg` and `G` in menus. A menu no longer jumps to an item by those letters.
- `Esc` in a dialog's field leaves the field, and closes the dialog the next time.
- `{` and `}` go between the parts another plugin marks in its text, and the cursor follows a command that focuses one
  (README, "For other plugins").
- A plugin's pane can have its things selected whole with `j` and `k`, opened, folded and pressed, and bring its own keys
  (README, "For other plugins").
- `q` in a pane without a message quotes into the session's, where only one is on screen.
- New contexts for your own keys: `request`, `field` and `menu`.
- A session starts in normal mode however it was opened; a new session's screen is still opened to write in.
- `Esc` in a message brings the cursor to what is in view, when the conversation went on meanwhile.

## [0.1.1]

- What you select with the mouse stays as you drew it: it grew by a character, or was lost while you dragged.
- Enter presses the button that has the keyboard.
- A held key runs a command once, and Space held doesn't open the menu.
- The cursor works in rendered Markdown files and in a run's steps.
- `C-c` lets go of a selection first, and stops the agent the next time.
- Option keys (`A-x`) work on a Mac.
- `enabled` leaves phones alone, and Pi's shortcut settings record every key again.

## [0.1.0]

- Normal, insert and visual mode, with a cursor in conversations and files.
- Pane, sidebar, file tree and session keys, link hints (`f`), and hints of what may follow a key.
- On Windows and Linux, Alt where Ctrl is the browser's; Ctrl+K always opens Pi's command menu.
- Your own keys in `sudoish.vim.json`, applied as you save, with what can't be used said on screen.
