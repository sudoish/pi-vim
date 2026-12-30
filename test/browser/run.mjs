// The plugin in a real browser, on a real Pi: what a stand-in can't tell (where the cursor is drawn, who gets a key,
// Pi's own markup still being what `page.ts` looks for). `npm run test:browser`, or with engines: `… -- webkit`.

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { startWorld } from "./world.mjs";

const engines = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["webkit", "chromium"];
const EXAMPLE = readFileSync(new URL("../../examples/sudoish.jsonc", import.meta.url), "utf8");
const world = await startWorld();
let failures = 0;
/** What makes the agent ask (`world.mjs`): a choice, a text, and Admin at the place the session is in. */
const ASKS = `Run: await tools.pi__things__workspace__ask({ question: "Which one?", choices: ["Red", "Green", "Blue"] });
await tools.pi__things__workspace__ask({ question: "Say why" });
const places = await tools.pi__things__workspace__workspaces({});
await tools.pi__things__workspace__ask_elevation({ workspace: places.at(-1).workspace, why: "To test" });`;

const ASK_AGAIN = `Run: await tools.pi__things__workspace__ask({ question: "Which way?", choices: ["North", "South"] });`;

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
			// The control the keyboard is on, by its words; a field's frame by its field's.
			on: (() => {
				const at = document.activeElement;
				// The conversation itself: its first words are no control's.
				if (at?.querySelector("[data-row-key]")) return "";
				const field = at?.matches("[data-sudoish-vim-field]") ? at.querySelector("input, textarea") : at;
				return (
					at?.getAttribute("data-coding-answer") ??
					field?.getAttribute("aria-label") ??
					field?.getAttribute("placeholder") ??
					at?.innerText?.trim().split("\n")[0] ??
					""
				);
			})(),
			picked: document.querySelector('[role="radio"][aria-checked="true"]')?.dataset.codingAnswer ?? "",
			asked: document.querySelectorAll('[data-transcript-entry="pi.things.request"] form').length,
			reviews: [...document.querySelectorAll('[data-transcript-entry="pi.things.request"] button')].length,
			sheets: document.querySelectorAll("[data-sheet-frame]").length,
			menus: document.querySelectorAll('[role="menu"]').length,
		};
	});

