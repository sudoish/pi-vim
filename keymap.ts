// The keys the plugin comes with: plain Vim, nobody's taste. Yours go in your own settings file, over these
// (`README.md`, "Your own keys"; `config.ts` reads it): an update of the plugin never touches it.
//
// A binding is `[keys, action, label]` under the context it works in. Keys are written as `config.ts` reads them, a space
// between them. An action is one of this plugin's own (`ACTIONS`), or `pi:<id>`: any command of any Pi plugin by its id.
// Several separated by `|` run the first one that works where you are; `pi:<id>=<n>` hands the command a number.

/** Where a binding applies. The contexts in force at a press, and which wins, are decided in `page.ts` (`contextsAt`). */
export type When =
	/** A terminal has the keyboard: everything is the shell's but these. */
	| "terminal"
	/** The command menu, a menu or a list is open, or a dialog's field is typed in: it keeps its keys but for these. */
	| "overlay"
	/** A menu or a list without a field to type in: letters are free there. */
	| "menu"
	/** A dialog or sheet with no field focused (Settings, Share, an approval's details). */
	| "sheet"
	/** A question or an approval in a conversation has the keyboard. */
	| "request"
	/** Typing in a field of a dialog or of a request. */
	| "field"
	/** Typing: the composer, an editor, any field. */
	| "insert"
	/** A pane whose things are picked whole, not read by the letter (README.md, "For other plugins"). */
	| "items"
	/** The sidebar has the keyboard. */
	| "rail"
	/** The file tree has the keyboard. */
	| "tree"
	/** A selection under way in a text. */
	| "visual"
	/** The cursor in a text (a conversation, a document, a file, a diff). */
	| "text"
	/** Normal mode anywhere. */
	| "normal"
	/** Normal mode, and typing in a field too. */
	| "any";

/** This plugin's own actions, and what each does. */
export const ACTIONS = {
	"mode.normal": "Normal mode",
	"mode.insert": "Write",
	"terminal.leave": "Leave the terminal",
	"list.down": "Next",
	"list.up": "Previous",
	"list.in": "Open the folder",
	"list.out": "Close the folder",
	"list.open": "Open",
	"list.first": "First",
	"list.last": "Last",
	"control.next": "Next choice",
	"control.previous": "Previous choice",
	"control.left": "Choice to the left",
	"control.right": "Choice to the right",
	"control.first": "First choice",
	"control.last": "Last choice",
	"control.pick": "Pick it",
	"control.press": "Press it, or send what is picked",
	"control.write": "Write in the field",
	"item.next": "Next thing",
	"item.previous": "Previous thing",
	"item.first": "First thing",
	"item.last": "Last thing",
	"item.open": "Open it, or press it",
	"item.in": "Open it",
	"item.out": "Fold it, or go to what it is in",
	"item.select": "Select characters in it",
	"item.lines": "Select lines in it",
	"request.focus": "Answer what the agent asks",
	"pane.left": "Pane to the left",
	"pane.down": "Pane below",
	"pane.up": "Pane above",
	"pane.right": "Pane to the right",
	"session.previous": "Previous session",
	"session.next": "Next session",
	"rail.focus": "Go to the sidebar",
	"rail.down": "Next row",
	"rail.up": "Previous row",
	"rail.first": "First row",
	"rail.last": "Last row",
	"rail.open": "Open",
	"cursor.left": "Left",
	"cursor.down": "Down",
	"cursor.up": "Up",
	"cursor.right": "Right",
	"cursor.wordNext": "Next word",
	"cursor.wordBack": "Back a word",
	"cursor.wordEnd": "End of the word",
	"cursor.lineStart": "Start of the line",
	"cursor.lineEnd": "End of the line",
	"cursor.blockNext": "Next paragraph",
	"cursor.blockBack": "Previous paragraph",
	"cursor.messageNext": "Next message",
	"cursor.messageBack": "Previous message",
	"cursor.top": "Top",
	"cursor.bottom": "Bottom",
	"cursor.center": "Centre the view on the cursor",
	"cursor.press": "Open what is under the cursor",
	"scroll.down": "Scroll down",
	"scroll.up": "Scroll up",
	"scroll.halfDown": "Half a page down",
	"scroll.halfUp": "Half a page up",
	"scroll.pageDown": "A page down",
	"scroll.pageUp": "A page up",
	"visual.chars": "Select characters",
	"visual.lines": "Select lines",
	"visual.swap": "Other end",
	"visual.cancel": "Stop selecting",
	"visual.copy": "Copy",
	"visual.quote": "Quote in your message",
	"copy.line": "Copy the paragraph",
	"hints.show": "Press by hint",
	"help.show": "All keys here",
} as const;

