import { TRAIT_BY_ID } from '../../core/content/era1';
import { choiceUnlocked, effectiveLook, LOOK_OPTIONS, lookUnlocked, type LookChoice } from '../../core/look';
import type { GameState } from '../../core/state';
import { h } from '../dom';
import type { Actions, Tab } from '../types';

/** What a locked choice needs, in words. */
function needsText(c: LookChoice): string {
  if (c.needsAny) return `Needs ${c.needsAny.map((t) => TRAIT_BY_ID[t].name).join(' or ')}`;
  return `Needs ${c.needs.map((t) => TRAIT_BY_ID[t].name).join(' and ')}`;
}

export function lookTab(actions: Actions): Tab {
  return {
    id: 'look',
    label: 'Look',
    visible: lookUnlocked,
    badge: () => false,
    signature: (s: GameState) => `${s.traits.join()}|${JSON.stringify(effectiveLook(s))}`,
    build(s) {
      const look = effectiveLook(s);
      const rows = LOOK_OPTIONS.map((o) => {
        const current = (look as unknown as Record<string, string>)[o.key];
        const locked = o.choices.filter((c) => !choiceUnlocked(s.traits, c));
        return h(
          'div',
          { class: 'look-row' },
          h('div', { class: 'look-label' }, o.label),
          h(
            'div',
            { class: 'seg look-seg', role: 'group', 'aria-label': o.label },
            ...o.choices.map((c) => {
              const open = choiceUnlocked(s.traits, c);
              return h(
                'button',
                { class: `seg-btn ${current === c.value ? 'on' : ''}`, disabled: !open, title: open ? c.label : needsText(c), onclick: () => actions.setLook(o.key, c.value) },
                open ? c.label : `🔒 ${c.label}`,
              );
            }),
          ),
          locked.length ? h('div', { class: 'req' }, locked.map((c) => `${c.label}: ${needsText(c).toLowerCase()}`).join(' · ')) : null,
        );
      });
      return h(
        'div',
        {},
        h('div', { class: 'card' }, h('div', { class: 'title' }, '🎨 Your tree'), h('div', { class: 'sub' }, 'Traits unlock new looks. Their bonuses always count, whichever look you choose.')),
        h('div', { class: 'card look-card' }, ...rows),
      );
    },
    update() {},
  };
}
