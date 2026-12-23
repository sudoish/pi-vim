// The plugin in a real browser, on a real Pi: what a stand-in can't tell (where the cursor is drawn, who gets a key,
// Pi's own markup still being what `page.ts` looks for). `npm run test:browser`, or with engines: `… -- webkit`.

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { startWorld } from "./world.mjs";

const engines = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["webkit", "chromium"];
const EXAMPLE = readFileSync(new URL("../../examples/sudoish.jsonc", import.meta.url), "utf8");
const world = await startWorld();
let failures = 0;

/** What the checks look at, all at once. */
const look = (page) =>
	page.evaluate(() => {
		const block = document.querySelector("[data-sudoish-vim-cursor]");
		const box = block && !block.hidden ? block.getBoundingClientRect() : undefined;
		const at = box && document.caretRangeFromPoint(box.left + 1, box.top + box.height / 2);
		const letter = document.createRange();
		if (at?.startContainer instanceof Text && at.startOffset < at.startContainer.length) {
			letter.setStart(at.startContainer, at.startOffset);
			letter.setEnd(at.startContainer, at.startOffset + 1);
		}
		const drawn = letter.getClientRects()[0];
		const words = (selector) => document.querySelector(selector)?.innerText.replace(/\s+/g, " ") ?? "";
		return {
			mode: document.querySelector("[data-sudoish-vim]")?.dataset.sudoishVim,
			said: words("[data-sudoish-vim]"),
			problems: document.querySelector("[data-sudoish-vim-problems]")?.title ?? "",
			keys: words("[data-sudoish-vim-keys]"),
			menu: words("[data-command-menu]"),
			cursors: document.querySelectorAll("[data-sudoish-vim-cursor]").length,
			text: at?.startContainer.data?.slice(at.startOffset, at.startOffset + 20) ?? "",
			y: box && box.top + (block.parentElement?.scrollTop ?? 0),
			off: box && drawn ? Math.abs(box.top - drawn.top) : undefined,
			selected: getSelection().toString(),
			draft: document.querySelector("[data-message]")?.innerText ?? "",
			session: location.pathname,
			panes: document.querySelectorAll("[data-pane-group]").length,
		};
	});

