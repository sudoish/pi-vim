# Vim keys for Pi Roam

Normal, insert and visual mode for [Pi Roam](https://github.com/earendil-works/pi): a real cursor in conversations and
files, panes and sessions by keyboard, hints to press anything on screen, and your own keys over every command.

![A leader menu, from the author's own keys](docs/leader.png)

*The menu behind Space, with [the author's keys](examples/sudoish.jsonc).*

## Get started

**1. Install it.** In Pi, press Cmd+K (Ctrl+K on Windows and Linux), open **Plugins**, press **Add plugin** and paste:

```text
https://github.com/sudoish/pi-vim
```

Or in a terminal, where you have the `pi-roam` command (the Mac app doesn't add it):

```sh
pi-roam plugin install git:github.com/sudoish/pi-vim
```

**2. Turn it on.** Press Cmd+K, open **Vim settings…** and pick **Create my settings file…**. That turns Vim keys on and
writes a short file with a word on each setting.

**3. Try it.** Press `Esc`, then `j` and `k`. `i` goes back to typing, `Space` shows your menu, `f` labels everything you
can press, and `?` lists every key you have.

**Turn it off** any time with **Turn Vim keys on or off** in Cmd+K, which always works; it counts for you, on this device.
To remove it, use the Plugins page; your settings file stays until you delete it.

It needs Pi Roam 1.10 or newer. Every change is tested on a real Pi in WebKit (the Mac app's engine) and Chromium, on
Linux; the author uses it on a Mac. Nobody has tried it on Windows yet: [say how it goes](https://github.com/sudoish/pi-vim/issues).

## The keys you start with

| Where | Keys |
| --- | --- |
| **In a text** | `h j k l`, `w b e`, `0 ^ $`, `gg G`, `( )` by paragraph, `{ }` by message, counts such as `5j`. `Enter` opens the link or file under the cursor, `yy` copies the paragraph |
| **Scrolling** | `C-d C-u` half a page, `C-f C-b` a page, `C-e C-y` a little, `zz` centres the view on the cursor |
| **Selecting** | `v` and `V`, or the mouse. `y` copies, `c` or `q` quotes it into your message, `o` swaps ends, `Esc` stops |
| **Writing** | `i`, `a` or `A`; `Esc` or `C-[` goes back. `Esc` never stops the agent, `C-c` in normal mode does |
| **Moving around** | `C-h C-j C-k C-l` between panes, the sidebar and your message; `g t` and `g T` for tabs |
| **Anything else** | `f` labels everything you can press; `:` or `Space Space` opens the command menu; `?` shows every key |
| **Sidebar, files** | `j k` move, `Enter`, `l` or `o` open; in the file tree `h l` fold |
| **What the agent asks** | `j` and `k` walk onto a question or an approval, through its choices and buttons, and on past it; `g r` goes to the newest that waits. `Esc` lets you read it line by line |
| **Questions, dialogs** | `j k` move between the choices, `h l` beside, `gg G` first and last. `Space` picks; `Enter` sends what is picked, or presses the button. `i` writes in a field, `Esc` leaves the field, then the dialog. `C-d C-u` scroll |
| **Menus** | `j k`, `gg G`, `h l` for a submenu; where you type, `C-j C-k` or `C-n C-p` move |
| **Terminal** | Every key is the shell's; `C-\ C-n` leaves, as in Neovim |

`C-` is Ctrl. **On Windows and Linux** Ctrl is the browser's, so there `C-h C-j C-k C-l`, `C-n C-p`, `C-f C-b` and `C-c` are
Alt's instead: `A-h` goes left, `A-c` stops the agent.

![Everything you can press, labelled](docs/hints.png)

## Your own keys

They live in `sudoish.vim.json` in your Pi's config folder: `~/.config/pi/server/default/` on a Mac, and **Create my
settings file…** says where it is. Saving applies it at once, updates never touch it, and comments are fine:

```jsonc
{
	"enabled": true,
	"leader": "Space",
	"insertEscape": "jk",
	"map": {
		"normal": {
			"H": "session.previous",
			"L": "session.next",
			"Leader g h": { "run": "pi:pi.chrome.home", "label": "Go home" },
			"C-n": { "run": ["pi:pi.coding.hide-sidebar", "pi:pi.coding.show-sidebar"], "label": "Sidebar" }
		}
	},
	"groups": { "Leader g": "go" },
	"unmap": { "normal": ["C-e", "C-y"] }
}
```

| Setting | What it does | Without it |
| --- | --- | --- |
| `enabled` | Turns Vim keys on for everyone on this Pi, on computers, who hasn't chosen themselves | off |
| `leader` | The key `Leader` stands for | `"Space"` |
| `insertEscape` | Two characters that leave insert mode when typed quickly | none |
| `map` | Your keys, by context; they win over the plugin's | |
| `groups` | Names for the menu's groups | |
| `unmap` | Keys of the plugin you don't want, by context | |
| `defaults` | `false` drops all of the plugin's keys | `true` |

- **Keys** are written as you press them, a space between them: `j`, `G`, `g g`, `C-d` (Ctrl), `A-x` (Alt, a Mac's Option),
  `Leader a n`, `Space`, `Enter`, `Esc`, `F5`. Cmd is never read.
- **A key runs** one of the plugin's actions (`session.next`) or any command of Pi or another plugin: `pi:` and its id. A
  list runs the first that works where you are, and `pi:pi.layout.tab=2` hands a command a number.
- **To find a name**, press Cmd+K, **Vim settings…**, **Actions and commands you can bind…**. Picking one copies it.
- **A mistake** is left out and the rest applies. A red label beside the mode says what is wrong (*did you mean
  "session.previous"?*), and so does `pi-roam config check`.
- Everyone who signs in to your Pi shares the file, and each turns Vim keys on or off for themselves.

To start from a whole layout, copy [`examples/sudoish.jsonc`](examples/sudoish.jsonc) into your file. Yours is welcome there.

<details>
<summary>Contexts: where a key works</summary>

| Context | When |
| --- | --- |
| `normal` | Normal mode, anywhere |
| `text` | The cursor is in a conversation, a file or a run's steps |
| `visual` | Something is selected |
| `items` | A pane whose things are selected whole |
| `rail`, `tree` | The sidebar or the file tree has the keyboard |
| `insert` | You are typing |
| `any` | Normal mode, and typing |
| `request` | A question or an approval in a conversation has the keyboard |
| `sheet` | A dialog, or a request opened beside the Inbox |
| `field` | You are typing in a dialog's or a request's field |
| `menu` | A menu or a list without a field to type in |
| `overlay` | Any menu or list, the command menu, a dialog's field |
| `terminal` | A terminal has the keyboard |

Where you type (`insert`, `any`, `field`, `overlay`, `terminal`) a key has to begin with Ctrl, Alt or a named key such as `Esc`, or
you could no longer write that letter.

</details>

## Good to know

- **What it can do:** like every Pi plugin, its code runs with your Pi's rights and sees the page. It reads one file,
  `sudoish.vim.json`, writes it only when you pick **Create my settings file…**, and sends nothing anywhere. It has no
  dependencies.
- Vim motions work on what you read, not yet inside your message or Pi's text editor, and there is no `/` search yet.
- An embedded page (an HTML widget) keeps the keyboard until you click outside it: Pi shuts it off from the page, so no
  plugin can read keys in it. The questions and approvals of Pi itself are no such pages.
- Reaching a request never lands on a button by itself, so no `Enter` too many approves or declines something. `Enter` on a
  choice that isn't picked picks it; the next one sends it.
- On a question, an approval or a dialog, `Space` picks, also where it is your leader.
- On a drawing board, Space is your leader, not the hand that moves the board.
- **It may break with a Pi update.** It listens to keys on the whole window, which Pi's guide asks plugins not to do
  (`engine.ts` says why), and finds panes and rows by Pi's own markup (`page.ts`). A weekly test against the newest Pi
  tells when it does.

## For other plugins

A pane whose text carries Pi's own `data-selectable` gets the cursor with nothing to do. To give it more:

- Mark its parts (a section, a finding) with `data-vim-part`: `{` and `}` go between them, and the one the cursor is in
  carries `data-vim-here`, for your style and for a command that acts on "this one".
- A command of yours that focuses something in the text (`tabindex="-1"` will do) takes the cursor there.

- For a pane of things to pick rather than text to read, put `data-vim-items` on their root and `data-vim-item` on each. `j` and
  `k` then select them whole, `Enter` and `l` open or press one, `h` folds it, and `v` or `V` selects text in it. The selected
  one has the keyboard and carries `data-vim-here`.
- Such a root can bring its own keys, with nothing to set up: `data-vim-keys='{"a": ["acme.thing.approve", "Approve"]}'`, each a key
  to one of your commands' ids and a label for `?`. `v:c` is `c` while text is selected.

The pi-review plugin does all of it.

## Working on it

```sh
npm install --ignore-scripts
npm run check && npm test
npx playwright install webkit chromium-headless-shell   # once
npm run test:browser   # on a throwaway Pi, with a model that needs no account
```

To try your copy, add its folder on the Plugins page, and press **Apply** after each change. `keymap.ts` holds the
plugin's keys and actions, `config.ts` reads a settings file, `cursor.ts` moves in a text, and `page.ts` is everything the
plugin looks for in Pi's pages.

[MIT](LICENSE)
