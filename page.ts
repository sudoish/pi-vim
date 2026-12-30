// What the engine finds on Pi's pages, and how. It reads other plugins' marks (`data-…`), which are no contract: a Pi
// release may rename them, so every selector is here and nowhere else.

import type { When } from "./keymap.ts";

const AT = {
	pane: "[data-pane-body]",
	focusedPane: "[data-pane-group][data-focused] [data-pane-body]",
	/** A pane's text: what Select all takes (a transcript, a document, a file, a diff), a Markdown file, a run's steps. */
	text: "[data-selectable], [data-files-markdown], [data-transcript-steps]",
	composer: "[data-message]",
	suggestions: "[data-suggestions]",
	terminal: "[data-terminal-input]",
	rail: "[data-coding-sidebar]",
	railRow: "a[data-coding-row], a[data-coding-thing]",
	sessionRow: '[data-coding-item-of="session"] a[data-coding-row]',
	tree: "[data-files-rows]",
	treeItem: "[data-files-rows] [data-files-entry]",
	/** Where Pi records a key for its own shortcuts: every press is the new key. */
	recorder: '[data-key-field], [data-keys-search="keys"]',
	/** Pi's hint while a two-step key (Cmd+; then w) waits for its second press. */
	keyPending: "[data-key-pending]",
	overlay: '[data-command-scope="overlay"]',
	/** Fields of a dialog that use Esc themselves: always, or once there is something in them to take back. */
	renames: "[data-things-rename], [data-things-row-rename]",
	takesBack: '[data-me-name-field], [data-things-make-name], [type="search"]',
	/** A field that moves a list below it (the command menu), and what opens as one. */
	combobox: '[role="combobox"]',
	menu: '[role="menu"], [role="listbox"]',
	/** What the agent asks, in the conversation: a question, an approval; and one opened beside the Inbox. */
	request: '[data-transcript-entry="pi.things.request"]',
	requestPane: "[data-request-pane]",
	/** What closes a dialog, as Esc does: no choice in it. */
	closes: "[data-sheet-close], [data-command-close]",
	/** Off, or drawn for the page's own use (the input behind a radio). */
	unusable: ":disabled, [data-disabled], [aria-disabled=true], [aria-hidden=true]",
	/** Where Enter does nothing by itself, only Space. */
	picked: '[role="radio"], [role="checkbox"], [role="switch"], [type="radio"], [type="checkbox"]',
	/** What `{` and `}` go between: a conversation's messages, and what another plugin marks as its parts. */
	message: "[data-row-key], [data-vim-part]",
	block: "p, li, pre, h1, h2, h3, h4, h5, h6, tr, blockquote",
	typing:
		'input:not([type="button"], [type="checkbox"], [type="radio"], [type="submit"], [type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
	pressable:
		'a[href], button, [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="radio"], [role="option"], [role="combobox"], [contenteditable="true"], input, textarea, select, summary',
} as const;

/** Another plugin's parts (README.md, "For other plugins"), and the mark on the one the cursor is in. */
const PART = "[data-vim-part]";
const HERE = "data-vim-here";

export const MESSAGE = AT.message;
export const BLOCK = AT.block;

/** The element with the keyboard, inside a shadow root too (Pi's text editor draws in one). */
export function focused(): Element | null {
	let at = document.activeElement;
	while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
	return at;
}

export function shown(element: Element | null | undefined): element is HTMLElement {
	if (!(element instanceof HTMLElement) || element.closest("[inert]") !== null) return false;
	const box = element.getBoundingClientRect();
	return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
}

export const isTyping = (element: Element | null): boolean => element?.closest(AT.typing) != null;
export const isTerminal = (element: Element | null): boolean => element?.closest(AT.terminal) != null;
export const isComposer = (element: Element | null): boolean => element?.closest(AT.composer) != null;
export const inRail = (element: Element | null): boolean => element?.closest(AT.rail) != null;
export const suggesting = (): boolean => shown(document.querySelector(AT.suggestions));

/** Whether Pi waits for the second press of a two-step key, which is then Pi's whatever it is. */
export const keyPending = (): boolean => document.querySelector(AT.keyPending) !== null;

/** Whether `element` is one Enter does nothing to by itself: a radio, a checkbox, a switch. */
export const isPicked = (element: Element | null): boolean => element?.matches(AT.picked) === true;

/** Whether the browser itself presses `element` at Enter or Space. */
export const isPressable = (element: Element | null): boolean => element?.matches(AT.pressable) === true;

export const heldBy = (element: Element | null): string =>
	element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : "";