async function run(engine, pc) {
	const name = pc ? `${engine}, as on Windows` : engine;
	rmSync(world.settings, { force: true });
	const { browser, page, errors, app } = await world.open(engine, { pc });
	const mod = (await page.evaluate(() => /^Mac/.test(navigator.platform))) ? "Meta" : "Control";
	const press = async (...keys) => {
		for (const key of keys) await page.keyboard.press(key);
	};
	let checks = 0;
	/** Waits for `holds`, up to 10 s: a slow machine is no failure. */
	const check = async (what, holds) => {
		checks++;
		let seen;
		for (let i = 0; i < 100; i++) {
			seen = await look(page);
			if (holds(seen)) return seen;
			await page.waitForTimeout(100);
		}
		failures++;
		console.log(`  ✖ ${name}: ${what}\n    ${JSON.stringify(seen)}`);
		return seen;
	};
	const pick = async (query, title) => {
		await press(`${mod}+k`);
		await check("the command menu opens", ({ menu }) => menu !== "");
		// It shows a moment before it has the keyboard.
		await page.waitForFunction(() => document.activeElement?.closest("[data-command-menu]") != null);
		await page.keyboard.type(query);
		await page.locator("[data-command-menu]").getByText(title).first().click();
	};
	const save = (settings) =>
		writeFileSync(world.settings, typeof settings === "string" ? settings : JSON.stringify(settings));

	for (const words of ["Plan the parser", "Write the notes"]) {
		await page.goto(app);
		await page.locator("[data-message]").first().click();
		await page.keyboard.insertText(words);
		await press("Enter");
		await page.getByText("The last paragraph.").waitFor();
	}

	// Someone new.
	await check("off until asked for", ({ mode }) => mode === undefined);
	await pick("vim settings", "Vim settings");
	await page.getByText("Create my settings file").click();
	await check(
		"the file is made, and turns Vim keys on",
		({ mode, said }) => mode && said.includes("sudoish.vim.json"),
	);

	// A cursor in what you read.
	await press("Escape");
	await check(
		"normal mode, one cursor, on its letter",
		({ mode, cursors, off }) => mode === "normal" && cursors === 1 && off < 1,
	);
	await press("g", "g", ")", "w", "w");
	await check("words", ({ text }) => text.startsWith("you can"));
	await press("0", ")", ")", "V");
	await check(
		"a whole paragraph selected",
		({ mode, selected }) => mode === "visual" && /^Normal mode is.*h j k l\.$/s.test(selected.trim()),
	);
	await press("c");
	await check(
		"quoted into the message",
		({ mode, draft }) => mode === "insert" && draft.startsWith("> Normal mode is"),
	);
	await press(`${mod}+a`, "Backspace", "Escape");
	for (const [key, first, sign, last] of [
		["j", ["g", "g"], 1, "The last"],
		["k", ["G"], -1, "Write"],
	]) {
		await press(...first);
		let [before, still] = [await look(page), 0];
		for (let i = 0; i < 200 && still < 3; i++) {
			await press(key);
			const now = await look(page);
			if (now.cursors !== 1 || (now.y - before.y) * sign < -1) before.y = Number.NaN;
			still = Math.abs(now.y - before.y) < 1 ? still + 1 : 0;
			before = now;
		}
		const line = await page.evaluate(() => {
			const box = document.querySelector("[data-sudoish-vim-cursor]").getBoundingClientRect();
			return document.elementFromPoint(box.left + 1, box.top + box.height / 2)?.closest("p")?.innerText ?? "";
		});
		checks++;
		if (still < 3 || !line.startsWith(last)) {
			failures++;
			console.log(`  ✖ ${name}: ${key} goes from end to end\n    stopped on ${JSON.stringify(line)}`);
		}
	}
	await page.mouse.move(700, 300);
	await page.mouse.wheel(0, 120);
	await check("the cursor scrolls with its letter", ({ off }) => off === undefined || off < 1);

	// Settings, live.
	save(EXAMPLE);
	await check("an example without a problem", ({ problems }) => problems === "");
	await press("Escape");
	for (let i = 0; i < 20 && !(await look(page)).keys.includes("agents"); i++) {
		await press("Escape", "Space");
		await page.waitForTimeout(150);
	}
	await check("the leader's groups", ({ keys }) => keys.includes("+agents") && keys.includes("+windows"));
	await press("a");
	await check("a group's keys", ({ keys }) => keys.includes("Rename this session"));
	const { session } = await look(page);
	await press("j");
	await check("another session, still in normal mode", (now) => now.session !== session && now.mode === "normal");
	// Its page, not only its address: the composer comes with it.
	await page.locator("[data-transcript-user]").getByText("Plan the parser").waitFor();
	await press("i");
	await check("into its message", ({ mode }) => mode === "insert");
	await page.keyboard.type("hi");
	await press("j", "k");
	await check("jk leaves the message as it was", ({ mode, draft }) => mode === "normal" && draft.trim() === "hi");
	save({ enabled: true, map: { normal: { H: "session.previos", gg: "cursor.top", Q: "pi:pi.layout.clsoe" } } });
	await check(
		"mistakes said, with a way out",
		({ said, problems }) =>
			said.includes("3 problems") &&
			problems.includes('did you mean "session.previous"') &&
			problems.includes('did you mean "pi.layout.close"'),
	);
	save('{ "enabled": true, ');
	await check("a broken file said", ({ problems }) => problems.includes("can't be read"));
	save({ enabled: true, leader: "," });
	await check("a mended one is fine", ({ problems }) => problems === "");
	await press("Escape", ",");
	await check("another leader", ({ keys }) => keys.includes("Command menu"));
	await press("Escape");

	// Who gets a key.
	await press("i");
	await check("typing", ({ mode, cursors }) => mode === "insert" && cursors === 0);
	await pick("vim settings", "Vim settings");
	await page.getByText("Actions and commands").click();
	await page.waitForFunction(() => document.activeElement?.matches("[data-command-menu] input"));
	await page.keyboard.type("split");
	await check("names to bind", ({ menu }) => menu.includes("pi:pi.layout.split-right"));
	await press("Escape");
	await check("the menu closes", ({ menu }) => menu === "");
	await press("Escape");
	await page.locator("body").press(mod === "Meta" ? "Control+h" : "Alt+h");
	await check("to the sidebar", () => true);
	checks++;
	if (!(await page.evaluate(() => document.activeElement?.matches("[data-coding-row]")))) {
		failures++;
		console.log(`  ✖ ${name}: a pane key reaches the sidebar`);
	}
	await pick("turn vim", "Turn Vim keys on or off");
	await check("off again", ({ mode, cursors }) => mode === undefined && cursors === 0);
	if (errors.length > 0) {
		failures++;
		console.log(`  ✖ ${name}: errors on the page\n    ${errors.join("\n    ")}`);
	}
	console.log(`${name}: ${checks} checks`);
	await browser.close();
}

try {
	for (const engine of engines) await run(engine, false);
	if (engines.includes("chromium")) await run("chromium", true);
} finally {
	await world.close();
}
console.log(failures === 0 ? "all good" : `${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
