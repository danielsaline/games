// Red-on-black seven-segment counter, drawn as SVG.

const SEGMENTS: Record<string, string> = {
  a: '1,0 12,0 10,2 3,2',
  b: '12,1 12,11 10,10 10,3',
  c: '12,13 12,23 10,21 10,14',
  d: '3,22 10,22 12,24 1,24',
  e: '0,13 2,14 2,21 0,23',
  f: '0,1 2,3 2,10 0,11',
  g: '1,12 3,11 10,11 12,12 10,13 3,13',
};

const DIGITS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
  '-': 'g', ' ': '',
};

function digitSvg(ch: string): string {
  const lit = DIGITS[ch] ?? '';
  const polys = Object.entries(SEGMENTS)
    .map(([k, pts]) => `<polygon points="${pts}" class="${lit.includes(k) ? 'on' : 'off'}"/>`)
    .join('');
  return `<svg viewBox="-0.5 -0.5 14 26" aria-hidden="true">${polys}</svg>`;
}

export interface Counter {
  el: HTMLElement;
  set(n: number): void;
  /** Shows dashes (no value yet). */
  blank(): void;
}

export function counter(width: number): Counter {
  const el = document.createElement('div');
  el.className = 'seg well';
  let current: string | null = null;
  const set = (n: number) => {
    const max = 10 ** width - 1;
    const min = -(10 ** (width - 1) - 1);
    const v = Math.max(min, Math.min(max, Math.trunc(n)));
    const s = v < 0 ? '-' + String(-v).padStart(width - 1, '0') : String(v).padStart(width, '0');
    if (s === current) return;
    current = s;
    el.innerHTML = s.split('').map(digitSvg).join('');
    el.setAttribute('aria-label', String(v));
  };
  const blank = () => {
    current = '-'.repeat(width);
    el.innerHTML = current.split('').map(digitSvg).join('');
    el.setAttribute('aria-label', 'none');
  };
  set(0);
  return { el, set, blank };
}
