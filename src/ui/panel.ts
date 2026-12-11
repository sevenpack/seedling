import type { GameState } from '../core/state';
import { h, setClass } from './dom';
import type { Tab } from './types';

/** Bottom sheet with tabs. Rebuilds a tab only when its signature changes. */
export class Panel {
  private nav: HTMLElement;
  private content: HTMLElement;
  private buttons = new Map<string, HTMLButtonElement>();
  private active: string;
  private builtSig = '';
  private justShown = true;
  private last: GameState | null = null;

  constructor(
    root: HTMLElement,
    private tabs: Tab[],
  ) {
    this.active = tabs[0].id;
    this.nav = h('nav', { class: 'tabs', role: 'tablist' });
    this.content = h('div', { class: 'tab-content', role: 'tabpanel' });
    for (const t of tabs) {
      const b = h('button', { class: 'tab', role: 'tab', onclick: () => this.select(t.id) }, t.label, h('span', { class: 'dot' }));
      this.buttons.set(t.id, b);
      this.nav.append(b);
    }
    root.append(this.nav, this.content);
  }

  select(id: string) {
    if (this.active === id) return;
    this.active = id;
    this.builtSig = '';
    this.justShown = true;
    this.content.scrollTop = 0;
    if (this.last) this.update(this.last);
  }

  update(s: GameState) {
    this.last = s;
    for (const t of this.tabs) {
      const b = this.buttons.get(t.id)!;
      const vis = t.visible(s);
      if (b.hidden === vis) b.hidden = !vis;
      setClass(b, 'active', t.id === this.active);
      setClass(b, 'badge', t.id !== this.active && vis && t.badge(s));
    }
    let tab = this.tabs.find((t) => t.id === this.active)!;
    if (!tab.visible(s)) {
      this.active = this.tabs[0].id;
      tab = this.tabs[0];
      this.builtSig = '';
    }
    const sig = `${tab.id}|${tab.signature(s)}`;
    if (sig !== this.builtSig) {
      this.builtSig = sig;
      const scroll = this.content.scrollTop;
      this.content.replaceChildren(tab.build(s));
      this.content.scrollTop = scroll;
    }
    tab.update(s);
    if (this.justShown) {
      this.justShown = false;
      tab.onShow?.(this.content);
    }
  }
}
