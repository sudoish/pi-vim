// A throwaway Pi with this plugin in it, a model that always says the same, and a browser on it. Everything lives in a
// temporary folder, the home folder included, and goes with `close`.

import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";

const PLUGIN = fileURLToPath(new URL("../../", import.meta.url));
/** Which Pi Roam: the one of `devDependencies`, or another's `dist/pi-roam.js`. */
const PI = process.env.PI_ROAM_CLI ?? join(PLUGIN, "node_modules/@earendil-works/pi-roam/dist/pi-roam.js");

const ANSWER = `Yes, you can have this, and it **needs no fork**. A \`proof of concept\` is in \`~/code/parser.ts\`, and this paragraph is long enough to wrap over several lines, so that a line down is a line of the screen.

## What works

- Normal mode is a cursor in what you read ✅, with \`h j k l\`.
- Visual mode is select → copy.
  - A nested item

| Next step | Time |
| --- | --- |
| \`/\` search | soon |
| Editing | later |

\`\`\`ts
export function parse(input: string): Token[] {
  return tokenize(input).filter(isMeaningful);
}
\`\`\`

The last paragraph.
`;

/** The code in a message that begins with "Run: ", for the agent's script tool; `undefined`: just words. */
function codeIn(body) {
	const last = JSON.parse(body).messages.at(-1);
	if (last?.role !== "user") return undefined;
	const parts = typeof last.content === "string" ? [last.content] : last.content.map(({ text }) => text ?? "");
	return parts.map((part) => /^Run: ([\s\S]+)$/.exec(part)?.[1]).find((code) => code !== undefined);
}

/** An OpenAI-compatible model on a free port: it runs what a message tells it to, and else always says the same. */
async function startModel() {
	const server = createServer((request, response) => {
		let body = "";
		request.on("data", (chunk) => {
			body += chunk;
		});
		request.on("end", () => {
			response.writeHead(200, { "content-type": "text/event-stream" });
			const send = (delta, finish = null) =>
				response.write(
					`data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", created: 1, model: "demo", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`,
				);
			const code = codeIn(body);
			if (code !== undefined) {
				const call = { name: "codemode", arguments: JSON.stringify({ code }) };
				send({ role: "assistant", tool_calls: [{ index: 0, id: "call-1", type: "function", function: call }] });
				send({}, "tool_calls");
				response.end("data: [DONE]\n\n");
				return;
			}
			for (const content of ANSWER.match(/[\s\S]{1,80}/g)) send({ role: "assistant", content });
			send({}, "stop");
			response.end("data: [DONE]\n\n");
		});
	});
	await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
	return { server, port: server.address().port };
}

export async function startWorld() {
	const root = realpathSync(mkdtempSync(join(tmpdir(), "pi-vim-")));
	const [home, pi] = [join(root, "home"), join(root, "pi")];
	for (const each of [home, pi]) mkdirSync(each, { mode: 0o700 });
	const env = {
		...process.env,
		HOME: home,
		XDG_CONFIG_HOME: "",
		XDG_DATA_HOME: "",
		XDG_STATE_HOME: "",
		XDG_CACHE_HOME: "",
	};
	for (const name of ["XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CACHE_HOME"]) delete env[name];
	const model = await startModel();
	const provider = {
		baseUrl: `http://127.0.0.1:${model.port}/v1`,
		api: "openai-completions",
		apiKey: "none",
		models: [{ id: "demo-model" }],
	};
	writeFileSync(join(pi, "models.json"), JSON.stringify({ providers: { demo: provider } }));

	const cli = (...args) => {
		const { stdout, stderr, status } = spawnSync(process.execPath, [PI, ...args, "--dir", pi], {
			env,
			encoding: "utf8",
		});
		if (status !== 0) throw new Error(`pi-roam ${args[0]} failed\n${stdout}${stderr}`);
		return stdout;
	};
	const server = spawn(process.execPath, [PI, "server", "--dir", pi, "--port", "0"], { env });
	let said = "";
	const link = await new Promise((ready, failed) => {
		const read = (chunk) => {
			said += chunk;
			const found = said.match(/http\S+owner\S+/);
			if (found) ready(found[0]);
		};
		server.stdout.on("data", read);
		server.stderr.on("data", read);
		server.once("exit", () => failed(new Error(`the server didn't start\n${said}`)));
	});
	// A copy, as people get it: a Pi takes no plugin from a folder it runs in itself (`node_modules`).
	const copy = join(root, "pi-vim");
	cpSync(PLUGIN, copy, { recursive: true, filter: (from) => !/[\\/](node_modules|\.git)([\\/]|$)/.test(from) });
	try {
		cli("plugin", "install", copy, "--yes");
	} catch (error) {
		server.kill();
		throw error;
	}
	const origin = new URL(link).origin;

	return {
		settings: join(pi, "sudoish.vim.json"),
		cli,
		/** A page signed in as the owner; `pc`: it takes itself to be on Windows. */
		open: async (engine, { pc = false, ...options } = {}) => {
			const browser = await (engine === "webkit" ? webkit : chromium).launch();
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
			if (pc)
				await context.addInitScript(() => {
					Object.defineProperty(navigator, "platform", { get: () => "Win32" });
				});
			const page = await context.newPage();
			const errors = [];
			page.on("pageerror", (error) => errors.push(error.message));
			// An owner's link signs in once: a new one for each page.
			await page.goto(cli("start").match(/http\S+owner\S+/)[0]);
			await page.waitForURL((url) => !url.pathname.includes("sign-in"));
			return { browser, page, errors, app: `${origin}/?app=pi.coding.app` };
		},
		close: async () => {
			server.removeAllListeners("exit");
			const gone = new Promise((done) => server.once("exit", done));
			server.kill();
			await gone;
			model.server.close();
			if (existsSync(root) && dirname(root) === realpathSync(tmpdir()))
				rmSync(root, { recursive: true, force: true });
		},
	};
}