const save = (settings) =>
	writeFileSync(world.settings, typeof settings === "string" ? settings : JSON.stringify(settings));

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

	// The mouse: what it selects is left as drawn, and copies so.
	await press("g", "g", ")");
	// The wheel's scrolling ends when it does: the place of the text once it stands still.
	const paragraph = page.locator("[data-transcript-markdown] p").first();
	let first = await paragraph.boundingBox();
	for (let still = 0; still < 3; ) {
		await page.waitForTimeout(100);
		const now = await paragraph.boundingBox();
		still = now.y === first.y ? still + 1 : 0;
		first = now;
	}
	await page.mouse.move(first.x + 38, first.y + 12);
	await page.mouse.down();
	await page.mouse.move(first.x + 118, first.y + 12, { steps: 4 });
	const { selected } = await look(page);
	await page.mouse.up();
	await page.waitForTimeout(200);
	await check(
		`a drag selects ${JSON.stringify(selected)}`,
		(now) => now.mode === "visual" && now.selected === selected,
	);
	await press("Escape");
	await check("Esc lets go of it", ({ mode, selected }) => mode === "normal" && selected === "");

	// Buttons keep Enter, and hints reach menus.
	await page.locator("[data-transcript-answer-foot] button").first().waitFor();
	await page.evaluate(() => {
		const copy = document.querySelector("[data-transcript-answer-foot] button");
		copy.addEventListener("click", () => copy.setAttribute("data-pressed-once", ""), { once: true });
		copy.focus();
	});
	await press("Enter");
	checks++;
	if ((await page.locator("[data-pressed-once]").count()) !== 1) {
		failures++;
		console.log(`  ✖ ${name}: Enter presses the button that has the keyboard`);
	}
	await press("j");
	checks++;
	if (await page.evaluate(() => document.activeElement?.matches("button"))) {
		failures++;
		console.log(`  ✖ ${name}: moving takes the keyboard back from a button`);
	}
	await press("f");
	const label = await page.evaluate(() => {
		const plus = document.querySelector("[data-coding-add]").getBoundingClientRect();
		const away = (hint) => Math.hypot(hint.offsetLeft - plus.left + 4, hint.offsetTop - plus.top + 4);
		const hints = [...document.querySelectorAll("[data-sudoish-vim-link]")];
		return hints.sort((a, b) => away(a) - away(b))[0]?.dataset.sudoishVimLink ?? "";
	});
	await page.keyboard.type(label);
	await page.getByRole("menuitem").first().waitFor();
	await press("Escape");
	await page.getByRole("menuitem").first().waitFor({ state: "detached" });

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
	const sidebar = () =>
		page.evaluate(() => document.querySelector("[data-coding-sidebar]").getBoundingClientRect().width);
	const wide = await sidebar();
	if (mod === "Meta") {
		// Held, a key runs a command once: a sidebar hidden, not hidden and shown again.
		await page.keyboard.down("Control");
		for (let i = 0; i < 4; i++) await page.keyboard.down("n");
		await page.keyboard.up("n");
		await page.keyboard.up("Control");
		await page.waitForTimeout(500);
		checks++;
		if ((await sidebar()) >= wide) {
			failures++;
			console.log(`  ✖ ${name}: a held key runs its command once`);
		}
		await press("Control+n");
		await page.waitForTimeout(500);
	}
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
	// Pi's own shortcut settings record any key, the plugin's too.
	await pick("your settings", "settings");
	await page.getByText("Keyboard shortcuts").first().click();
	await page.locator("[data-keys-by-keys]").click();
	const field = page.locator('[data-keys-search="keys"]').first();
	await field.waitFor();
	await page.waitForFunction(() => document.activeElement?.closest('[data-keys-search="keys"]') != null);
	await press("Control+j");
	checks++;
	const recorded = await page.evaluate(() => document.activeElement?.value ?? "");
	if (!/j$/.test(recorded)) {
		failures++;
		console.log(`  ✖ ${name}: a shortcut being recorded is left alone\n    recorded ${JSON.stringify(recorded)}`);
	}
	// The recording, then its field, then the dialog.
	await press("Escape", "Escape", "Escape");
	await page.locator('[data-command-scope="overlay"]').first().waitFor({ state: "detached" });

	// What the agent asks: a question with choices, one to write, an approval and its dialog.
	const ctrl = mod === "Meta" ? "Control" : "Alt";
	await page.goto(app);
	await page.locator("[data-message]").first().click();
	await page.keyboard.insertText(ASKS);
	await press("Enter");
	await page.getByText("The last paragraph.").waitFor();
	await check("asked three times", ({ asked, reviews }) => asked === 2 && reviews === 6);
	await press("Escape");
	await check("reading again", ({ mode, cursors }) => mode === "normal" && cursors === 1);
	await press("g", "r");
	await check("the newest request, on no answer yet", ({ on }) => on !== "Decline" && !/review/i.test(on));
	await press("k");
	await check("k to its last answer", ({ on }) => /review/i.test(on));
	await press("h");
	await check("h beside it", ({ on }) => on === "Decline");
	await press("l", "Enter");
	await check("its dialog", ({ sheets }) => sheets === 1);
	await press("j");
	const where = await check("j to the dialog's first choice", ({ on }) => /where/i.test(on));
	await press("j");
	await check("and the next", ({ on }) => on !== where.on && on !== "");
	await press("Enter");
	await check("a menu opens from it", ({ menus }) => menus === 1);
	await page.waitForFunction(() => document.activeElement?.closest('[role="menu"]') != null);
	await press("G");
	const end = await check("G to the menu's last", ({ on }) => on !== "");
	await press("k");
	await check("k in the menu", ({ on }) => on !== end.on);
	await press("g", "g", "j", "Escape");
	await check("the menu closes, the dialog stays", ({ menus, sheets }) => menus === 0 && sheets === 1);
	await press("G");
	await check("G to the approval", ({ on }) => /approve/i.test(on));
	await press("Escape");
	await check("Esc closes the dialog", ({ sheets }) => sheets === 0);
	await press("Escape", "g", "r", "g", "r");
	await check("the request before it", ({ on, mode }) => on === "Your answer" && mode === "normal");
	await press("i");
	await check("i writes in it", ({ mode }) => mode === "insert");
	await page.keyboard.type("jam");
	await press("Escape");
	await check("Esc goes back onto it", ({ on, mode }) => on === "Your answer" && mode === "normal");
	await press("i", `${ctrl}+j`);
	await check("a Ctrl key goes on from it", ({ on }) => on === "Decline");
	await press("j", "Enter");
	await check("Enter sends it", ({ asked }) => asked === 1);
	await page.waitForTimeout(500);
	await press("Escape", "g", "r");
	for (let i = 0; i < 3 && (await look(page)).on !== "Red"; i++) await press("g", "r");
	await check("a question's first choice, not picked", ({ on, picked }) => on === "Red" && picked === "");
	await press("j");
	await check("j moves without picking", ({ on, picked }) => on === "Green" && picked === "");
	await press("Enter");
	await check("Enter picks", ({ picked }) => picked === "Green");
	await press("G", "Enter");
	await check("and sends", ({ asked }) => asked === 0);
	await page.waitForTimeout(500);

	// Walking onto a question with j and k, and picking with Space, though it leads the person's own keys.
	save(EXAMPLE);
	await page.waitForTimeout(500);
	await press("i");
	await page.keyboard.insertText(ASK_AGAIN);
	await press("Enter");
	await check("asked again", ({ asked, reviews }) => asked === 1 && reviews === 4);
	await page.waitForTimeout(1000);
	await press("Escape", "G");
	const walk = async (key, there) => {
		for (let i = 0; i < 80 && !there(await look(page)); i++) await press(key);
	};
	await walk("k", ({ on }) => on === "Question");
	await check("k reaches the question", ({ on, cursors }) => on === "Question" && cursors === 0);
	await press("k", "k");
	await check("k on, up its choices", ({ on }) => on === "South");
	await press("k", "k");
	await check("and out above it", ({ on, cursors }) => on !== "North" && on !== "South" && cursors === 1);
	await walk("j", ({ on }) => on === "North");
	await check("j reaches its first choice", ({ on, picked }) => on === "North" && picked !== "North");
	await press("j", "Space");
	await check("Space picks", ({ picked, keys, on }) => picked === "South" && keys === "" && on === "South");
	await press("k", "Escape", "j");
	await check("Esc lets the cursor read on in it", ({ cursors, on }) => cursors === 1 && on !== "North");
	await press("g", "r", "j", "Enter");
	await check("Enter sends what is picked", ({ asked }) => asked === 0);
	await check("the cursor is back", ({ cursors }) => cursors === 1);
	save({ enabled: true });
	await page.waitForTimeout(500);

	// A field of a dialog: Esc leaves the field, and then the dialog.
	await press("Escape");
	await pick("your settings", "settings");
	await page.locator('[data-command-scope="overlay"] :is(input, textarea)').first().waitFor();
	await press("i");
	await check("into the dialog's field", ({ mode }) => mode === "insert");
	const before = await page.evaluate(() => document.activeElement.value);
	await page.keyboard.type("x");
	await press("Escape");
	await check("Esc takes a new name back first", ({ mode }) => mode === "normal");
	const after = await page.evaluate(
		() => document.activeElement.querySelector("input, textarea")?.value ?? document.activeElement.value,
	);
	checks++;
	if (after !== before) {
		failures++;
		console.log(`  ✖ ${name}: Esc takes a new name back\n    ${JSON.stringify({ before, after })}`);
	}
	await press("i", "Escape");
	await page.waitForTimeout(200);
	await check("Esc stays in the dialog", ({ mode }) => mode === "normal");
	checks++;
	if ((await page.locator('[data-command-scope="overlay"]').count()) === 0) {
		failures++;
		console.log(`  ✖ ${name}: Esc in a dialog's field leaves the dialog open`);
	}
	await press("Escape");
	await page.locator('[data-command-scope="overlay"]').first().waitFor({ state: "detached" });

	await pick("turn vim", "Turn Vim keys on or off");
	await check("off again", ({ mode, cursors }) => mode === undefined && cursors === 0);
	if (errors.length > 0) {
		failures++;
		console.log(`  ✖ ${name}: errors on the page\n    ${errors.join("\n    ")}`);
	}
	console.log(`${name}: ${checks} checks`);
	await browser.close();
}

