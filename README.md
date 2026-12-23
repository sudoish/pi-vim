# Vim keys

Normal, insert and visual mode for [Pi Roam](https://github.com/earendil-works/pi): a real cursor in conversations and
files, panes and sessions by keyboard, link hints, and a leader key over every command of Pi and its plugins.

![The leader's keys](docs/leader.png)

## Install

```sh
pi-roam plugin install git:github.com/sudoish/pi-vim
```

Or **Add plugin** on the Plugins page, with this repository's address. It needs Pi Roam 1.10 or newer; every change is
tested on a real Pi in WebKit (the Mac app's engine) and Chromium.

Like any Pi plugin it runs with your Pi's rights. It reads one file, `sudoish.vim.json`, writes it only when you ask, and
sends nothing anywhere.

Then press Cmd+K (Ctrl+K) and pick **Vim settings…**, **Create my settings file…**: that turns Vim keys on and gives you a
short file to make your own. Without a file, **Turn Vim keys on or off** does it with the plugin's own keys.

## Your own keys

They live in `sudoish.vim.json`, in your Pi's config folder (`~/.config/pi/server/default/` for the default Pi), so
updates never touch them. Comments are fine, and saving applies it at once:

```jsonc
{
	"enabled": true,
	"leader": "Space",
	"insertEscape": "jk",
	"map": {
		"normal": {
			"H": "session.previous",
			"Leader g h": { "run": "pi:pi.chrome.home", "label": "Go home" },
			"C-n": { "run": ["pi:pi.coding.hide-sidebar", "pi:pi.coding.show-sidebar"], "label": "Sidebar" }
		}
	},
	"groups": { "Leader g": "go" },
	"unmap": { "normal": ["C-c"] }
}
```

| Setting | What it does |
| --- | --- |
| `enabled` | On for everyone on this Pi who hasn't used **Turn Vim keys on or off** themselves |
| `leader` | The key `Leader` stands for (`"Space"`) |
| `insertEscape` | Two characters that leave insert mode typed quickly, or `null` (`null`) |
| `map` | Your keys by context; they win over the plugin's |
| `groups` | What the hints call the keys behind a prefix |
| `unmap` | Keys of the plugin to take away, by context |
| `defaults` | `false` for none of the plugin's keys (`true`) |

- **Keys** are written as you press them, a space between them: `j`, `G`, `g g`, `C-d` (Ctrl), `A-x` (Alt), `Leader a n`,
  `Space`, `Enter`, `Esc`, `F5`. Cmd is never read, and Ctrl+K off a Mac stays Pi's too, so the command menu always opens.
- **What a key runs** is an action of this plugin (`session.next`) or any command of Pi or a plugin (`pi:` and its id). A
  list runs the first that works where you are, and `pi:pi.layout.tab=2` hands a command a number.
- **Finding names:** Cmd+K, **Vim settings…**, **Actions and commands you can bind…** lists them all; picking one copies
  it. `?` in normal mode shows the keys you have now, with theirs.
- **Mistakes** are left out and the rest applies. The mode's label says so, with a way out ("did you mean…"), and so does
  `pi-roam config check`.
- The file is the Pi's: everyone who signs in to it has the same keys, each turning them on or off for themselves.

Examples: [`examples/sudoish.jsonc`](examples/sudoish.jsonc), the author's own Neovim-like layout with everything behind
Space. Send yours as `examples/<you>.jsonc`.

### Contexts

| Context | When |
| --- | --- |
| `normal` | Normal mode, anywhere |
| `text` | The cursor is in a conversation or a file |
| `visual` | A selection is under way |
| `rail`, `tree` | The sidebar, the file tree has the keyboard |
| `insert` | Typing |
| `any` | Normal mode and typing |
| `overlay`, `sheet` | A menu or list is open; a dialog |
| `terminal` | A terminal has the keyboard |

Where you type (`insert`, `any`, `overlay`, `terminal`) a key has to begin with Ctrl, Alt or a named key such as `Esc`.

## The plugin's own keys

![Everything pressable, labelled](docs/hints.png)

- **Text:** `h j k l w b e 0 ^ $`, `( )` by paragraph, `{ }` by message, `gg G`, `C-d C-u C-f C-b C-e C-y`, counts
  (`5j`), `Enter` opens what is under the cursor, `yy` copies the paragraph.
- **Visual:** `v`, `V`; `y` copies, `q` or `c` quotes into your message, `o` swaps ends.
- **Insert:** `i a A`; `Esc` or `C-[` goes back. Esc never stops the agent; `C-c` in normal mode does.
- **Around:** `C-h C-j C-k C-l` between panes, sidebar and composer; `gt gT` tabs; `f` labels everything pressable; `:` or
  `Leader Leader` the command menu; `?` every key here.
- **File tree:** `j k h l`, `Enter` or `o` opens. **Menus:** `C-j C-k`, `C-n C-p`.
- **Terminal:** every key is the shell's; `C-\ C-n` leaves, as in Neovim.
- **On Windows and Linux** Ctrl is the browser's, so `C-h C-j C-k C-l`, `C-n C-p`, `C-f C-b` and `C-c` are Alt's there:
  `A-h` to the left, `A-c` stops the agent.

## What to know

- Vim motions work on what you read, not yet inside the composer or Pi's text editor. There is no `/` search yet.
- An embedded page (a widget) keeps the keyboard until you click out of it.
- It listens to keys on the window, which Pi's guide asks plugins not to do (`engine.ts` says why), and finds panes and
  rows by Pi's own markup (`page.ts`), so a Pi release may break a part of it until an update.

## Working on it

```sh
npm install --ignore-scripts
npm run check && npm test
npx playwright install webkit chromium-headless-shell   # once
npm run test:browser       # on a throwaway Pi, with a model that needs no account
pi-roam plugin install .   # into your own Pi; then Apply after each change
```

`keymap.ts` holds the plugin's keys and actions, `config.ts` reads a settings file, `cursor.ts` moves in a text, and
`page.ts` is every place the plugin looks for in Pi's pages. Bugs, ideas and your own layout for `examples/` are welcome.

MIT
