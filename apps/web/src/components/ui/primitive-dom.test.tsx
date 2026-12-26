// @vitest-environment jsdom
import { act, StrictMode, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { DatePicker, type DatePickerProps } from './date-picker';
import { FileThumbnail } from './file-thumbnail';
import { ActivityHeatmap } from './activity-heatmap';
import { Button } from './button';
import { Switch } from './switch';
import { Banner, BannerTitle, BannerActions, BannerAction } from './banner';
import { ScrollArea } from './scroll-area';
import { Dropdown, DropdownMenu, DropdownTrigger, DropdownContent } from './dropdown';
import { MenuItem } from './menu-item';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const hover = vi.hoisted(() => ({ setActive: undefined as undefined | ((index: number | null) => void) }));
vi.mock('@/hooks/use-fluid-hover', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/use-fluid-hover')>();
  return { ...actual, useFluidHover: (...args: Parameters<typeof actual.useFluidHover>) => {
    const result = actual.useFluidHover(...args);
    if (args[1]?.axis !== 'x') hover.setActive = result.setActiveIndex;
    return result;
  } };
});
vi.mock('./fluid-hover-highlight', () => ({ FluidHoverHighlight: () => null }));

let root: Root | undefined;
let container: HTMLDivElement;
beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Object.defineProperty(window, 'matchMedia', { value: vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) });
  globalThis.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
});
afterEach(async () => {
  if (root) await act(() => root!.unmount());
  container?.remove();
  root = undefined;
  vi.restoreAllMocks();
});
async function mount(children: React.ReactNode) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(() => root!.render(children));
}

test('popover content maps named inset values to padding', async () => {
  const cases = [
    [undefined, 'p-4'],
    ['none', 'p-0'],
    ['compact', 'p-2'],
    ['default', 'p-4'],
  ] as const;
  for (const [inset, expected] of cases) {
    await mount(
      <Popover open>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent inset={inset}>Body</PopoverContent>
      </Popover>
    );
    const content = document.querySelector('[data-slot="popover-content"]')!;
    for (const padding of ['p-0', 'p-2', 'p-4']) {
      expect(content.classList.contains(padding)).toBe(padding === expected);
    }
    expect(content.hasAttribute('inset')).toBe(false);
    await act(() => root!.unmount());
    root = undefined;
    container.remove();
  }
});

test('button centers rich labels and keeps the same layout while loading', async () => {
  const label = <><span data-avatar /><span>Account</span></>;
  await mount(<><Button>Account</Button><Button>{label}</Button><Button loading>{label}</Button></>);
  const [text, rich, loading] = Array.from(container.querySelectorAll('button'));
  expect(text.querySelector('[class*="text-box"]')?.textContent).toBe('Account');
  for (const button of [rich, loading]) {
    const labelRow = button.querySelector('[data-avatar]')?.parentElement;
    expect(labelRow?.classList.contains('items-center')).toBe(true);
    expect(labelRow?.className).not.toContain('text-box');
  }
  expect(loading.getAttribute('aria-busy')).toBe('true');
});

test('control-only switch retains its label and rounded blue track without row padding', async () => {
  await mount(<Switch label="Alerts" checked onToggle={() => {}} controlOnly shape="rounded" />);
  const control = container.querySelector('[role="switch"]') as HTMLElement;
  expect(control.getAttribute('aria-labelledby')).toBeTruthy();
  expect(document.getElementById(control.getAttribute('aria-labelledby')!)?.textContent).toBe('Alerts');
  expect(control.parentElement?.className).not.toMatch(/\bpx-/);
  expect(control.style.borderRadius).toBe('6px');
  expect(control.style.backgroundColor).toContain('--switch-on');
});

test('button count is anchored to its icon and exposes the full count', async () => {
  await mount(<><Button size="icon" aria-label="Pins" badge={12}><svg /></Button><Button size="icon" aria-label="Pins" badge={0}><svg /></Button></>);
  const [counted, empty] = container.querySelectorAll('button');
  expect(counted.getAttribute('aria-label')).toBe('Pins, 12');
  expect(counted.querySelector('svg')?.parentElement?.textContent).toBe('9+');
  expect(empty.textContent).toBe('');
});