/** Whether a dialog's field has a use for Esc itself, `entered` being what it held at first: an old name, a search. */
export function takesEscape(field: Element | null, entered: string): boolean {
	if (field === null) return false;
	if (field.matches(AT.renames)) return true;
	const before = field.matches('[type="search"]') ? "" : entered;
	return field.matches(AT.takesBack) && heldBy(field) !== before;
}

/** Whether a control of the page has the keyboard, which Enter presses: not a row the rail's or the tree's keys open. */
export const isControl = (element: Element | null): boolean =>
	element?.matches(AT.pressable) === true && !element.matches(`${AT.railRow}, ${AT.treeItem}`) && !isTyping(element);

/** The topmost open popup or sheet. */
export const overlay = (): HTMLElement | undefined =>
	[...document.querySelectorAll<HTMLElement>(AT.overlay)].filter(shown).at(-1);

export type Mode = "normal" | "insert" | "visual" | "terminal";

/** The mode is where the keyboard is, never a flag of its own: it can't disagree with what a key would do. */
export function modeAt(element: Element | null, selecting: boolean): Mode {
	if (isTerminal(element)) return "terminal";
	if (isTyping(element)) return "insert";
	return selecting ? "visual" : "normal";
}

/** The contexts in force for a press at `element`, the most specific first. */
export function contextsAt(element: Element | null, selecting: boolean, reading = false): readonly When[] {
	if (isTerminal(element)) return ["terminal"];
	if (element?.closest(AT.recorder) != null) return [];
	const open = overlay();
	if (isTyping(element)) {
		if (open !== undefined) return element?.closest(AT.combobox) != null ? ["overlay"] : ["field", "overlay"];
		return requestAt(element) === null ? ["insert", "any"] : ["field", "insert", "any"];
	}
	if (element?.closest(AT.menu) != null || open?.matches(AT.menu)) return ["menu", "overlay"];
	if (open !== undefined) return ["sheet"];
	if (element?.closest(AT.requestPane) != null) return ["sheet", "normal", "any"];
	if (requestAt(element) !== null) return ["request", "normal", "any"];
	if (inRail(element)) return ["rail", "normal", "any"];
	if (element?.closest(AT.tree) != null) return ["tree", "normal", "any"];
	if (itemsRoot() !== null && !selecting && !reading) return ["items", "normal", "any"];
	if (textRegion() === null) return ["normal", "any"];
	return selecting ? ["visual", "text", "normal", "any"] : ["text", "normal", "any"];
}

/** The pane the keyboard is in, else the one the layout focuses, else the page's main area. */
export function pane(): HTMLElement | null {
	const around = focused()?.closest<HTMLElement>(AT.pane);
	return around ?? document.querySelector<HTMLElement>(AT.focusedPane) ?? document.querySelector("main main, main");
}

/** The text the cursor moves in: the pane's selectable region. */
export function textRegion(): HTMLElement | null {
	const found = pane()?.querySelector<HTMLElement>(AT.text) ?? null;
	return shown(found) ? found : null;
}

/** What scrolls around (or, for a pane without a text, in) `from`. */
export function scrollerOf(from: HTMLElement): HTMLElement | null {
	for (let at: HTMLElement | null = from; at !== null; at = at.parentElement) if (scrolls(at)) return at;
	return null;
}

export function scrollerIn(root: HTMLElement): HTMLElement | null {
	if (scrolls(root)) return root;
	const inside = [...root.querySelectorAll<HTMLElement>("*")].filter(scrolls);
	const area = (element: HTMLElement) => element.clientWidth * element.clientHeight;
	return inside.sort((a, b) => area(b) - area(a))[0] ?? null;
}

const scrolls = (element: HTMLElement): boolean =>
	element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY);

