// "Vim settings…" in the command menu: what is wrong with the settings file, making it, and the name of everything a
// key can run, each a pick away from the clipboard.

import { useMessages, useMessageText, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandGroup, CommandItem, useCommandMenuQuery } from "@earendil-works/pi-roam/v1/web/commands";
import { Commands } from "@earendil-works/pi-roam/v1/web/kit";
import { showNote } from "./engine.ts";
import { ACTIONS } from "./keymap.ts";
import { messages } from "./messages.ts";

/** How long a path stays to be read. */
const LONG_MS = 8000;

async function copy(text: string, said: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
		showNote(said);
	} catch {
		// The browser wants a press right before a copy: then the text itself is shown, to copy by hand.
		showNote(text);
	}
}

/** Makes the settings file where there is none; answers where it is. */
export type MakeFile = () => Promise<{ readonly path: string; readonly made: boolean }>;

export function SettingsPage(props: {
	readonly problems: readonly string[];
	/** `undefined` for who may not: only an owner writes the Pi's files. */
	readonly make: MakeFile | undefined;
}) {
	const { t } = useMessages(messages);
	const { problems, make } = props;
	const pick = async (ask: MakeFile) => {
		const { path, made } = await ask();
		showNote(made ? `Made ${path}` : `It is there already: ${path}`, LONG_MS);
	};
	return (
		<>
			{problems.length === 0 ? null : (
				<CommandGroup title={messages.message("problems")}>
					{problems.map((problem) => (
						<CommandItem disabled key={problem} onContinue={() => undefined} title={problem} />
					))}
				</CommandGroup>
			)}
			{make === undefined ? null : (
				<CommandGroup title={messages.message("file")}>
					<CommandItem hint="sudoish.vim.json" onPick={() => pick(make)} title={t("make")} />
				</CommandGroup>
			)}
			<CommandGroup title={messages.message("keys")}>
				<CommandItem onPick={() => ({ page: <NamesPage /> })} title={t("listed")} />
			</CommandGroup>
		</>
	);
}

/** Every action and command by name, those of a query: its words in the title or the name. */
function NamesPage() {
	const commands = useRegistry(Commands);
	const text = useMessageText();
	const words = useCommandMenuQuery().toLowerCase().split(/\s+/);
	const asked = (row: { readonly name: string; readonly title: string }) =>
		words.every((word) => `${row.title} ${row.name}`.toLowerCase().includes(word));
	const own = Object.entries(ACTIONS).map(([name, title]) => ({ name, title }));
	const pi = [...(commands?.values() ?? [])].map(({ value }) => ({
		name: `pi:${value.id}`,
		title: text(value.title),
	}));
	const group = (
		title: "actions" | "commands",
		list: readonly { readonly name: string; readonly title: string }[],
	) => {
		const rows = list.filter(asked);
		return rows.length === 0 ? null : (
			<CommandGroup title={messages.message(title)}>
				{rows.map((row) => (
					<CommandItem
						hint={row.name}
						key={row.name}
						onPick={() => copy(`"${row.name}"`, `Copied "${row.name}"`)}
						title={row.title}
					/>
				))}
			</CommandGroup>
		);
	};
	return (
		<>
			{group("actions", own)}
			{group(
				"commands",
				pi.sort((a, b) => a.title.localeCompare(b.title)),
			)}
		</>
	);
}