test('filled buttons use the button colour tokens and the lit edge', async () => {
  await mount(<><Button>Save</Button><Button variant="ghost">Skip</Button></>);
  const [save, skip] = [...container.querySelectorAll('button')];
  expect(save!.className).toContain('text-button-primary-foreground');
  expect(save!.innerHTML).toContain('--color-button-primary');
  expect(save!.querySelector('[data-slot="button-edge"]')).not.toBeNull();
  expect(skip!.querySelector('[data-slot="button-edge"]')).toBeNull();
});

test('banner has a distinct surface and title-only actions stay on their row', async () => {
  await mount(<Banner><BannerTitle>Notice</BannerTitle><BannerActions><BannerAction>Open</BannerAction></BannerActions></Banner>);
  const banner = container.querySelector<HTMLElement>('[data-slot="banner"]')!;
  const actions = container.querySelector<HTMLElement>('[data-slot="banner-actions"]')!;
  expect(banner.style.backgroundColor).toContain('--surface-5');
  expect(actions.className).not.toContain(' @max-sm/banner:row-start-3');
});

describe('DatePicker native form behavior', () => {
  const cases: DatePickerProps[] = [
    { defaultValue: new Date(2026, 10, 6) },
    { mode: 'range', defaultValue: { from: new Date(2026, 10, 6), to: new Date(2026, 10, 7) } },
    { defaultValue: new Date(2026, 10, 6), defaultTime: '09:30' },
    { defaultValue: new Date(2026, 10, 6), defaultTimeRange: { start: '09:30', end: '10:30' } },
  ];
  test.each(cases)('serializes enabled values and excludes disabled fields: %j', async (props) => {
    await mount(<form><DatePicker {...props} name="meeting" /><DatePicker {...props} name="disabledMeeting" disabled /></form>);
    const data = new FormData(container.querySelector('form')!);
    expect(data.get('meeting')).toBeTruthy();
    expect(data.has('disabledMeeting')).toBe(false);
  });
  test.each(cases)('reset restores uncontrolled dates and times after clearing: %j', async (props) => {
    const changed = vi.fn();
    await mount(<form><DatePicker {...props} name="meeting" onValueChange={changed} /></form>);
    const form = container.querySelector('form')!;
    const initial = new FormData(form).get('meeting');
    await act(() => container.querySelector<HTMLButtonElement>('[aria-label="Clear"]')!.click());
    expect(new FormData(form).get('meeting')).toBe('');
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(new FormData(form).get('meeting')).toBe(initial);
    expect(changed).toHaveBeenCalledTimes(1);
  });
  test('canceled reset preserves edits; controlled undefined remains controlled', async () => {
    await mount(<form><DatePicker name="meeting" defaultValue={new Date(2026, 10, 6)} /></form>);
    const form = container.querySelector('form')!;
    await act(() => container.querySelector<HTMLButtonElement>('[aria-label="Clear"]')!.click());
    form.addEventListener('reset', event => event.preventDefault(), { once: true });
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(new FormData(form).get('meeting')).toBe('');
    await act(() => root!.render(<form><DatePicker name="meeting" value={undefined} defaultValue={new Date(2026, 10, 6)} /></form>));
    await act(async () => { form.reset(); await Promise.resolve(); });
    expect(new FormData(form).get('meeting')).toBe('');
  });
});

test('image object URLs survive StrictMode replay and are revoked on replacement/unmount', async () => {
  let sequence = 0;
  const create = vi.fn(() => `blob:preview-${++sequence}`);
  const revoke = vi.fn();
  Object.defineProperties(URL, { createObjectURL: { configurable: true, value: create }, revokeObjectURL: { configurable: true, value: revoke } });
  await mount(<StrictMode><FileThumbnail file={new File(['x'], 'a.png', { type: 'image/png' })} size={48} /></StrictMode>);
  const first = container.querySelector('img')!.getAttribute('src');
  expect(revoke).not.toHaveBeenCalledWith(first);
  await act(() => root!.render(<FileThumbnail file={new File(['x'], 'a.pdf', { type: 'application/pdf' })} size={48} />));
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('[role="status"]')).toBeNull();
  expect(revoke).toHaveBeenCalledWith(first);
  await act(() => root!.unmount());
  root = undefined;
  expect(revoke).toHaveBeenCalledTimes(create.mock.calls.length);
});

