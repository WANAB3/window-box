/** `HTMLElement`, or a stand-in where the module is only imported, as on a server. */
export const HTMLElementBase = (typeof HTMLElement === 'undefined' ? class { } : HTMLElement) as typeof HTMLElement;

/** What attaches a shadow tree. Its template is parsed and its stylesheet built once, for the first element. */
export function shadowTree(html: string, css: string): (host: HTMLElement) => ShadowRoot {
  let template: HTMLTemplateElement | undefined, sheet: CSSStyleSheet | undefined;
  return host => {
    // Without `delegatesFocus`: a mouse does not focus the buttons and boxes of Safari, so the first control would get the
    // focus at each press, scroll into view, and move what was pressed away before the click.
    const root = host.attachShadow({ mode: 'open' });
    if (!template) {
      template = document.createElement('template');
      template.innerHTML = html;
    }
    root.append(template.content.cloneNode(true));
    if (typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype) {
      if (!sheet) {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
      }
      root.adoptedStyleSheets = [sheet];
    } else {
      const style = document.createElement('style');
      style.textContent = css;
      root.append(style);
    }
    return root;
  };
}

/** The `:state()` of an element, which does nothing where the browser has none. */
export class CustomStates {
  private readonly states: Set<string> | undefined;

  constructor(host: HTMLElement) {
    const states = 'attachInternals' in host ? host.attachInternals().states as Set<string> | undefined : undefined;
    try {
      states?.add('idle');
      states?.delete('idle');
      this.states = states;
    } catch { /* Chrome before 125 only takes names that start with dashes. */ }
  }

  toggle(name: string, on: boolean): void {
    if (on) this.states?.add(name);
    else this.states?.delete(name);
  }
}

/** Hands properties that were set before the element was defined to its accessors, which they hide. */
export function upgradeProperties(element: HTMLElement, names: readonly string[]): void {
  const properties = element as unknown as Record<string, unknown>;
  for (const name of names) {
    if (!Object.hasOwn(properties, name)) continue;
    const value = properties[name];
    delete properties[name];
    properties[name] = value;
  }
}

export type Language = 'ja' | 'en';

/** The nearest `lang`, across shadow roots: Japanese unless it names another language. */
export function languageOf(element: Element): Language {
  for (let at: Element | null = element; at;) {
    const lang = at.closest('[lang]')?.getAttribute('lang');
    if (lang) return /^ja\b/i.test(lang) ? 'ja' : 'en';
    const root: Node = at.getRootNode();
    at = 'host' in root ? (root as ShadowRoot).host : null;
  }
  return 'ja';
}
