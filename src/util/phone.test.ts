// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sampleProject } from '../data/sampleProject';

const plugin = { save: vi.fn(), print: vi.fn() };
vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin }));
const { saveBinary, saveBinaryAt, savePdf, saveText } = await import('./files');
const { downloadProjectFile } = await import('./webApp');
const { toBase64 } = await import('./phone');

const text = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

describe('saving on the Android app', () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  beforeEach(() => {
    (window as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
    plugin.save.mockReset().mockImplementation(async ({ name }: { name: string }) => ({ saved: true, name }));
    plugin.print.mockReset().mockResolvedValue(undefined);
    click.mockClear();
  });
  afterEach(() => { delete (window as { Capacitor?: unknown }).Capacitor; });

  it('goes through the system "save as" screen, never a browser download', async () => {
    expect(await saveText('a.csv', 'tensión 208 V', 'CSV', 'csv')).toBe('Saved a.csv');
    expect(text(plugin.save.mock.calls[0][0].data)).toBe('tensión 208 V');
    expect(await saveBinary('b.xlsx', new Uint8Array([0, 255, 7]), 'Excel', 'xlsx', 'application/x')).toBe('Saved b.xlsx');
    expect(plugin.save.mock.calls[1][0]).toEqual({ name: 'b.xlsx', data: 'AP8H' });
    expect(click).not.toHaveBeenCalled();
  });

  it('says the name the file got, which the user may have changed', async () => {
    plugin.save.mockResolvedValue({ saved: true, name: 'mi casa.xlsx' });
    expect(await saveBinaryAt('b.xlsx', new Uint8Array(1), 'Excel', 'xlsx', '')).toEqual({ message: 'Saved mi casa.xlsx', name: 'mi casa.xlsx' });
  });

  it('claims nothing when the user goes back, and passes a failure on', async () => {
    plugin.save.mockResolvedValue({ saved: false });
    expect(await saveText('a.csv', 'x', 'CSV', 'csv')).toBeNull();
    expect(await saveBinary('b.xlsx', new Uint8Array(1), 'Excel', 'xlsx', '')).toBeNull();
    expect(await downloadProjectFile(sampleProject)).toBeNull();
    plugin.save.mockRejectedValue(new Error('No space left'));
    await expect(downloadProjectFile(sampleProject)).rejects.toThrow('No space left');
  });

  it('saves the project as a whole .lvds file', async () => {
    const p = sampleProject;
    expect(await downloadProjectFile(p)).toMatch(/^Saved .+\.lvds — keep it safe/);
    const { name, data } = plugin.save.mock.calls[0][0];
    expect(name).toMatch(/\.lvds$/);
    expect(JSON.parse(text(data))).toMatchObject({ format: 'lvds.project', name: p.name, boards: JSON.parse(JSON.stringify(p.boards)) });
  });

  it('prints a PDF through the system, on the paper of the document', async () => {
    const html = '<html><head><style>@page { size: A3 landscape; }</style></head><body>x</body></html>';
    expect(await savePdf('Informe.pdf', html)).toContain('print dialog');
    expect(plugin.print.mock.calls[0][0]).toMatchObject({ title: 'Informe', paper: 'A3', landscape: true });
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('encodes files larger than one call can take', () => {
    const big = new Uint8Array(200_001).map((_, i) => i % 251);
    expect(Uint8Array.from(atob(toBase64(big)), (c) => c.charCodeAt(0))).toEqual(big);
  });
});

describe('saving in a browser', () => {
  it('still downloads', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
    expect(await downloadProjectFile(sampleProject)).toMatch(/^Downloaded .+\.lvds/);
    expect(await saveText('a.csv', 'x', 'CSV', 'csv')).toBe('Downloaded a.csv');
    expect(click).toHaveBeenCalledTimes(2);
  });
});
