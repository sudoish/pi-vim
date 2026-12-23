// The settings file on the server: `sudoish.vim.json` in the Pi's config folder (comments taken), followed by Pi's own
// config reader, so a save reaches every page at once and a half-written one is waited out. A page reads what it holds
// (`config.ts`); the server reads it too, only to say the same problems in `pi-roam config check`.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import {
	allow,
	constant,
	contribute,
	defineFacet,
	deny,
	type JsonValue,
	map,
	unknown,
} from "@earendil-works/pi-roam/v1";
import {
	admitOwner,
	ConfigFiles,
	type ConfigState,
	configFile,
	defineConfigFile,
	ServerRuntime,
} from "@earendil-works/pi-roam/v1/server";
import { configOf } from "./config.ts";
import { VimSettings, VimSettingsFile } from "./own.ts";
import { vimPlugin } from "./plugin.ts";
import { STARTER } from "./starter.ts";

const NAME = "sudoish.vim.json";
const REPORTER = vimPlugin.id("keys");

const SettingsFile = defineConfigFile({
	name: NAME,
	format: "jsonc",
	schema: map(unknown()),
	display: { "/enabled": "present", "/leader": "present", "/map/*": "present", "/unmap/*": "present" },
	reporters: [REPORTER],
});

type State = ConfigState<Record<string, unknown>, Record<string, unknown>>;

/** The file's content: the Pi's, else the device policy's; the last good one while it can't be read. */
function contentOf(state: State): Record<string, unknown> | undefined {
	for (const layer of [state.layers.pi, state.layers.admin]) {
		if (layer.kind === "read") return layer.value;
		if (layer.kind === "unreadable" && layer.held !== undefined) return layer.held.value;
	}
	return undefined;
}

export default defineFacet((host, self) => {
	self.contribute(ConfigFiles, [SettingsFile]);
	contribute(host, REPORTER, (own) => {
		const file = configFile(own, SettingsFile);
		own.on(own.follow(file.attach), ({ value: state }) => {
			const entries = configOf(contentOf(state)).problems.map(
				(text) => ({ at: "/", layer: "pi", status: "not-applied", text }) as const,
			);
			file.report({ generation: state.generation, reporter: REPORTER, entries });
		});
	});
	host.serve(
		VimSettings,
		(_params, _principal, _admitted, own) => {
			const state = own.follow(configFile(own, SettingsFile).attach);
			return {
				// The reader parsed it from JSON.
				content: own.derive([state], ([now]) => ({ raw: (contentOf(now) ?? null) as JsonValue })),
				unreadable: own.derive([state], ([now]) => now.problems.map(({ text }) => text)),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "person" ? allow({ person: principal.person }) : deny("vim: only a person has keys"),
				),
		},
	);
	host.serve(
		VimSettingsFile,
		(_params, _principal, _admitted, own) => {
			const runtime = own.registry(ServerRuntime);
			return {
				make: async (_args, ctx) => {
					const report = (await runtime.value.config.reports(ctx)).find(({ name }) => name === NAME);
					const path = report?.layers.find(({ layer }) => layer === "pi")?.looked[0];
					if (path === undefined) throw new Error(`vim: Pi doesn't say where ${NAME} belongs`);
					await mkdir(dirname(path), { recursive: true, mode: 0o700 });
					try {
						// `wx`: never over a file that is there.
						await writeFile(path, STARTER, { flag: "wx" });
						return { path, made: true };
					} catch (error) {
						if ((error as NodeJS.ErrnoException).code === "EEXIST") return { path, made: false };
						throw error;
					}
				},
			};
		},
		{ admit: admitOwner },
	);
});
