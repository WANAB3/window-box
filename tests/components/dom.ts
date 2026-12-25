/**
 * As much of a DOM as the elements need, for Node: a tree, attributes, simple selectors, events, custom elements with
 * their reactions, and an animation frame that `drawFrames()` runs. What only a browser knows, it does not claim to.
 */
type Attributes = Map<string, string>;
const VOID = new Set(['input']);
const kebab = (name: string) => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

class FakeNode extends EventTarget {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  data = '';

  getRootNode(): FakeNode { return this.parentNode ? this.parentNode.getRootNode() : this; }
  get isConnected(): boolean {
    const root = this.getRootNode();
    return root === fakeDocument || root instanceof FakeShadowRoot && root.host.isConnected;
  }
  get children(): FakeElement[] { return this.childNodes.filter(node => node instanceof FakeElement); }
  get textContent(): string { return this.data + this.childNodes.map(node => node.textContent).join(''); }
  set textContent(value: string) { this.childNodes = value ? [textNode(value)] : []; }

  append(...nodes: FakeNode[]): void {
    for (const node of nodes) {
      if (node instanceof FakeFragment) {
        this.append(...node.childNodes);
        continue;
      }
      node.remove();
      node.parentNode = this;
      this.childNodes.push(node);
      if (this.isConnected) for (const element of elements(node)) call(element, 'connectedCallback');
      if (this instanceof FakeElement) this.slotsChanged();
      told(this);
    }
  }
  remove(): void {
    const parent = this.parentNode, was = this.isConnected;
    if (!parent) return;
    parent.childNodes = parent.childNodes.filter(node => node !== this);
    this.parentNode = null;
    if (was) for (const element of elements(this)) call(element, 'disconnectedCallback');
    if (parent instanceof FakeElement) parent.slotsChanged();
    told(parent);
  }
  /** Bubbles, but keeps no `target` for the listeners of others than EventTarget: they see the first one. */
  override dispatchEvent(event: Event): boolean {
    Object.defineProperty(event, 'target', { value: this, configurable: true });
    const path: FakeNode[] = [this];
    if (event.bubbles) for (let at = this.parentNode; at; at = at.parentNode) path.push(at);
    for (const node of path) for (const { type, listener } of [...node.heard]) if (type === event.type) listener.call(node, event);
    return !event.defaultPrevented;
  }
  heard: { type: string; listener: (event: Event) => void }[] = [];
  override addEventListener(type: string, listener: any): void { this.heard.push({ type, listener }); }
  override removeEventListener(type: string, listener: any): void {
    this.heard = this.heard.filter(entry => entry.type !== type || entry.listener !== listener);
  }

  querySelectorAll(selector: string): FakeElement[] { return elements(this).filter(element => element as FakeNode !== this && matches(element, selector)); }
  querySelector(selector: string): FakeElement | null { return this.querySelectorAll(selector)[0] ?? null; }
}

const textNode = (data: string) => Object.assign(new FakeNode(), { data });
function elements(node: FakeNode): FakeElement[] {
  return [...node instanceof FakeElement ? [node] : [], ...node.childNodes.flatMap(elements)];
}
function call(element: FakeElement, reaction: 'connectedCallback' | 'disconnectedCallback'): void {
  (element as unknown as Record<string, (() => void) | undefined>)[reaction]?.();
}

/** Compounds of tag, class and attribute, with descendant combinators. */
function matches(element: FakeElement, selector: string): boolean {
  const compounds = selector.match(/(?:\[[^\]]*\]|[^\s[])+/g)!, last = compounds.pop()!;
  const fits = (part: string) => {
    if (part.startsWith('.')) return (element.getAttribute('class') ?? '').split(' ').includes(part.slice(1));
    if (!part.startsWith('[')) return element.localName === part;
    const [, name, value] = part.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/)!;
    return value === undefined ? element.hasAttribute(name!) : element.getAttribute(name!) === value;
  };
  if (!last.match(/\[[^\]]*\]|\.?[\w-]+/g)!.every(fits)) return false;
  if (!compounds.length) return true;
  for (let at = element.parentNode; at instanceof FakeElement; at = at.parentNode) if (matches(at, compounds.join(' '))) return true;
  return false;
}

