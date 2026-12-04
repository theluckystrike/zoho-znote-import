import { describe, expect, it } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import { strToU8, zipSync } from 'fflate';
import { readTar, readZip, safeArchivePath } from '../src/archive';
import { readArchive, readExport, safeFolder, safeName } from '../src/importer';
import ZohoZnoteImportPlugin, { parseIndex } from '../src/main';
import { normalizeSettings } from '../src/settings';
import { tar } from './helpers';
import manifest from '../manifest.json';

describe('defensive archive and path guards', () => {
	it('rejects nullish, empty, Windows-backslash, and drive-letter paths in safeArchivePath', () => {
		expect(safeArchivePath(null as unknown as string)).toBe(false);
		expect(safeArchivePath('')).toBe(false);
		expect(safeArchivePath('foo\\bar.znote')).toBe(false);
		expect(safeArchivePath('C:/notes/a.znote')).toBe(false);
		expect(safeArchivePath('../escape.znote')).toBe(false);
		expect(safeArchivePath('Notebook/card1.znote')).toBe(true);
	});

	it('guards readTar and readZip against empty or non-Uint8Array inputs', () => {
		expect(() => readTar(new Uint8Array(0))).toThrow('Incomplete TAR archive.');
		expect(() => readTar(null as unknown as Uint8Array)).toThrow('Incomplete TAR archive.');
		expect(() => readZip(new Uint8Array(0))).toThrow('Empty ZIP archive.');
		expect(() => readZip(null as unknown as Uint8Array)).toThrow('Empty ZIP archive.');
	});

	it('strips UTF-8 BOM, handles nullish values, and prefixes Windows reserved names in safeName and safeFolder', () => {
		expect(safeName(null as unknown as string)).toBe('Untitled');
		expect(safeName('\uFEFFMy Note')).toBe('My Note');
		expect(safeName('CON')).toBe('_CON');
		expect(safeName('aux.txt')).toBe('_aux.txt');
		expect(safeFolder('\uFEFFZoho import')).toBe('Zoho import');
		expect(() => safeFolder(null as unknown as string)).toThrow();
		expect(() => safeFolder('Zoho\\Import')).toThrow();
	});
});

describe('defensive BOM and CRLF handling in ZNote archives and card index', () => {
	it('reads meta.json and Note.znel with UTF-8 BOM and CRLF line endings', () => {
		const xml = '\uFEFF<ZNote>\r\n<ZMeta>\r\n<ZTitle>BOM Card</ZTitle>\r\n<ZNoteType>note/text</ZNoteType>\r\n</ZMeta>\r\n<ZContent><![CDATA[<p>Line 1</p>\r\n<p>Line 2</p>]]></ZContent>\r\n</ZNote>\r\n';
		const zip = zipSync({
			'Notebook/meta.json': strToU8('\uFEFF' + JSON.stringify({ data_type: 'NOTEBOOK', name: 'Notebook' })),
			'Notebook/card1.znote': tar([{ name: 'card1/Note.znel', text: xml }]),
		});
		const archive = readExport(zip);
		expect(archive.warnings).toEqual([]);
		expect(archive.cards).toHaveLength(1);
		expect(archive.cards[0]!.title).toBe('BOM Card');
	});

	it('handles nullish files map in readArchive without throwing', () => {
		const archive = readArchive(null as unknown as Record<string, Uint8Array>);
		expect(archive).toEqual({ cards: [], warnings: [], cardCount: 0, resourceCount: 0, notebookCount: 0 });
	});

	it('parses Card index.json with UTF-8 BOM and rejects null or non-string payloads', () => {
		const digest = 'a'.repeat(64);
		const parsed = parseIndex(`\uFEFF{"version":1,"cards":{"c1":{"digest":"${digest}","path":"Zoho import/Book/Note.md"}}}`);
		expect(parsed.cards.c1).toEqual({ digest, path: 'Zoho import/Book/Note.md' });
		expect(() => parseIndex('null')).toThrow('Invalid card index.');
		expect(() => parseIndex(null as unknown as string)).toThrow('Invalid card index.');
	});
});

describe('defensive settings normalization and onunload lifecycle', () => {
	it('drops malformed profiles with empty names, array maps, or non-string entries', () => {
		const settings = normalizeSettings({
			profiles: [
				{ name: 'Valid', notebookFolders: { A: 'B' }, fields: { color: 'card_color' } },
				{ name: '   ', notebookFolders: {}, fields: {} },
				{ name: 'ArrayFolders', notebookFolders: [] as unknown as Record<string, string>, fields: {} },
				{ name: 'BadFieldVal', notebookFolders: {}, fields: { color: 123 as unknown as string } },
				null as never,
			],
		});
		expect(settings.profiles).toEqual([{ name: 'Valid', notebookFolders: { A: 'B' }, fields: { color: 'card_color' } }]);
	});

	it('clears pro reference on onunload', () => {
		const app = App.createConfigured__({ files: {} });
		const plugin = new ZohoZnoteImportPlugin(app as never, manifest as never);
		plugin.pro = {} as never;
		plugin.onunload();
		expect(plugin.pro).toBeNull();
	});
});
