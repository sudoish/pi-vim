// The engine: one listener reads every key before the page does, works out from where the keyboard is what it means
// (`page.ts`, `keys.ts`), and runs it: a motion (`cursor.ts`), or any Pi command by its id.
//
// Pi's guide asks plugins for no `keydown` listener on the window, as its dispatcher is the one. This is the deliberate
// exception: the dispatcher knows two-step keys and no modes, counts or keys read before a field gets them. What it
// keeps of the rule: a key it doesn't use goes on untouched, Cmd (and Ctrl+K off a Mac) is never read, a held key runs no
// command twice, and commands run through Pi's own `commandsAt` and `runCommand`, so scopes, grants and failure notices
// are Pi's.

import { appleDevice, type CommandMenuValue, commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import type { Config } from "./config.ts";
import { TextCursor } from "./cursor.ts";
import { type LinkHint, linkHints, press } from "./hints.ts";
import { ACTIONS, type Action, type Own, type When } from "./keymap.ts";
import { countWith, type Hint, hintsAfter, matchKeys, repeats, tokenOf } from "./keys.ts";
import {
	beside,
	choices,
	contextsAt,
	control,
	controlsIn,
	currentItem,
	enterPane,
	enterTree,
	field,
	focusControl,
	focused,
	focusItem,
	focusPane,
	heldBy,
	inRail,
	isActiveRow,
	isComposer,
	isControl,
	isOn,
	isPicked,
	isTerminal,
	isTyping,
	itemAt,
	itemsIn,
	itemsRoot,
	type Mode,
	markPart,
	modeAt,
	onField,
	openRequests,
	overlay,
	pane,
	paneKeys,
	pressOf,
	railRows,
	requestAt,
	scrollerIn,
	scrollerOf,
	sessionComposer,
	sessionRows,
	submitOf,
	suggesting,
	takesEscape,
	textRegion,
	togglerOf,
} from "./page.ts";

export type VimState = {
	readonly mode: Mode;
	/** The count and keys typed so far of a longer binding. */
	readonly pending: string;
	/** What may follow them, or every key here (`?`). */
	readonly hints: readonly Hint[];
	/** Whether the hints are the help (`?`), which names each action as a settings file does. */
	readonly help: boolean;
	/** The labels on everything pressable, narrowed as they are typed. */
	readonly links: readonly LinkHint[];
	/** How many composers show the mode in their footer; with none it stands in the window's corner. */
	readonly composers: number;
	/** What just happened or couldn't, for a moment. */
	readonly note: string;
};

const IDLE: VimState = { mode: "normal", pending: "", hints: [], help: false, links: [], composers: 0, note: "" };

/** What the engine uses of the composer around a mode label: Pi's own insert and focus (`ComposerButtonProps`). */
export type ComposerActions = { readonly insert: (text: string) => void; readonly focus: () => void };

/** After a session is opened from normal mode its composer takes the keyboard; for this long it is given back. */
const STAY_NORMAL_MS = 1500;
/** After a move between panes a terminal takes the keyboard; for this long it is given back. */
const LAND_NORMAL_MS = 200;
const NOTE_MS = 1600;
/** An answer sent takes its buttons away, which tells nobody that the keyboard is free: looked at again after this. */
const SENT_MS = 500;
const LINE_PX = 60;
/** On the page's root while Vim keys are on, for `vim.module.css`. */
const ON = "data-sudoish-vim-on";

let state = IDLE;
const listeners = new Set<() => void>();
export const readState = (): VimState => state;
export function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
function setState(next: Partial<VimState>): void {
	const changed = (Object.keys(next) as (keyof VimState)[]).some((key) => state[key] !== next[key]);
	if (!changed) return;
	state = { ...state, ...next };
	for (const listener of listeners) listener();
}

const isOwn = (action: Action): action is Own => Object.hasOwn(ACTIONS, action);

const composers = new Map<Element, ComposerActions>();
/** Tells the engine about the composer drawn around `element`, for as long as it is. */
export function addComposer(element: Element, actions: ComposerActions): () => void {
	composers.set(element, actions);
	setState({ composers: composers.size });
	return () => {
		composers.delete(element);
		setState({ composers: composers.size });
	};
}

/** What the engine asks at each press: Pi's command menu, and the person's settings, now. */
export type VimHost = { readonly menu: () => CommandMenuValue | undefined; readonly config: () => Config };

/** How quickly the two characters of `insertEscape` must follow each other, in ms. */
const ESCAPE_MS = 200;

/** Shows `text` beside the mode for a moment. */
export function showNote(text: string, ms = NOTE_MS): void {
	clearTimeout(noteTimer);
	setState({ note: text });
	noteTimer = setTimeout(() => setState({ note: "" }), ms);
}
let noteTimer: ReturnType<typeof setTimeout> | undefined;

/** Starts Vim keys on the page. Answers the stop. */
export function startVim({ menu, config }: VimHost): () => void {
	const cursor = new TextCursor(textRegion);
	const stop = new AbortController();
	const timers = new Set<ReturnType<typeof setTimeout>>();
	let typed = "";
	let count: number | undefined;
	let stayNormalUntil = 0;
	let escapeFrom = 0;
	/** The messages that had the keyboard before: a session shown gives it to its own, which stays in normal mode. */
	const met = new WeakSet<Element>();
	const meet = (composer: Element | null) => void (composer !== null && met.add(composer));
	meet(sessionComposer(focused()));
	/** Whether the person asks for the keyboard to go in a field just now. */
	let asked = false;
	const asking = (run: () => void) => {
		stayNormalUntil = 0;
		asked = true;
		run();
		asked = false;
	};
	/** What the field with the keyboard held when it got it. */
	let entered = "";
	let overlaid = false;
	/** The request the cursor walked onto, and from which side: past its choices on the other, the cursor goes on. */
	let cameFrom: "above" | "below" | undefined;
	/** The request left with Esc: `j` and `k` read on in it, until the cursor is out of it. */
	let left: HTMLElement | null = null;
	/** Whether Space went down on a choice: its release would press that again. */
	let spaced = false;
	/** Whether a pane of things picked whole is read by the letter for now, to select in it. */
	let reading = false;
	const contextsNow = (at: Element | null) => contextsAt(at, cursor.selecting !== undefined, reading);
	/** What the keyboard was put on last, for a command to say where it went. */
	let landed: HTMLElement | undefined;
	/** Whether a pointer is down: what it is selecting is its own until it is let go. */
	let pointing = false;

	const later = (run: () => void, ms: number) => {
		const timer = setTimeout(() => {
			timers.delete(timer);
			run();
		}, ms);
		timers.add(timer);
		return timer;
	};
	const endRun = () => {
		typed = "";
		count = undefined;
		setState({ pending: "", hints: IDLE.hints, help: false });
	};
	/** Among choices their keys come before everything else, the leader of a person's own keys too: Space picks. */
	const layers = (contexts: readonly When[]): readonly (readonly When[])[] =>
		contexts[0] === "request" || contexts[0] === "sheet" || contexts[0] === "items"
			? [contexts.slice(0, 1), contexts]
			: [contexts];
	const meaning = (contexts: readonly When[], keys: string) => {
		const found = layers(contexts).map((each) => matchKeys(config().keymaps, each, keys));
		return found.find(({ kind }) => kind !== "none") ?? ({ kind: "none" } as const);
	};
	const hintsAt = (contexts: readonly When[], keys: string) => {
		const root = contexts[0] === "items" && keys === "" ? itemsRoot() : null;
		const own = (root === null ? [] : paneKeys(root)).filter((each) => !each.keys.startsWith("v:"));
		const given = own.map(({ keys: key, id, label }): Hint => ({ key, label, action: `pi:${id}` }));
		const hints = given.concat(
			layers(contexts).flatMap((each) => hintsAfter(config().keymaps, config().groups, each, keys)),
		);
		return hints.filter(({ key }, at) => hints.findIndex((other) => other.key === key) === at);
	};
	/** Shows the mode and the cursor as they are now. */
	const sync = () => {
		const at = focused();
		const mode = modeAt(at, cursor.selecting !== undefined);
		setState({ mode });
		if (pointing) return;
		const items = itemsRoot();
		if (items === null || isTyping(at)) reading = false;
		if (
			items !== null &&
			!reading &&
			cursor.selecting === undefined &&
			!isTyping(at) &&
			!inRail(at) &&
			choices() === null
		) {
			cursor.hide();
			markPart(currentItem(items) ?? null);
			return;
		}
		if ((mode === "normal" || mode === "visual") && !inRail(at) && choices() === null) {
			cursor.show();
			markPart(cursor.element());
		} else {
			cursor.hide();
			// Typing in a part is still being in it; with the keyboard elsewhere, nothing is.
			if (!isTyping(at) || at?.closest("[data-vim-part]") == null) markPart(null);
		}
	};

	/** Runs the first of Pi's commands `ids` that is handled where the keyboard is; `false`: none is. */
	const pi = (...ids: readonly string[]): boolean => {
		const at = focused();
		const handled = commandsAt(at === document.body ? null : at);
		for (const each of ids) {
			const [id, arg] = each.split("=");
			const found = handled.find(({ command }) => command === id);
			if (found === undefined) continue;
			const args = arg === undefined ? undefined : Number(arg);
			// A command that puts the keyboard on something in the text (a review's next finding) takes the cursor there.
			landed = undefined;
			runCommand(found.command, () => found.handler.run(args), menu());
			const region = textRegion();
			if (landed !== undefined && region?.contains(landed) && !isTyping(landed)) {
				const item = itemsRoot()?.contains(landed) ? itemAt(landed) : null;
				if (item === null) cursor.placeAt(landed);
				else focusItem(item);
			}
			return true;
		}
		return false;
	};

	let leaving = false;
	const toNormal = () => {
		// Focusing a pane may focus its field, which would ask again.
		if (leaving) return;
		leaving = true;
		cursor.cancel();
		const at = focused();
		// The conversation went on while its message was written.
		if (isComposer(at)) cursor.comeIntoView();
		// Out of a dialog's or a request's field, onto it: the pane is behind, and Esc again goes there.
		if (at instanceof HTMLElement && isTyping(at) && choices() !== null) focusControl(at);
		else {
			const request = overlay() === undefined ? requestAt(at) : null;
			if (request !== null) {
				left = request;
				cursor.placeIn(request);
			}
			focusPane();
		}
		leaving = false;
		sync();
	};
	/** Moves to another pane, landing in normal mode whatever it holds, as Neovim does. */
	const toPane = (id: string): boolean => {
		const until = performance.now() + LAND_NORMAL_MS;
		if (!pi(id)) return false;
		stayNormalUntil = until;
		// The layout focuses the pane's frame; what is in it (its text, the file tree) takes the keyboard from there.
		later(() => {
			if (!isTyping(focused())) toNormal();
		}, 60);
		return true;
	};
	/** The controls the keys move between, and which of them the keyboard is on (`-1`: none yet). */
	const controlsNow = () => {
		const root = choices();
		const all = root === null ? [] : controlsIn(root);
		return { root, all, at: all.indexOf(control() ?? document.body) };
	};
	/** Moves among the controls; where the next is far out of view, or there is none, what is between is read first. */
	const stepControl = (by: number): boolean => {
		const { root, all, at } = controlsNow();
		if (root === null) return false;
		const way = by > 0 ? "forward" : "backward";
		const ends = at === -1 ? cameFrom === (by > 0 ? "below" : "above") : by > 0 ? at === all.length - 1 : at === 0;
		if (ends && contextsAt(focused(), false)[0] === "request" && cursor.passBy(root, way)) {
			left = null;
			focusPane();
			meetRequest(way);
			return true;
		}
		const next =
			all[at === -1 ? (by > 0 ? by - 1 : all.length + by) : Math.max(0, Math.min(all.length - 1, at + by))];
		const scroller = scrollerIn(root) ?? scrollerOf(root);
		if (scroller !== null) {
			const [view, box] = [scroller.getBoundingClientRect(), next?.getBoundingClientRect()];
			const off = box === undefined ? 0 : by > 0 ? box.top - view.bottom : view.top - box.bottom;
			if (next === undefined || next === all[at] || (scroller.contains(next) && off > view.height / 3))
				scroller.scrollBy({ top: Math.sign(by) * LINE_PX });
			else focusControl(next);
		} else if (next !== undefined) focusControl(next);
		return true;
	};
	/** To the next thing of the pane; where it is far out of view, what is between is read first. */
	const stepItem = (by: number): boolean => {
		const root = itemsRoot();
		const at = root === null ? undefined : currentItem(root);
		if (root === null || at === undefined) return false;
		const all = itemsIn(root);
		// Coming into the pane, the first press only shows where one is.
		const from = all.indexOf(at);
		const next = itemAt(focused()) === null ? at : all[Math.max(0, Math.min(all.length - 1, from + by))];
		const scroller = scrollerOf(root);
		if (next === undefined) return false;
		if (scroller !== null) {
			const [view, box] = [scroller.getBoundingClientRect(), next.getBoundingClientRect()];
			const off = by > 0 ? box.top - view.bottom : view.top - box.bottom;
			if (next === at || off > view.height / 3) {
				scroller.scrollBy({ top: Math.sign(by) * LINE_PX * 2 });
				if (itemAt(focused()) !== null) return true;
			}
		}
		focusItem(next);
		return true;
	};
	const onItem = (run: (item: HTMLElement, root: HTMLElement) => void) => (): boolean => {
		const root = itemsRoot();
		const item = root === null ? undefined : currentItem(root);
		if (root === null || item === undefined) return false;
		run(item, root);
		return true;
	};
	const readItem = (kind: "chars" | "lines") =>
		onItem((item) => {
			reading = true;
			// Its code or its words, not the head that names it.
			const inside = [...item.querySelectorAll<HTMLElement>("pre")].find((each) => itemAt(each) === item);
			cursor.placeAt(inside ?? item);
			cursor.select(kind);
		});
	const toControl = (find: (all: readonly HTMLElement[]) => HTMLElement | undefined): boolean => {
		const found = find(controlsNow().all);
		if (found !== undefined) focusControl(found);
		return found !== undefined;
	};
	const stepBeside = (way: "left" | "right"): boolean => {
		const { all, at } = controlsNow();
		const from = all[at];
		const next = from === undefined ? all[0] : beside(all, from, way);
		if (next !== undefined) focusControl(next);
		return true;
	};
	const writeIn = (): boolean => {
		const { all, at } = controlsNow();
		const found = onField() ? all[at] : all.find(isTyping);
		// A request without a field: writing is the message's, as anywhere in the conversation.
		if (found === undefined) return overlay() === undefined && toInsert();
		found.focus();
		return true;
	};
	/**
	 * Puts the keyboard in a request: on its first choice or field, or `on` one. Never on a button by itself, so that no
	 * Enter too many answers: the first `j` or `k` goes to one.
	 */
	const enterRequest = (request: HTMLElement, on?: HTMLElement, from?: "above" | "below"): void => {
		cursor.cancel();
		cameFrom = from;
		left = null;
		cursor.placeIn(request);
		request.scrollIntoView({ block: "nearest" });
		// From below its end comes first: the request itself, and `k` goes up into it.
		const first =
			from === "below" ? undefined : (on ?? controlsIn(request).find((each) => isPicked(each) || isTyping(each)));
		if (first !== undefined) {
			focusControl(first);
			return;
		}
		if (!request.hasAttribute("tabindex")) request.tabIndex = -1;
		request.focus({ preventScroll: true });
	};
	/** Gives the keyboard to the request the cursor is on, if it waits for an answer and wasn't just left. */
	const meetRequest = (way: "forward" | "backward"): boolean => {
		const at = cursor.element();
		const request = openRequests().find((each) => each.contains(at));
		if (request === undefined) left = null;
		if (request === undefined || request === left) return false;
		enterRequest(request, undefined, way === "forward" ? "above" : "below");
		return true;
	};
	/** `j` and `k` in a text: a line on, stopping in a request on the way. */
	const readLines = (way: "forward" | "backward", n: number): boolean => {
		const meets = () => cursor.selecting === undefined && meetRequest(way);
		if (meets()) return true;
		for (let i = 0; i < n; i++) {
			cursor.line(way);
			if (meets()) break;
		}
		return true;
	};
	/** To the newest request that waits; from one, to the one before it, round and round. */
	const toRequest = (): boolean => {
		const requests = openRequests();
		const at = requests.findIndex((each) => each.contains(focused()));
		const next = at === -1 ? requests.at(-1) : requests.at(at - 1);
		if (next !== undefined) enterRequest(next);
		return next !== undefined;
	};
	const toInsert = (): boolean => {
		const root = pane();
		const composer = [...composers].find(([element]) => root?.contains(element))?.[1];
		asking(() => (composer === undefined ? field()?.focus() : composer.focus()));
		return isTyping(focused());
	};
	const openSession = (row: HTMLElement) => {
		stayNormalUntil = performance.now() + STAY_NORMAL_MS;
		row.click();
		later(toNormal, 0);
	};
	const stepSession = (step: 1 | -1): boolean => {
		const rows = sessionRows();
		const at = rows.findIndex(isActiveRow);
		const row = at === -1 ? rows.at(step === 1 ? 0 : -1) : rows[at + step];
		if (row !== undefined) openSession(row);
		return rows.length > 0;
	};
	const toRail = (): boolean => {
		const land = () => {
			const rows = railRows();
			(rows.find(isActiveRow) ?? rows[0])?.focus();
			return rows.length > 0;
		};
		// Collapsed, the sidebar keeps its rows in the page: whether it is, Pi's own command knows.
		if (!pi("pi.coding.show-sidebar")) return land();
		later(land, 250);
		return true;
	};
	const moveRow = (to: number | "first" | "last"): boolean => {
		const rows = railRows();
		const at = rows.findIndex((row) => row.contains(focused()));
		const next =
			to === "first" ? 0 : to === "last" ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, at + to));
		rows[next]?.focus();
		return rows.length > 0;
	};
	const scroll = (by: (height: number) => number): boolean => {
		if (textRegion() !== null && overlay() === undefined) {
			cursor.scroll(by);
			return true;
		}
		if (overlay() === undefined && enterTree()) return true;
		const root = choices() ?? pane();
		const scroller = root === null ? null : scrollerIn(root);
		scroller?.scrollBy({ top: by(scroller.clientHeight) });
		return scroller !== null;
	};
	const quote = (): boolean => {
		const text = cursor.text();
		if (text === "") return false;
		cursor.cancel();
		const root = pane();
		// From a pane without a message (a document, a review): into the only one on screen, the session's.
		const here = [...composers].find(([element]) => root?.contains(element));
		const found = here ?? (composers.size === 1 ? [...composers][0] : undefined);
		if (found === undefined) return false;
		if (here === undefined) enterPane(found[0]);
		const composer = found[1];
		asking(() => composer.focus());
		const lines = text.split("\n").map((line) => `> ${line}`.trimEnd());
		const written = focused()?.textContent?.trim() ?? "";
		composer.insert(`${written === "" ? "" : "\n\n"}${lines.join("\n")}\n\n`);
		return true;
	};
	/** Moves a list's highlight as its arrow keys do: the list handles them itself. */
	const arrow = (key: "ArrowDown" | "ArrowUp" | "ArrowLeft" | "ArrowRight" | "Home" | "End"): boolean => {
		focused()?.dispatchEvent(
			new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true, composed: true }),
		);
		return true;
	};
	const did = (run: () => void) => () => {
		run();
		return true;
	};
	const times = (run: () => void) => (n: number) => {
		for (let i = 0; i < n; i++) run();
		return true;
	};

	/** What each action does, given the count typed; `false`: nothing to do here. */
	const own: Readonly<Record<Own, (n: number) => boolean>> = {
		"mode.normal": did(toNormal),
		"mode.insert": toInsert,
		"terminal.leave": did(toNormal),
		"list.down": times(() => arrow("ArrowDown")),
		"list.up": times(() => arrow("ArrowUp")),
		"list.in": () => arrow("ArrowRight"),
		"list.out": () => arrow("ArrowLeft"),
		"list.open": () => {
			const row = focused();
			if (row instanceof HTMLElement) row.click();
			return true;
		},
		"list.first": () => arrow("Home"),
		"list.last": () => arrow("End"),
		"item.next": (n) => stepItem(n),
		"item.previous": (n) => stepItem(-n),
		"item.first": onItem((_, root) => {
			const first = itemsIn(root)[0];
			if (first !== undefined) focusItem(first);
		}),
		"item.last": onItem((_, root) => {
			const last = itemsIn(root).at(-1);
			if (last !== undefined) focusItem(last);
		}),
		"item.open": onItem((item) => {
			const target = pressOf(item);
			if (target === undefined) return;
			press(target);
			if (target === togglerOf(item)) focusItem(item);
		}),
		"item.in": onItem((item) => {
			const toggler = togglerOf(item);
			if (toggler?.getAttribute("aria-expanded") === "false") {
				press(toggler);
				focusItem(item);
			} else stepItem(1);
		}),
		"item.out": onItem((item) => {
			const toggler = togglerOf(item);
			if (toggler?.getAttribute("aria-expanded") === "true") {
				press(toggler);
				focusItem(item);
				return;
			}
			const around = itemAt(item.parentElement);
			if (around !== null) focusItem(around);
		}),
		"item.select": readItem("chars"),
		"item.lines": readItem("lines"),
		"control.next": (n) => stepControl(n),
		"control.previous": (n) => stepControl(-n),
		"control.left": () => stepBeside("left"),
		"control.right": () => stepBeside("right"),
		"control.first": () => toControl((all) => all[0]),
		"control.last": () => toControl((all) => all.at(-1)),
		"control.pick": () => {
			if (onField()) return writeIn();
			const { all, at } = controlsNow();
			const target = all[at];
			if (target !== undefined) press(target);
			return target !== undefined;
		},
		"control.press": () => {
			const { all, at } = controlsNow();
			const target = all[at];
			if (target === undefined) return false;
			// A choice not picked yet is picked first, so that what is sent is always the one the keyboard is on.
			const ready = onField()
				? requestAt(target) !== null && heldBy(target).trim() !== ""
				: isPicked(target) && (isOn(target) || !target.matches('[role="radio"], [type="radio"]'));
			const submit = ready ? submitOf(target) : undefined;
			if (submit === undefined) return own["control.pick"](1);
			press(submit);
			later(sync, SENT_MS);
			return true;
		},
		"control.write": writeIn,
		"request.focus": toRequest,
		"pane.left": () => !inRail(focused()) && (toPane("pi.layout.focus-left") || toRail()),
		"pane.right": () => {
			if (!inRail(focused())) return toPane("pi.layout.focus-right");
			toNormal();
			return true;
		},
		"pane.up": () => {
			if (!isComposer(focused())) return toPane("pi.layout.focus-up");
			toNormal();
			return true;
		},
		"pane.down": () => toPane("pi.layout.focus-down") || (!isTyping(focused()) && !inRail(focused()) && toInsert()),
		"session.previous": () => stepSession(-1),
		"session.next": () => stepSession(1),
		"rail.focus": toRail,
		"rail.down": (n) => moveRow(n),
		"rail.up": (n) => moveRow(-n),
		"rail.first": () => moveRow("first"),
		"rail.last": () => moveRow("last"),
		"rail.open": () => {
			const row = focused();
			if (row instanceof HTMLElement) openSession(row);
			return true;
		},
		"cursor.left": times(() => cursor.chars("backward")),
		"cursor.right": times(() => cursor.chars("forward")),
		"cursor.down": (n) => readLines("forward", n),
		"cursor.up": (n) => readLines("backward", n),
		"cursor.wordNext": times(() => cursor.wordNext()),
		"cursor.wordBack": times(() => cursor.wordBack()),
		"cursor.wordEnd": times(() => cursor.wordEnd()),
		"cursor.lineStart": did(() => cursor.lineEdge("backward")),
		"cursor.lineEnd": did(() => cursor.lineEdge("forward")),
		"cursor.blockNext": times(() => cursor.part("forward", "block")),
		"cursor.blockBack": times(() => cursor.part("backward", "block")),
		"cursor.messageNext": times(() => cursor.part("forward", "message")),
		"cursor.messageBack": times(() => cursor.part("backward", "message")),
		"cursor.top": did(() => cursor.edge("first")),
		"cursor.bottom": did(() => cursor.edge("last")),
		"cursor.press": () => {
			const target = cursor.pressable();
			if (target !== undefined) {
				press(target);
				return true;
			}
			// On a request's words: into it, on the choice under the cursor.
			const at = cursor.element();
			const request = openRequests().find((each) => each.contains(at));
			if (request === undefined) return false;
			enterRequest(
				request,
				controlsIn(request).find((each) => at !== null && each.closest("label")?.contains(at)),
			);
			return true;
		},
		"scroll.down": (n) => scroll(() => LINE_PX * n),
		"scroll.up": (n) => scroll(() => -LINE_PX * n),
		"scroll.halfDown": () => scroll((height) => height / 2),
		"scroll.halfUp": () => scroll((height) => -height / 2),
		"scroll.pageDown": () => scroll((height) => height - LINE_PX),
		"scroll.pageUp": () => scroll((height) => LINE_PX - height),
		"visual.chars": did(() => cursor.select("chars")),
		"visual.lines": did(() => cursor.select("lines")),
		"visual.swap": did(() => cursor.swap()),
		"visual.cancel": did(() => {
			cursor.cancel();
			reading = false;
		}),
		"visual.copy": () => {
			const copied = cursor.copy();
			cursor.cancel();
			reading = false;
			showNote(copied ? "Copied" : "Couldn't copy");
			return true;
		},
		"visual.quote": quote,
		"copy.line": did(() => showNote(cursor.copyLine() ? "Copied" : "Couldn't copy")),
		"hints.show": () => {
			const links = linkHints();
			typed = "";
			setState({ links });
			return links.length > 0;
		},
		"help.show": did(() => setState({ hints: hintsAt(contextsNow(focused()), ""), help: true })),
	};

	const run = (action: Action, label: string, n: number) => {
		const parts = action.split("|");
		const done = isOwn(action) ? own[action](n) : pi(...parts.map((part) => part.slice("pi:".length)));
		if (!done) showNote(`Not here: ${label === "" ? action : label}`);
		// Moving in the text takes the keyboard back from a button pressed before, or Enter would press that again.
		if (
			/^(cursor|visual)\./.test(action) &&
			itemsRoot() === null &&
			action !== "cursor.press" &&
			choices() === null &&
			isControl(focused())
		)
			focusPane();
		sync();
	};

	const take = (event: Event) => {
		event.preventDefault();
		event.stopImmediatePropagation();
	};

	/** A key while labels show: one of a label's, or the end of them. */
	const readLink = (event: KeyboardEvent, token: string) => {
		take(event);
		typed += token;
		const links = state.links.filter(({ label }) => label.startsWith(typed));
		const only = links.length === 1 && links[0]?.label === typed ? links[0] : undefined;
		if (only === undefined && links.length > 0 && token.length === 1) {
			setState({ links, pending: typed });
			return;
		}
		setState({ links: IDLE.links });
		endRun();
		if (only === undefined) return;
		press(only.element);
		later(sync, 0);
	};

	/** `jk` typed at once in a field: takes the `j` back. `false`: just a letter. */
	const escapes = (event: KeyboardEvent, token: string): boolean => {
		const { insertEscape } = config();
		if (insertEscape === null) return false;
		const [first, second] = insertEscape;
		const quick = performance.now() - escapeFrom <= ESCAPE_MS;
		escapeFrom = 0;
		if (token === second && quick) {
			take(event);
			document.execCommand("delete");
			toNormal();
			return true;
		}
		if (token === first && !event.repeat) escapeFrom = performance.now();
		return false;
	};

	const pressed = (event: KeyboardEvent) => {
		if (event.isComposing || event.keyCode === 229 || !event.isTrusted) return;
		pointing = false;
		const read = tokenOf(event);
		// Pi's command menu, the way out of anything, is Ctrl+K off a Mac; in a terminal it is the shell's.
		const menuKey = read === "C-k" && !appleDevice() && !isTerminal(focused());
		const token = menuKey ? null : read;
		if (token === null) {
			// A Cmd key is Pi's, and puts the keyboard where it wants.
			if (menuKey || (event.metaKey && event.key !== "Meta")) {
				stayNormalUntil = 0;
				endRun();
			}
			return;
		}
		if (state.links.length > 0) return readLink(event, token);
		const at = focused();
		const contexts = contextsNow(at);
		const typing = isTyping(at) && !isTerminal(at);
		const writing = contexts[0] === "insert" || contexts[0] === "field";
		if (typing && writing && typed === "" && escapes(event, token)) return;
		if (token === "Esc") {
			// A run, the help or an open list is what Esc closes first.
			if (typed !== "" || count !== undefined || state.hints.length > 0) {
				take(event);
				endRun();
				return;
			}
			if (typing && suggesting()) return;
			// A field of the page may use Esc itself (a rename puts the old name back): then leave it if it stays.
			const leaves = meaning(contexts, token);
			const bound = leaves.kind === "run" && leaves.action === "mode.normal";
			// A dialog closes at an Esc its field leaves alone, so there only a field known to use it is asked.
			const asks = contexts[0] === "insert" || (contexts[0] === "field" && takesEscape(at, entered));
			if (bound && asks && !isComposer(at) && at?.closest(".cm-content") == null) {
				later(() => {
					if (!event.defaultPrevented && focused() === at) toNormal();
				}, 0);
				return;
			}
		}
		if (token === "Enter" && typed === "" && isControl(at) && !isPicked(at)) {
			later(sync, SENT_MS);
			return;
		}
		const items = typed === "" && !typing && choices() === null && !inRail(at) ? itemsRoot() : null;
		if (items !== null && (contexts[0] === "items" || contexts[0] === "visual")) {
			const keys = contexts[0] === "visual" ? `v:${token}` : token;
			const own = paneKeys(items).find((each) => each.keys === keys);
			if (own !== undefined) {
				take(event);
				if (event.repeat) return;
				endRun();
				if (!pi(own.id)) showNote(`Not here: ${own.label}`);
				if (contexts[0] === "visual") {
					cursor.cancel();
					reading = false;
				}
				sync();
				return;
			}
		}
		// A held key adds nothing to a run: Space held is not Space twice.
		if (event.repeat && typed !== "") return take(event);
		if (contexts.includes("normal") && typed === "") {
			const next = countWith(count, token);
			if (next !== undefined) {
				take(event);
				count = next;
				setState({ pending: String(next), hints: IDLE.hints });
				return;
			}
		}
		const keys = typed === "" ? token : `${typed} ${token}`;
		const match = meaning(contexts, keys);
		if (match.kind === "pending") {
			take(event);
			typed = keys;
			setState({ pending: `${count ?? ""}${keys}`, hints: hintsAt(contexts, keys) });
			return;
		}
		const under = typed !== "" || count !== undefined;
		const n = count ?? 1;
		endRun();
		if (match.kind === "none") {
			// A run that leads nowhere is dropped with its last key, as in Vim.
			if (under) take(event);
			return;
		}
		take(event);
		if (event.repeat && !repeats(match.action)) return;
		spaced = token === "SPC";
		run(match.action, match.label, n);
	};

	const on = { capture: true, signal: stop.signal } as const;
	window.addEventListener("keydown", pressed, on);
	window.addEventListener(
		"keyup",
		(event) => {
			if (event.key !== " " || !spaced) return;
			spaced = false;
			take(event);
		},
		on,
	);
	window.addEventListener(
		"focusin",
		() => {
			endRun();
			const at = focused();
			landed = at instanceof HTMLElement ? at : undefined;
			entered = heldBy(at);
			const composer = sessionComposer(at);
			// Taken as the session came, not asked for; it may take it once more as it puts its caret.
			if (composer !== null && !met.has(composer) && !asked) stayNormalUntil = performance.now() + LAND_NORMAL_MS;
			meet(composer);
			const closed = overlaid && overlay() === undefined;
			overlaid = overlay() !== undefined;
			if (performance.now() < stayNormalUntil && (isComposer(at) || isTerminal(at))) toNormal();
			// A closed menu gives the keyboard to the pane's first button where the pane itself had it.
			else if (closed && !isTyping(at) && textRegion()?.contains(at) && requestAt(at) === null) toNormal();
			else sync();
		},
		on,
	);
	window.addEventListener("focusout", () => later(sync, 0), on);
	window.addEventListener(
		"pointerdown",
		(event) => {
			pointing = true;
			if (event.target instanceof Element) meet(sessionComposer(event.target));
			stayNormalUntil = 0;
			setState({ links: IDLE.links });
			endRun();
		},
		on,
	);
	window.addEventListener(
		"pointerup",
		(event) => {
			pointing = false;
			if (!event.isTrusted) return;
			later(() => {
				if (!isTyping(focused())) cursor.adopt();
				sync();
			}, 0);
		},
		on,
	);
	window.addEventListener(
		"pointercancel",
		() => {
			pointing = false;
		},
		on,
	);
	document.documentElement.toggleAttribute(ON, true);
	sync();
	return () => {
		document.documentElement.removeAttribute(ON);
		stop.abort();
		for (const timer of timers) clearTimeout(timer);
		cursor.hide();
		setState({ ...IDLE, composers: composers.size });
	};
}
