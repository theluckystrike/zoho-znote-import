import { PluginSettingTab, type SettingDefinitionItem, type Setting } from 'obsidian';
import { sponsorsSettingItems, proNoticeKind, renderProValueCard } from './license/github-obsidian';
import { PRO_UI } from './pro';
import type ZohoZnoteImportPlugin from './main';
import type { Profile } from './importer';
import { helloSettingItems } from './hello/settings';

export interface ZohoZnoteImportSettings { profiles: Profile[] }
export const DEFAULT_SETTINGS: ZohoZnoteImportSettings = { profiles: [] };
function isStringMap(v: unknown): v is Record<string, string> {
	return !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'string');
}
export function normalizeSettings(saved: Partial<ZohoZnoteImportSettings> | null | undefined): ZohoZnoteImportSettings {
	return {
		profiles: Array.isArray(saved?.profiles)
			? saved.profiles.filter(p => !!p && typeof p.name === 'string' && p.name.trim().length > 0 && isStringMap(p.notebookFolders) && isStringMap(p.fields))
			: [],
	};
}
export class ZohoZnoteImportSettingTab extends PluginSettingTab {
	constructor(app: ConstructorParameters<typeof PluginSettingTab>[0], public plugin: ZohoZnoteImportPlugin) { super(app, plugin); }
	getSettingDefinitions(): SettingDefinitionItem[] {
		// The product rows, then the "More from NoteMods" card (packages/hello).
		return [...this.productSettingDefinitions(), ...helloSettingItems()];
	}

	productSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: 'zoho-znote-import',
						surface: 'settings',
						detail: PRO_UI.proSummary,
						proFeatures: [
							'Save named mapping profiles for custom notebook folders and YAML frontmatter fields',
							'Compare a later Zoho export against a baseline Card index.json using card IDs and SHA-256 hashes',
							'Route new and changed cards into a separate review folder while leaving baseline notes untouched',
						],
					});
				},
			},
			...(this.plugin.pro ? sponsorsSettingItems(this.plugin.pro, PRO_UI) : []),
			{ name: 'Local import', desc: 'Use the import command to select one native export ZIP and a new output folder.' },
			{ name: 'Saved profiles (Pro)', desc: `${this.plugin.settings.profiles.length} local profiles. Save and select profiles in the import dialog.` },
		];
	}
}
