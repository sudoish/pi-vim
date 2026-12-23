// Vim keys on the page: the engine for the page's life (a page hold), its commands in Cmd+K, the mode in the composer's
// footer (or the window's corner where no composer shows) with what is wrong with the settings, the keys that may
// follow, and the link hints.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	pageHold,
	useCommand,
	useMessages,
	useMessageText,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { useOpenCommandMenu } from "@earendil-works/pi-roam/v1/web/commands";
import { CommandMenu, Commands } from "@earendil-works/pi-roam/v1/web/kit";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { addComposer, readState, startVim, subscribe } from "./engine.ts";
import type { Action } from "./keymap.ts";
import { messages } from "./messages.ts";
import { useMakeFile, useSettings } from "./settings.ts";
import { SettingsPage } from "./settings-page.tsx";
import styles from "./vim.module.css";
import { vimWeb } from "./web-plugin.ts";

const Toggle: Command = {
	id: vimWeb.id("toggle"),
	title: messages.message("toggle"),
	searchTerms: [messages.message("vim")],
};

const OpenSettings: Command = {
	id: vimWeb.id("settings"),
	title: messages.message("settings"),
	searchTerms: [messages.message("vim")],
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, Toggle);
	command(self, OpenSettings);
	pageHold(self, VimHold);
	composerPart(self, { slot: "footer", part: vimWeb.id("mode"), component: ComposerMode });
});

const useVim = () => useSyncExternalStore(subscribe, readState);

function VimHold() {
	const { config, problems, enabled, setEnabled } = useSettings();
	const make = useMakeFile();
	const menu = useRegistry(CommandMenu);
	const latest = useRef({ menu, config });
	useLayoutEffect(() => {
		latest.current = { menu, config };
	});
	useCommand(Toggle, () => setEnabled(!enabled));
	useCommand(OpenSettings, () => ({ page: <SettingsPage make={make} problems={problems} /> }));
	useEffect(
		() => (enabled ? startVim({ menu: () => latest.current.menu, config: () => latest.current.config }) : undefined),
		[enabled],
	);
	return enabled ? <Overlays /> : null;
}

/** The mode in a composer's footer; it also hands the engine that composer's insert and focus. */
function ComposerMode({ insert, focus }: ComposerButtonProps) {
	const { enabled } = useSettings();
	const root = useRef<HTMLSpanElement>(null);
	useEffect(() => (root.current === null ? undefined : addComposer(root.current, { insert, focus })), [insert, focus]);
	return (
		<span data-sudoish-vim-composer="" ref={root}>
			{enabled ? <ModeLabel /> : null}
		</span>
	);
}

function ModeLabel() {
	const { mode, pending, note } = useVim();
	return (
		<span className={styles.mode} data-sudoish-vim={mode}>
			<span className={styles.name} data-mode={mode}>
				{mode.toUpperCase()}
			</span>
			<Problems />
			{pending === "" ? null : <span data-sudoish-vim-pending="">{pending}</span>}
			{note === "" ? null : <span data-sudoish-vim-note="">{note}</span>}
		</span>
	);
}

/** What is wrong with the settings file, seen as it is saved; pressed, all of it. */
function Problems() {
	const { problems } = useSettings();
	const make = useMakeFile();
	const open = useOpenCommandMenu();
	const { t } = useMessages(messages);
	if (problems.length === 0) return null;
	return (
		<button
			className={styles.problems}
			data-sudoish-vim-problems={problems.length}
			onClick={() => open?.({ title: t("settings"), page: <SettingsPage make={make} problems={problems} /> })}
			title={problems.join("\n")}
			type="button"
		>
			{problems.length === 1 ? "1 problem" : `${problems.length} problems`} in your Vim settings
		</button>
	);
}

/** A key's label: the person's or the plugin's, else the title Pi's command has. */
function useLabel(): (label: string, action: Action | undefined) => string {
	const commands = useRegistry(Commands);
	const text = useMessageText();
	return (label, action) => {
		if (label !== "" || action === undefined) return label;
		const id = action.split("|")[0]?.replace(/^pi:/, "").replace(/=\d+$/, "") ?? "";
		const title = commands?.get(id)?.value.title;
		return title === undefined ? action : text(title);
	};
}

function Overlays() {
	const { composers, help, hints, links, mode } = useVim();
	const labelOf = useLabel();
	return (
		<>
			{composers > 0 && mode !== "terminal" ? null : (
				<div className={styles.corner}>
					<ModeLabel />
				</div>
			)}
			{hints.length === 0 ? null : (
				<ul className={styles.keys} data-help={help ? "" : undefined} data-sudoish-vim-keys="">
					{hints.map(({ key, label, action }) => (
						<li data-more={action === undefined ? "" : undefined} key={key}>
							<kbd>{key}</kbd>
							{action === undefined ? `+${label}` : labelOf(label, action)}
							{help && action !== undefined ? <code>{action}</code> : null}
						</li>
					))}
				</ul>
			)}
			{links.map(({ label, left, top }) => (
				<span className={styles.link} data-sudoish-vim-link={label} key={label} style={{ left, top }}>
					{label}
				</span>
			))}
		</>
	);
}
