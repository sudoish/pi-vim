import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { it } from "node:test";
import { type Config, configOf, menuKeyTaken, unknownCommands } from "../config.ts";
import { DEFAULTS, defaultsOn } from "../keymap.ts";
import { STARTER } from "../starter.ts";

/** Comments out, as Pi's reader does: only whole-line ones are written here. */
const parsed = (text: string): unknown => JSON.parse(text.replace(/^\s*\/\/.*$/gm, ""));
const own = (config: Config) => config.keymaps[0];
const problem = (raw: unknown): string => {
	const { problems } = configOf(raw);
	assert.equal(problems.length, 1, JSON.stringify(problems));
	return problems[0] ?? "";
};
const normal = (map: Record<string, unknown>) => ({ map: { normal: map } });

it("has the plugin's keys alone without a file, each once and none hiding another", () => {
	const config = configOf(undefined);
	assert.deepEqual(config.problems, []);
	assert.equal(config.enabled, undefined);
	for (const [when, bindings] of Object.entries(DEFAULTS)) {
		const keys = bindings.map(([each]) => each);
		assert.equal(new Set(keys).size, keys.length, when);
		for (const each of keys) assert.ok(!keys.some((other) => other.startsWith(`${each} `)), `${when}: ${each}`);
	}
});

it("takes every example and the file it writes for people without a problem", () => {
	const examples = readdirSync(new URL("../examples/", import.meta.url));
	assert.ok(examples.length > 0);
	for (const name of examples) {
		const config = configOf(parsed(readFileSync(new URL(`../examples/${name}`, import.meta.url), "utf8")));
		assert.deepEqual(config.problems, [], name);
	}
	assert.deepEqual(configOf(parsed(STARTER)).problems, []);
});

it("reads keys however people write them", () => {
	const config = configOf({
		leader: ",",
		map: { normal: { "Leader a": "rail.focus", "Ctrl+X": "rail.focus", "space escape": "rail.focus" } },
	});
	assert.deepEqual(
		own(config)?.normal.map(([keys]) => keys),
		[", a", "C-x", "SPC Esc"],
	);
	assert.ok(
		config.keymaps[1]?.normal.some(([keys]) => keys === ", ,"),
		"the plugin's own leader keys move with it",
	);
});

it("tries several commands in turn, and takes a label", () => {
	const config = configOf(normal({ x: { run: ["pi:a.b.c", "pi:a.b.d"], label: "Both" }, z: "session.next" }));
	assert.deepEqual(own(config)?.normal, [
		["x", "pi:a.b.c|pi:a.b.d", "Both"],
		["z", "session.next", "Next session"],
	]);
});

it("takes the plugin's keys away: one, or all", () => {
	const less = configOf({ unmap: { normal: ["C-c"] } });
	assert.deepEqual(less.problems, []);
	assert.ok(!less.keymaps[1]?.normal.some(([keys]) => keys === "C-c"));
	assert.ok(Object.values(configOf({ defaults: false }).keymaps[1] ?? {}).every((bindings) => bindings.length === 0));
});

it("leaves out what it can't use, says why, and keeps the rest", () => {
	const config = configOf(normal({ H: "session.previos", L: "session.next" }));
	assert.equal(own(config)?.normal.length, 1);
	assert.match(config.problems[0] ?? "", /"session.previos" isn't an action; did you mean "session.previous"\?/);
	assert.match(problem(normal({ gg: "cursor.top" })), /write "g g"/);
	assert.match(problem(normal({ Spcae: "cursor.top" })), /did you mean/);
	assert.match(problem(normal({ "Cmd+j": "cursor.top" })), /Cmd keys stay Pi's/);
	assert.match(problem(normal({ "5": "cursor.top" })), /begins a count/);
	assert.match(problem(normal({ x: "pi.layout.close" })), /did you mean "pi:pi.layout.close"/);
	assert.match(problem(normal({ "Leader a": "rail.focus", "Leader a n": "session.next" })), /runs before "SPC a n"/);
	assert.match(problem({ map: { normall: {} } }), /did you mean "normal"/);
	assert.match(problem({ leeder: "," }), /did you mean "leader"/);
	assert.match(problem({ insertEscape: "j" }), /two characters/);
	assert.match(problem({ unmap: { normal: ["Q"] } }), /no such key/);
	assert.match(problem([]), /must be an object/);
	assert.match(problem(normal({ constructor: "cursor.top" })), /isn't a key/);
});

it("never takes a letter from someone typing", () => {
	for (const when of ["insert", "any", "terminal", "overlay", "field"]) {
		assert.match(problem({ map: { [when]: { j: "mode.normal" } } }), /keep you from typing/);
		assert.match(problem({ map: { [when]: { "Leader x": "mode.normal" } } }), /keep you from typing/);
	}
	assert.deepEqual(configOf({ map: { insert: { "C-g": "mode.normal" } } }).problems, []);
});

it("says which commands no plugin has", () => {
	const config = configOf(normal({ x: "pi:pi.layout.clsoe", z: "pi:pi.layout.tab=2" }));
	assert.deepEqual(unknownCommands(config, new Set(["pi.layout.close", "pi.layout.tab"])), [
		'map normal "x": no plugin here has the command "pi.layout.clsoe"; did you mean "pi.layout.close"?',
	]);
});

it("survives anything a file may hold", () => {
	for (const raw of [
		null,
		1,
		"x",
		{ map: 1 },
		{ map: { normal: { x: null, y: [], z: [1], w: { run: 1 } } } },
		{ groups: [] },
	])
		assert.doesNotThrow(() => configOf(raw));
});

it("leaves Ctrl to the browser off a Mac, where it is what Cmd is on one", () => {
	const theirs = ["C-k", "C-c", "C-f", "C-n", "C-t", "C-w", "C-v", "C-x", "C-a", "C-r"];
	for (const [when, bindings] of Object.entries(defaultsOn(false)))
		if (when !== "terminal")
			for (const [keys] of bindings) assert.ok(!theirs.includes(keys.split(" ")[0] ?? ""), `${when}: ${keys}`);
	const actions = (apple: boolean) => Object.values(defaultsOn(apple)).map((each) => each.map(([, action]) => action));
	assert.deepEqual(actions(false), actions(true), "the same actions, on other keys");
	// One file for a Mac and a PC.
	for (const apple of [true, false])
		assert.deepEqual(configOf({ unmap: { normal: ["C-c", "A-c"] } }, apple).problems, []);
	const mine = normal({ "C-k": "session.next" });
	assert.equal(menuKeyTaken(configOf(mine, false), false).length, 1);
	assert.deepEqual(menuKeyTaken(configOf(mine), true), []);
});