test('replacing a PDF aborts pending rendering and ignores a late result', async () => {
  let signal: AbortSignal | undefined;
  let resolve: (url: string) => void = () => {};
  const render = vi.fn((_file: File, _width: number, current: AbortSignal) => { signal = current; return new Promise<string>(done => { resolve = done; }); });
  await mount(<FileThumbnail file={new File(['x'], 'a.pdf', { type: 'application/pdf' })} size={48} renderPdf={render} />);
  expect(container.querySelector('[role="status"]')).not.toBeNull();
  await act(() => root!.render(<FileThumbnail file={new File(['x'], 'a.txt')} size={48} renderPdf={render} />));
  expect(signal!.aborted).toBe(true);
  await act(async () => { resolve('data:late'); await Promise.resolve(); });
  expect(container.querySelector('img')).toBeNull();
});

test('daily counts have keyboard-native exact values including zero days', async () => {
  await mount(<ActivityHeatmap start="2026-11-01" end="2026-11-03" activity={[{ date: '2026-11-02', messages: 7 }]} />);
  const select = container.querySelector('select')!;
  expect(select.options).toHaveLength(3);
  await act(() => { select.value = '2026-11-02'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(container.querySelector('[aria-live]')!.textContent).toContain('7 messages');
  await act(() => { select.value = '2026-11-03'; select.dispatchEvent(new Event('change', { bubbles: true })); });
  expect(container.querySelector('[aria-live]')!.textContent).toContain('0 messages');
});

test('mounted table hover updates only affected rows and preserves their DOM', async () => {
  const commits = new Map<number, number>();
  const rows = Array.from({ length: 250 }, (_, index) => <Profiler key={index} id={String(index)} onRender={() => commits.set(index, (commits.get(index) ?? 0) + 1)}><TableRow index={index}><TableCell>{index}</TableCell></TableRow></Profiler>);
  await mount(<Table><TableBody>{rows}</TableBody></Table>);
  const originalRows = Array.from(container.querySelectorAll('tr'));
  commits.clear();
  await act(() => hover.setActive!(100));
  expect([...commits.keys()]).toEqual([100]);
  commits.clear();
  await act(() => hover.setActive!(101));
  expect([...commits.keys()]).toEqual([100, 101]);
  expect(Array.from(container.querySelectorAll('tr')).every((row, index) => row === originalRows[index])).toBe(true);
});


test('table headings recede and body cells retain descendant font weights', async () => {
  await mount(<Table><TableHeader><TableRow><TableHead>Name</TableHead></TableRow></TableHeader><TableBody><TableRow><TableCell><strong className="font-medium">Ada</strong></TableCell></TableRow></TableBody></Table>);
  const head = container.querySelector('th')!;
  const cell = container.querySelector('td')!;
  expect(head.className).toContain('text-muted-foreground');
  expect(head.className).toContain('font-medium');
  expect(cell.className).toContain('text-foreground');
  expect(cell.closest('tr')!.style.fontVariationSettings).not.toContain('wght');
});

test('horizontal scroll cues remain available with pinned columns', async () => {
  await mount(<ScrollArea orientation="horizontal" data-pinned=""><div>Wide content</div></ScrollArea>);
  const area = container.querySelector('[data-pinned]')!;
  expect(area.className).toContain('[--scroll-cue-color:rgb(0_0_0/0.11)]');
  expect(area.className).toContain('dark:[--scroll-cue-color:rgb(0_0_0/0.34)]');
  expect(area.className).toContain('before:from-(--scroll-cue-color)');
  expect(area.className).toContain('data-more-left:before:opacity-100');
  expect(area.className).toContain('data-more-right:after:opacity-100');
  expect(area.className).not.toContain('data-pinned:before:hidden');
  expect(area.className).not.toContain('data-pinned:after:hidden');
});


test('dropdown panels size to their content with a minimum width', async () => {
  await mount(<Dropdown aria-label="Choices"><span>Choice</span></Dropdown>);
  const panel = container.querySelector('[aria-label="Choices"]')!;
  expect(panel.className).toContain('w-max');
  expect(panel.className).toContain('min-w-44');
  expect(panel.className).not.toContain('w-72');
});


test('popup dropdown width follows its content and trigger', async () => {
  await mount(<DropdownMenu defaultOpen><DropdownTrigger render={<button>Open</button>} /><DropdownContent><MenuItem index={0} label="Choice" /></DropdownContent></DropdownMenu>);
  const menu = document.querySelector('[role="menu"]')!;
  const panel = menu.querySelector('[data-slot="scroll-area"]')?.parentElement;
  expect(panel?.className).toContain('w-max');
  expect(panel?.className).toContain('11rem');
  expect(panel?.className).toContain('--radix-dropdown-menu-trigger-width');
  expect(panel?.className).not.toContain('w-72');
});
