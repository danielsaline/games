/** Tiny element helper: h('div.cls.other', {attrs}, ...children) */
export function h<K extends keyof HTMLElementTagNameMap>(
  tagAndClasses: K | `${K}.${string}`,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = tagAndClasses.split('.');
  const el = document.createElement(tag as K);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const c of children) el.append(c);
  return el;
}

/** A bevelled button holding a pixel icon. `label` is for screen readers only. */
export function iconButton(svg: string, label: string, onPress: () => void, cls = ''): HTMLButtonElement {
  const btn = h('button', { type: 'button', 'aria-label': label });
  btn.className = `btn ${cls}`.trim();
  btn.innerHTML = svg;
  btn.addEventListener('click', onPress);
  return btn;
}

/** Captures a pointer to an element, ignoring pointers the browser no longer tracks. */
export function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // The pointer already ended; nothing to capture.
  }
}
