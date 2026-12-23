import assert from "node:assert/strict";
import { it } from "node:test";
import { configOf } from "../config.ts";
import type { When } from "../keymap.ts";
import { countWith, hintLabels, hintsAfter, matchKeys, tokenOf } from "../keys.ts";

const press = (key: string, held: Partial<Record<"ctrlKey" | "metaKey" | "altKey", boolean>> = {}) =>
	tokenOf({ key, ctrlKey: false, metaKey: false, altKey: false, ...held });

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