/** Takes the keyboard out of a field and gives it to the pane, whose commands then answer. */
export function focusPane(): void {
	const at = focused();
	const items = itemsRoot();
	const thing = items === null ? undefined : currentItem(items);
	if (thing !== undefined) {
		focusItem(thing);
		return;
	}
	const region = textRegion();
	const root = pane();
	const item = [...(root?.querySelectorAll<HTMLElement>(AT.treeItem) ?? [])].find((each) => each.tabIndex >= 0);
	const target = (region === null ? null : scrollerOf(region)) ?? item ?? root;
	if (target !== null && target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
	target?.focus({ preventScroll: true });
	// The field may have kept the keyboard, or taken it back: a terminal takes its pane's focus.
	const now = focused();
	if (now instanceof HTMLElement && ((now === at && now !== target) || isTyping(now))) now.blur();
}

/** Makes the pane around `element` the layout's, which hears of it only by a pointer's press on the pane. */
export function enterPane(element: Element): void {
	const init = { bubbles: true, composed: true, button: 0, isPrimary: true, pointerId: 1, pointerType: "mouse" };
	const target = element.closest(AT.pane);
	target?.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
	target?.dispatchEvent(new PointerEvent("pointerup", init));
}

/** Puts the keyboard in the pane's file tree; `false` where there is none, or it is there already. */
export function enterTree(): boolean {
	const item = pane()?.querySelector<HTMLElement>(AT.treeItem);
	if (item == null || focused()?.closest(AT.tree) != null) return false;
	focusPane();
	return true;
}

/** Where typing goes in the pane: its composer, terminal, editor or first field. */
export function field(): HTMLElement | null {
	const root = pane();
	if (root === null) return null;
	const editor = root.querySelector("[data-text-editor]")?.shadowRoot?.querySelector<HTMLElement>(".cm-content");
	const found = [
		root.querySelector<HTMLElement>(AT.composer),
		root.querySelector<HTMLElement>(AT.terminal),
		editor,
		...root.querySelectorAll<HTMLElement>(AT.typing),
	];
	return found.find((each) => each != null) ?? null;
}

export const railRows = (): readonly HTMLElement[] =>
	[...document.querySelectorAll<HTMLElement>(`${AT.rail} :is(${AT.railRow})`)].filter(shown);

export const sessionRows = (): readonly HTMLElement[] =>
	[...document.querySelectorAll<HTMLElement>(`${AT.rail} ${AT.sessionRow}`)].filter(shown);

export const isActiveRow = (row: Element): boolean => row.hasAttribute("data-active");

/** The request of the agent `element` is in. */
export const requestAt = (element: Element | null): HTMLElement | null =>
	element?.closest<HTMLElement>(`${AT.request}, ${AT.requestPane}`) ?? null;

/** The dialog or the request whose controls the keys move between; `null`: neither has the keyboard. */
export const choices = (): HTMLElement | null => overlay() ?? requestAt(focused());

/** The pane's requests that still want an answer, the newest last. */
export const openRequests = (): readonly HTMLElement[] =>
	[...(pane()?.querySelectorAll<HTMLElement>(`${AT.request}, ${AT.requestPane}`) ?? [])].filter(
		(each) => controlsIn(each).length > 0,
	);

/** What can be pressed, picked or written in `root`, in the page's order, scrolled out of view or not. */
export const controlsIn = (root: HTMLElement): readonly HTMLElement[] =>
	[...root.querySelectorAll<HTMLElement>(AT.pressable)].filter(
		(each) => shown(each) && !each.matches(AT.closes) && each.closest(AT.unusable) === null,
	);

/**
 * The field a frame around it stands for. A field with the keyboard is typed in, so moving onto one gives the keyboard
 * to what is around it, and `i` or Enter goes in.
 */
const framed = new WeakMap<Element, HTMLElement>();
/** On that frame, for `vim.module.css`. */
const FRAME = "data-sudoish-vim-field";

/** The control the keyboard is on: the field, where it is on a field's frame. */
export function control(): HTMLElement | null {
	const at = focused();
	const field = at?.hasAttribute(FRAME) ? framed.get(at) : undefined;
	if (field?.isConnected) return field;
	return at instanceof HTMLElement && at !== document.body ? at : null;
}

/** Whether a radio, a checkbox or a switch is on. */
export const isOn = (element: Element): boolean =>
	element instanceof HTMLInputElement ? element.checked : element.getAttribute("aria-checked") === "true";

/** The button that sends the form `element` is in, while it can be pressed. */
export const submitOf = (element: Element): HTMLElement | undefined =>
	[...(element.closest("form")?.querySelectorAll<HTMLElement>('[type="submit"]') ?? [])].find(
		(each) => shown(each) && each.closest(AT.unusable) === null,
	);

/** Whether the keyboard is on a field without typing in it. */
export const onField = (): boolean => isTyping(control()) && !isTyping(focused());

/** Moves the keyboard onto `element`, without typing in it. */
export function focusControl(element: HTMLElement): void {
	const frame = isTyping(element) ? element.parentElement : null;
	if (frame !== null) {
		framed.set(frame, element);
		frame.setAttribute(FRAME, "");
		if (!frame.hasAttribute("tabindex")) frame.tabIndex = -1;
	}
	(frame ?? element).focus({ preventScroll: true });
	element.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** The nearest of `controls` beside `from`, on its line before another. */
export function beside(
	controls: readonly HTMLElement[],
	from: HTMLElement,
	way: "left" | "right",
): HTMLElement | undefined {
	const at = from.getBoundingClientRect();
	const away = (element: HTMLElement): number => {
		const box = element.getBoundingClientRect();
		const across = way === "right" ? box.left - at.right : at.left - box.right;
		if (across < -1) return Number.POSITIVE_INFINITY;
		const apart = Math.max(0, box.top - at.bottom, at.top - box.bottom);
		return across + apart * 4;
	};
	const near = controls.map((element) => ({ element, off: away(element) })).filter(({ off }) => Number.isFinite(off));
	return near.sort((a, b) => a.off - b.off)[0]?.element;
}

/** Everything a pointer could press now, on screen and not covered. */
export function pressables(): readonly HTMLElement[] {
	const root: ParentNode = overlay() ?? document;
	return [...root.querySelectorAll<HTMLElement>(AT.pressable)].filter((element) => {
		if (!shown(element) || element.closest(AT.unusable) !== null) return false;
		const box = element.getBoundingClientRect();
		const x = Math.min(innerWidth - 1, Math.max(0, box.left + Math.min(box.width / 2, 12)));
		const y = box.top + box.height / 2;
		if (y < 0 || y > innerHeight) return false;
		const top = document.elementFromPoint(x, y);
		return top !== null && (element.contains(top) || top.contains(element));
	});
}

/** Marks the part of another plugin's text that `element` is in, and no other; `null`: the cursor is nowhere. */
export function markPart(element: Element | null): void {
	const part = element?.closest(PART) ?? null;
	for (const each of document.querySelectorAll(`[${HERE}]`)) if (each !== part) each.removeAttribute(HERE);
	part?.toggleAttribute(HERE, true);
}

// A pane of things picked whole (`data-vim-items` on their root, `data-vim-item` on each).

const ITEMS = "[data-vim-items]";
const ITEM = "[data-vim-item]";
/** The thing the keyboard was on last in each pane, for the way back. */
const lastItem = new WeakMap<Element, HTMLElement>();

export function itemsRoot(): HTMLElement | null {
	const found = pane()?.querySelector<HTMLElement>(ITEMS) ?? null;
	return shown(found) ? found : null;
}
export const itemsIn = (root: HTMLElement): readonly HTMLElement[] =>
	[...root.querySelectorAll<HTMLElement>(ITEM)].filter((each) => shown(each) && each.closest(AT.unusable) === null);
export const itemAt = (element: Element | null): HTMLElement | null => element?.closest<HTMLElement>(ITEM) ?? null;

/** The thing to be on in `root`: the one with the keyboard, the last one, the first in view. */
export function currentItem(root: HTMLElement): HTMLElement | undefined {
	const at = itemAt(focused());
	if (at !== null && root.contains(at)) return at;
	const last = lastItem.get(root);
	if (last?.isConnected && shown(last)) return last;
	const top = scrollerOf(root)?.getBoundingClientRect().top ?? 0;
	return itemsIn(root).find((each) => each.getBoundingClientRect().bottom > top);
}

export function focusItem(item: HTMLElement): void {
	const root = item.closest(ITEMS);
	if (root !== null) lastItem.set(root, item);
	if (!item.hasAttribute("tabindex") && item.tabIndex < 0) item.tabIndex = -1;
	item.focus({ preventScroll: true });
	item.scrollIntoView({ block: "nearest" });
}

/** What opens and folds `item`: its own, not one of a thing inside it. */
export const togglerOf = (item: HTMLElement): HTMLElement | undefined =>
	[item, ...item.querySelectorAll<HTMLElement>("[aria-expanded]")].find(
		(each) => each.hasAttribute("aria-expanded") && itemAt(each) === item,
	);

/** What Enter does on `item`: opens it, presses it, or follows its link. */
export const pressOf = (item: HTMLElement): HTMLElement | undefined =>
	togglerOf(item) ??
	[item, ...item.querySelectorAll<HTMLElement>(AT.pressable)].find(
		(each) => each.matches(AT.pressable) && itemAt(each) === item,
	);

/** The keys the pane itself gives its commands (`data-vim-keys`, JSON: a key or `v:` and one, to `[command, label]`). */
export function paneKeys(
	root: HTMLElement,
): readonly { readonly keys: string; readonly id: string; readonly label: string }[] {
	try {
		const given = JSON.parse(root.dataset.vimKeys ?? "{}") as Record<string, [string, string]>;
		return Object.entries(given).map(([keys, [id, label]]) => ({ keys, id, label }));
	} catch {
		return [];
	}
}