/** The file's `enabled` is for computers. */
async function phone(engine) {
	save({ enabled: true });
	const { browser, page, app } = await world.open(engine, { viewport: { width: 390, height: 800 }, hasTouch: true });
	await page.goto(app);
	await page.locator("[data-message]").first().waitFor();
	await page.waitForTimeout(1000);
	const { mode } = await look(page);
	if (mode !== undefined) {
		failures++;
		console.log(`  ✖ ${engine}, a phone: Vim keys stay off there`);
	}
	console.log(`${engine}, a phone: 1 check`);
	await browser.close();
}

/** WebKit without scroll anchoring (the Mac app's before 27): Pi lays a conversation out from its end, where 0 is. */
async function fromItsEnd(engine) {
	save({ enabled: true });
	const { browser, page, app } = await world.open(engine, { viewport: { width: 1280, height: 420 } });
	await page.addInitScript(() => {
		const supports = CSS.supports.bind(CSS);
		CSS.supports = (...asked) => !asked.join().includes("overflow-anchor") && supports(...asked);
	});
	await page.goto(app);
	await page.locator("[data-message]").first().click();
	await page.keyboard.insertText("Read from the end");
	await page.keyboard.press("Enter");
	await page.getByText("The last paragraph.").waitFor();
	await page.locator("[data-transcript-scroller][data-reversed]").waitFor();
	for (const key of ["Escape", "g", "g"]) await page.keyboard.press(key);
	await page.waitForTimeout(500);
	const left = await page.evaluate(() => {
		const { scrollTop, scrollHeight, clientHeight } = document.querySelector("[data-transcript-scroller]");
		return scrollTop + scrollHeight - clientHeight;
	});
	if (left > 2) {
		failures++;
		console.log(`  ✖ ${engine}, from its end: gg scrolls to the top\n    ${left} px below it`);
	}
	console.log(`${engine}, from its end: 1 check`);
	await browser.close();
}

try {
	for (const engine of engines) await run(engine, false);
	if (engines.includes("chromium")) await run("chromium", true);
	if (engines.includes("webkit")) await phone("webkit");
	if (engines.includes("webkit")) await fromItsEnd("webkit");
} finally {
	await world.close();
}
console.log(failures === 0 ? "all good" : `${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