class FakeFragment extends FakeNode {
  getElementById(id: string): FakeElement | null { return this.querySelector(`[id="${id}"]`); }
  cloneNode(): FakeFragment { const copy = new FakeFragment(); copy.append(...this.childNodes.map(clone)); return copy; }
}
class FakeShadowRoot extends FakeFragment {
  adoptedStyleSheets: FakeSheet[] = [];
  constructor(readonly host: FakeElement, readonly delegatesFocus: boolean) { super(); }
}
class FakeSheet { css = ''; replaceSync(css: string): void { this.css = css; } }

const names = new Map<Function, string>();
const definitions = new Map<string, new () => FakeElement>();
let making = '';

class FakeElement extends FakeNode {
  readonly localName: string;
  readonly attributes: Attributes = new Map();
  readonly styles = new Map<string, string>();
  shadowRoot: FakeShadowRoot | null = null;
  internals: { states: Set<string> } | null = null;
  clientWidth = 820;
  clientHeight = 410;
  /** Where it is in the window, whose middle is that of `innerWidth` and `innerHeight`. */
  rect = { left: 0, top: 0, width: 820, height: 410 };
  checked = false;
  private ownValue: string | null = null;

  constructor() {
    super();
    this.localName = names.get(new.target) ?? making;
  }

  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  hasAttribute(name: string): boolean { return this.attributes.has(name); }
  setAttribute(name: string, value: string): void { this.change(name, String(value)); }
  removeAttribute(name: string): void { this.change(name, null); }
  toggleAttribute(name: string, on: boolean): void { this.change(name, on ? '' : null); }
  private change(name: string, value: string | null): void {
    const before = this.getAttribute(name), { observedAttributes = [] } = this.constructor as { observedAttributes?: string[] };
    if (value === null) this.attributes.delete(name);
    else this.attributes.set(name, value);
    if (!(value === null && before === null) && observedAttributes.includes(name)) {
      (this as unknown as { attributeChangedCallback(...args: unknown[]): void }).attributeChangedCallback(name, before, value);
    }
  }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } { return this.rect; }
  closest(selector: string): FakeElement | null {
    for (let at: FakeNode | null = this; at instanceof FakeElement; at = at.parentNode) if (matches(at, selector)) return at;
    return null;
  }
  attachShadow({ delegatesFocus = false }: { delegatesFocus?: boolean }): FakeShadowRoot { return this.shadowRoot = new FakeShadowRoot(this, delegatesFocus); }
  attachInternals(): { states: Set<string> } { return this.internals = { states: new Set() }; }
  slotsChanged(): void { this.shadowRoot?.querySelector('slot')?.dispatchEvent(new Event('slotchange')); }
  /** Of a slot. */
  assignedElements(): FakeElement[] { return (this.getRootNode() as FakeShadowRoot).host.children; }

  get id(): string { return this.getAttribute('id') ?? ''; }
  get name(): string { return this.getAttribute('name') ?? ''; }
  get type(): string { return this.getAttribute('type') ?? ''; }
  get hidden(): boolean { return this.hasAttribute('hidden'); }
  set hidden(on: boolean) { this.toggleAttribute('hidden', on); }
  /** Neither checks the options of a select nor what a number may be. */
  get value(): string { return this.ownValue ?? this.getAttribute('value') ?? ''; }
  set value(value: string) { this.ownValue = value; }
  readonly dataset = new Proxy({} as Record<string, string | undefined>, {
    get: (_, name: string) => this.getAttribute(`data-${kebab(name)}`) ?? undefined,
    set: (_, name: string, value: string) => { this.setAttribute(`data-${kebab(name)}`, value); return true; },
  });
  readonly style = new Proxy({} as Record<string, any>, {
    get: (_, name: string) => name === 'setProperty' ? (key: string, value: string) => this.styles.set(key, value)
      : name === 'removeProperty' ? (key: string) => this.styles.delete(key) : this.styles.get(name) ?? '',
    set: (_, name: string, value: string) => { this.styles.set(name, value); return true; },
  });
  set innerHTML(html: string) { (this as unknown as { content: FakeFragment }).content = parse(html); }
}

