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
	overlay: '[data-command-scope="overlay"]',
	list: '[role="menu"], [role="listbox"], [role="combobox"]',
	message: "[data-row-key]",
	block: "p, li, pre, h1, h2, h3, h4, h5, h6, tr, blockquote",
	typing:
		'input:not([type="button"], [type="checkbox"], [type="radio"], [type="submit"], [type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
	pressable:
		'a[href], button, [role="button"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="radio"], [role="option"], [contenteditable="true"], input, textarea',
} as const;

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
export function contextsAt(element: Element | null, selecting: boolean): readonly When[] {
	if (isTerminal(element)) return ["terminal"];
	if (element?.closest(AT.recorder) != null) return [];
	const open = overlay();
	if (open !== undefined) {
		const list = element?.closest(AT.list) != null || open.matches(AT.list);
		return list || isTyping(element) ? ["overlay"] : ["sheet"];
	}
	if (isTyping(element)) return ["insert", "any"];
	if (inRail(element)) return ["rail", "normal", "any"];
	if (element?.closest(AT.tree) != null) return ["tree", "normal", "any"];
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

/** Everything a pointer could press now, on screen and not covered. */
export function pressables(): readonly HTMLElement[] {
	const root: ParentNode = overlay() ?? document;
	return [...root.querySelectorAll<HTMLElement>(AT.pressable)].filter((element) => {
		if (!shown(element) || element.matches(":disabled, [aria-disabled=true]")) return false;
		const box = element.getBoundingClientRect();
		const x = Math.min(innerWidth - 1, Math.max(0, box.left + Math.min(box.width / 2, 12)));
		const y = box.top + box.height / 2;
		if (y < 0 || y > innerHeight) return false;
		const top = document.elementFromPoint(x, y);
		return top !== null && (element.contains(top) || top.contains(element));
	});
}
