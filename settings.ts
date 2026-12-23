// The person's settings on the page: the file as the server follows it, read once per content, and whether Vim keys are
// on here: the person's own choice on this device, else what the file says.

import { bool, nullable } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useMe, usePageSlot, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { appleDevice, Commands } from "@earendil-works/pi-roam/v1/web/kit";
import { useMemo } from "react";
import { type Config, configOf, menuKeyTaken, unknownCommands } from "./config.ts";
import { VimSettings, VimSettingsFile } from "./own.ts";
import type { MakeFile } from "./settings-page.tsx";
import { vimWeb } from "./web-plugin.ts";

/** The person's choice on this device; `null`: none made, the settings file's `enabled` counts. */
const Enabled = vimWeb.pageSlot<boolean | null>("enabled", {
	initial: null,
	stored: { version: 1, schema: nullable(bool()) },
});
const PART = "page";
/** A mouse or a trackpad: a computer, not a phone. */
const POINTER = "(any-pointer: fine)";
const READ = ["content", "unreadable"] as const;
const PARAMS = {};

export type Settings = {
	readonly config: Config;
	/** Everything the person should know is wrong with the file. */
	readonly problems: readonly string[];
	readonly enabled: boolean;
	readonly setEnabled: (enabled: boolean) => void;
};

const NO_LINES: readonly string[] = [];
const NOTHING = [] as const;

/** Makes the settings file, for an owner; `undefined` for anyone else. */
export function useMakeFile(): MakeFile | undefined {
	const me = useMe();
	const hold = useHeld(VimSettingsFile, me?.kind === "person" && me.owner ? PARAMS : undefined, NOTHING);
	const { run } = useAction();
	const make = hold.kind === "ready" ? hold.held.plain.make : undefined;
	return useMemo(
		() =>
			make === undefined
				? undefined
				: async () => {
						const answer = await run((ctx) => make({}, ctx));
						if (answer.kind === "done") return answer.value;
						throw new Error(answer.kind === "failed" ? answer.error : "It is being made already");
					},
		[make, run],
	);
}

export function useSettings(): Settings {
	const hold = useHeld(VimSettings, PARAMS, READ);
	const [chosen, setChosen] = usePageSlot(Enabled, PART);
	const commands = useRegistry(Commands);
	const content = hold.kind === "ready" ? hold.held.data.content : undefined;
	const unreadable = hold.kind === "ready" ? hold.held.data.unreadable : NO_LINES;
	const config = useMemo(() => configOf(content?.raw ?? undefined, appleDevice()), [content]);
	const problems = useMemo(
		() => [
			...unreadable.map((why) => `the file can't be read (your last good keys stay): ${why}`),
			...config.problems,
			...menuKeyTaken(config, appleDevice()),
			...(commands === undefined ? [] : unknownCommands(config, new Set(commands.keys()))),
		],
		[unreadable, config, commands],
	);
	// Before the file is here nothing starts, or a press would find the plugin's keys where the person has their own.
	// The file turns them on for everyone, but not on a phone, where they would only take room: there one chooses.
	const enabled = hold.kind !== "loading" && (chosen ?? (config.enabled === true && matchMedia(POINTER).matches));
	return { config, problems, enabled, setEnabled: setChosen };
}