export type Own = keyof typeof ACTIONS;

export type Action = Own | `pi:${string}`;
export type Binding = readonly [keys: string, action: Action, label: string];
export type Keymap = Readonly<Record<When, readonly Binding[]>>;

/** What a run of keys is about, for the hints, by the keys typed so far. */
export type Groups = Readonly<Record<string, string>>;
export const GROUPS: Groups = { Leader: "leader", g: "go to", y: "copy", z: "view" };

/** Among the controls of a dialog or a request. */
const CONTROLS: readonly Binding[] = [
	["j", "control.next", "Next choice"],
	["k", "control.previous", "Previous choice"],
	["h", "control.left", "Choice to the left"],
	["l", "control.right", "Choice to the right"],
	["g g", "control.first", "First choice"],
	["G", "control.last", "Last choice"],
	["Space", "control.pick", "Pick it"],
	["Enter", "control.press", "Press it, or send what is picked"],
	["i", "control.write", "Write in the field"],
	["a", "control.write", "Write in the field"],
];

export const DEFAULTS: Keymap = {
	terminal: [
		// As in Neovim's terminal: every other key, Esc included, is the program's.
		["C-\\ C-n", "terminal.leave", "Normal mode"],
	],
	overlay: [
		["C-j", "list.down", "Next"],
		["C-n", "list.down", "Next"],
		["C-k", "list.up", "Previous"],
		["C-p", "list.up", "Previous"],
	],
	menu: [
		["j", "list.down", "Next"],
		["k", "list.up", "Previous"],
		["l", "list.in", "Open the submenu"],
		["h", "list.out", "Close the submenu"],
		["g g", "list.first", "First"],
		["G", "list.last", "Last"],
	],
	sheet: [
		...CONTROLS,
		["f", "hints.show", "Press by hint"],
		["?", "help.show", "All keys here"],
		["C-e", "scroll.down", "Scroll down"],
		["C-y", "scroll.up", "Scroll up"],
		["C-d", "scroll.halfDown", "Half a page down"],
		["C-u", "scroll.halfUp", "Half a page up"],
	],
	request: [
		...CONTROLS,
		["Esc", "mode.normal", "Back to the conversation"],
		["C-[", "mode.normal", "Back to the conversation"],
	],
	field: [
		["Esc", "mode.normal", "Stop writing"],
		["C-[", "mode.normal", "Stop writing"],
		["C-j", "control.next", "Next choice"],
		["C-n", "control.next", "Next choice"],
		["C-k", "control.previous", "Previous choice"],
		["C-p", "control.previous", "Previous choice"],
	],
	insert: [
		["Esc", "mode.normal", "Normal mode"],
		["C-[", "mode.normal", "Normal mode"],
	],
	any: [
		["C-h", "pane.left", "Pane to the left"],
		["C-j", "pane.down", "Pane below"],
		["C-k", "pane.up", "Pane above"],
		["C-l", "pane.right", "Pane to the right"],
	],
	items: [
		["j", "item.next", "Next"],
		["k", "item.previous", "Previous"],
		["l", "item.in", "Open"],
		["h", "item.out", "Fold, or up to what it is in"],
		["Enter", "item.open", "Open, or press"],
		["g g", "item.first", "First"],
		["G", "item.last", "Last"],
		["v", "item.select", "Select characters"],
		["V", "item.lines", "Select lines"],
	],
	rail: [
		["j", "rail.down", "Next row"],
		["k", "rail.up", "Previous row"],
		["g g", "rail.first", "First row"],
		["G", "rail.last", "Last row"],
		["Enter", "rail.open", "Open"],
		["l", "rail.open", "Open"],
		["o", "rail.open", "Open"],
	],
	tree: [
		["j", "list.down", "Next"],
		["k", "list.up", "Previous"],
		["l", "list.in", "Open the folder"],
		["h", "list.out", "Close the folder"],
		["Enter", "list.open", "Open"],
		["o", "list.open", "Open"],
	],
	visual: [
		["Esc", "visual.cancel", "Stop selecting"],
		["C-[", "visual.cancel", "Stop selecting"],
		// As in Vim; stopping the agent takes a second one.
		["C-c", "visual.cancel", "Stop selecting"],
		["v", "visual.chars", "Select characters"],
		["V", "visual.lines", "Select lines"],
		["o", "visual.swap", "Other end"],
		["y", "visual.copy", "Copy"],
		["q", "visual.quote", "Quote in your message"],
		["c", "visual.quote", "Comment on it"],
	],
	text: [
		["h", "cursor.left", "Left"],
		["j", "cursor.down", "Down"],
		["k", "cursor.up", "Up"],
		["l", "cursor.right", "Right"],
		["w", "cursor.wordNext", "Next word"],
		["b", "cursor.wordBack", "Back a word"],
		["e", "cursor.wordEnd", "End of the word"],
		["0", "cursor.lineStart", "Start of the line"],
		["^", "cursor.lineStart", "Start of the line"],
		["$", "cursor.lineEnd", "End of the line"],
		[")", "cursor.blockNext", "Next paragraph"],
		["(", "cursor.blockBack", "Previous paragraph"],
		["}", "cursor.messageNext", "Next message"],
		["{", "cursor.messageBack", "Previous message"],
		["g g", "cursor.top", "Top"],
		["G", "cursor.bottom", "Bottom"],
		["z z", "cursor.center", "Centre the view on the cursor"],
		["Enter", "cursor.press", "Open what is under the cursor"],
		["v", "visual.chars", "Select characters"],
		["V", "visual.lines", "Select lines"],
		["y y", "copy.line", "Copy the paragraph"],
	],
	normal: [
		["i", "mode.insert", "Write"],
		["a", "mode.insert", "Write"],
		["A", "mode.insert", "Write"],
		["f", "hints.show", "Press by hint"],
		["?", "help.show", "All keys here"],
		// A pane without a text (the file tree) scrolls.
		["j", "scroll.down", "Scroll down"],
		["k", "scroll.up", "Scroll up"],
		["C-e", "scroll.down", "Scroll down"],
		["C-y", "scroll.up", "Scroll up"],
		["C-d", "scroll.halfDown", "Half a page down"],
		["C-u", "scroll.halfUp", "Half a page up"],
		["C-f", "scroll.pageDown", "A page down"],
		["C-b", "scroll.pageUp", "A page up"],
		["C-c", "pi:pi.transcript.stop-run", "Stop the agent"],
		["g r", "request.focus", "Answer what the agent asks"],
		["g t", "pi:pi.layout.next-tab", "Next tab"],
		["g T", "pi:pi.layout.previous-tab", "Previous tab"],
		[":", "pi:pi.commands.open", "Command menu"],

		["Leader Leader", "pi:pi.commands.open", "Command menu"],
	],
};

/**
 * Off a Mac Ctrl is what Cmd is on one: Ctrl+K is Pi's command menu, Ctrl+C copies, Ctrl+F finds, Ctrl+N is the browser's.
 * There these keys are Alt's instead, as in Zellij and many tmux setups.
 */
const OFF_MAC: Readonly<Record<string, string>> = {
	"C-h": "A-h",
	"C-j": "A-j",
	"C-k": "A-k",
	"C-l": "A-l",
	"C-n": "A-n",
	"C-p": "A-p",
	"C-f": "A-f",
	"C-b": "A-b",
	"C-c": "A-c",
};

/** The plugin's keys on this kind of computer. */
export function defaultsOn(apple: boolean): Keymap {
	if (apple) return DEFAULTS;
	return Object.fromEntries(
		Object.entries(DEFAULTS).map(([when, bindings]) => [
			when,
			bindings.map(([keys, ...rest]) => [OFF_MAC[keys] ?? keys, ...rest] as const),
		]),
	) as unknown as Keymap;
}
