import assert from "node:assert/strict";
import { it } from "node:test";
import { configOf } from "../config.ts";
import type { When } from "../keymap.ts";
import { countWith, hintLabels, hintsAfter, matchKeys, repeats, tokenOf } from "../keys.ts";

const press = (key: string, held: Partial<Parameters<typeof tokenOf>[0]> = {}) =>
	tokenOf({ key, code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...held });

const TEXT: When[] = ["text", "normal", "any"];
const run = (raw: unknown, contexts: When[], typed: string) => {
	const match = matchKeys(configOf(raw).keymaps, contexts, typed);
	return match.kind === "run" ? match.action : match.kind;
};

it("names presses, and never reads Cmd", () => {
	assert.equal(press(" "), "SPC");
	assert.equal(press("G"), "G");
	assert.equal(press("D", { ctrlKey: true }), "C-d");
	assert.equal(press("k", { metaKey: true }), null);
	assert.equal(press("Shift"), null);
});

it("reads the key under a Mac's Option, whatever that types", () => {
	assert.equal(press("≈", { altKey: true, code: "KeyX" }), "A-x");
	assert.equal(press("Dead", { altKey: true, code: "KeyN" }), "A-n");
	assert.equal(press("˛", { altKey: true, shiftKey: true, code: "KeyX" }), "A-X");
	assert.equal(press("x", { altKey: true, code: "KeyX" }), "A-x");
	assert.equal(press("Dead"), null);
	assert.equal(press("@", { altKey: true, ctrlKey: true, code: "KeyQ" }), null, "AltGr types");
});

it("lets a held key move, and do nothing else again", () => {
	for (const action of ["cursor.down", "cursor.wordNext", "scroll.down", "rail.up", "list.down"] as const)
		assert.ok(repeats(action), action);
	for (const action of ["pi:pi.layout.close", "session.next", "copy.line", "visual.quote", "list.open"] as const)
		assert.ok(!repeats(action), action);
});

it("runs the most specific context's binding, and waits for a longer one", () => {
	assert.equal(run(undefined, TEXT, "j"), "cursor.down");
	assert.equal(run(undefined, ["normal", "any"], "j"), "scroll.down");
	assert.equal(run(undefined, TEXT, "y"), "pending");
	assert.equal(run(undefined, ["visual", ...TEXT], "y"), "visual.copy");
	assert.equal(run(undefined, ["insert", "any"], "j"), "none");
});

it("lets a person's own key win over the plugin's, whichever context each is in", () => {
	assert.equal(run({ map: { normal: { j: "rail.focus" } } }, TEXT, "j"), "rail.focus");
	// A longer one of theirs is waited for where the plugin has a whole one; the plugin's others stay.
	const longer = { map: { normal: { "Leader x": "rail.focus", "f f": "rail.focus" } } };
	assert.equal(run(longer, TEXT, "f"), "pending");
	assert.equal(run(longer, TEXT, "f f"), "rail.focus");
	assert.equal(run(longer, TEXT, "SPC SPC"), "pi:pi.commands.open");
});

it("lists what may follow, one row a key, the groups named", () => {
	const { keymaps, groups } = configOf({
		groups: { "Leader a": "agents" },
		map: { normal: { "Leader a n": "session.next" } },
	});
	const after = hintsAfter(keymaps, groups, TEXT, "SPC");
	assert.deepEqual(
		after.find(({ key }) => key === "a"),
		{ key: "a", label: "agents", action: undefined },
	);
	assert.equal(new Set(after.map(({ key }) => key)).size, after.length);
});

it("reads counts, a leading 0 being a motion", () => {
	assert.equal(countWith(undefined, "0"), undefined);
	assert.equal(countWith(1, "0"), 10);
	assert.equal(countWith(undefined, "j"), undefined);
	assert.equal(countWith(99, "9"), 200);
});

it("labels links with no label the start of another", () => {
	for (const count of [0, 1, 14, 15, 300]) {
		const labels = hintLabels(count);
		assert.equal(labels.length, count);
		assert.equal(new Set(labels).size, count);
		assert.ok(new Set(labels.map((label) => label.length)).size <= 1);
	}
});

it("moves among choices, and keeps letters for who types", () => {
	const request: When[] = ["request", "normal", "any"];
	assert.equal(run({}, request, "j"), "control.next");
	assert.equal(run({}, request, "Esc"), "mode.normal");
	assert.equal(run({}, request, "SPC"), "control.pick");
	assert.equal(run({}, request, "C-d"), "scroll.halfDown");
	assert.equal(run({}, ["sheet"], "Esc"), "none");
	assert.equal(run({}, ["menu", "overlay"], "k"), "list.up");
	assert.equal(run({}, ["field", "overlay"], "j"), "none");
	assert.equal(run({}, ["field", "overlay"], "C-j"), "control.next");
	assert.ok(repeats("control.next") && !repeats("control.press"));
});

it("centres the view with zz, in a text and while selecting", () => {
	assert.equal(run(undefined, TEXT, "z"), "pending");
	assert.equal(run(undefined, TEXT, "z z"), "cursor.center");
	assert.equal(run(undefined, ["visual", ...TEXT], "z z"), "cursor.center");
});