function clone(node: FakeNode): FakeNode {
  if (!(node instanceof FakeElement)) return textNode(node.data);
  const copy = createElement(node.localName);
  for (const [name, value] of node.attributes) copy.setAttribute(name, value);
  copy.append(...node.childNodes.map(clone));
  return copy;
}

function parse(html: string): FakeFragment {
  const root = new FakeFragment();
  let at: FakeNode = root;
  for (const [, close, tag, attributes, characters] of html.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
    if (characters !== undefined) {
      if (characters.trim()) at.append(textNode(characters));
    } else if (close) {
      if (!(at instanceof FakeElement) || at.localName !== tag) throw new Error(`</${tag}> closes nothing.`);
      at = at.parentNode!;
    } else {
      const element = createElement(tag!);
      for (const [, name, value = ''] of attributes!.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
        if (element.hasAttribute(name!)) throw new Error(`<${tag}> has two ${name}.`);
        element.setAttribute(name!, value);
      }
      at.append(element);
      if (!VOID.has(tag!)) at = element;
    }
  }
  if (at !== root) throw new Error('An element is not closed.');
  return root;
}

function createElement(name: string): FakeElement {
  making = name;
  return new (definitions.get(name) ?? FakeElement)();
}

const fakeDocument = Object.assign(new FakeFragment(), { createElement });

// ---- What runs by itself in a browser ----

const frames = new Map<number, () => void>();
let frameId = 0;
export const pendingFrames = (): number => frames.size;
export function drawFrames(count = 1): void {
  for (let i = 0; i < count; i++) {
    const due = [...frames.values()];
    frames.clear();
    for (const draw of due) draw();
  }
}

export const resizeObservers = new Set<FakeResizeObserver>();
class FakeResizeObserver {
  constructor(private readonly callback: (entries: object[]) => void) { }
  observe(): void { resizeObservers.add(this); }
  disconnect(): void { resizeObservers.delete(this); }
  resize(width: number, height: number): void { this.callback([{ contentRect: { width, height } }]); }
}

const mutationObservers = new Set<FakeMutationObserver>();
export const awaitedTargets = (): number => mutationObservers.size;
class FakeMutationObserver {
  constructor(private readonly callback: () => void) { }
  observe(root: FakeNode): void { this.root = root; mutationObservers.add(this); }
  disconnect(): void { mutationObservers.delete(this); }
  root: FakeNode | null = null;
  told(root: FakeNode): void { if (root === this.root) this.callback(); }
}
function told(node: FakeNode): void { for (const observer of [...mutationObservers]) observer.told(node.getRootNode()); }

export const media = new Set<string>();

export type FakeHost = FakeElement;
export { fakeDocument };

/** Has to run before the elements are imported. */
export function installDom(): void {
  Object.assign(globalThis, {
    HTMLElement: FakeElement, CSSStyleSheet: FakeSheet, document: fakeDocument, ResizeObserver: FakeResizeObserver,
    MutationObserver: FakeMutationObserver, innerWidth: 820, innerHeight: 410,
    customElements: {
      define(name: string, constructor: new () => FakeElement): void { definitions.set(name, constructor); names.set(constructor, name); },
      get: (name: string) => definitions.get(name),
    },
    requestAnimationFrame(draw: () => void): number { frames.set(++frameId, draw); return frameId; },
    cancelAnimationFrame(id: number): void { frames.delete(id); },
    matchMedia: (query: string) => ({ get matches() { return media.has(query); } }),
  });
}
