import { h } from './dom';

export interface ModalAction {
  label: string;
  primary?: boolean;
  danger?: boolean;
  /** Return false to keep the modal open. */
  onClick?: () => void | boolean;
}

export interface ModalOptions {
  title: string;
  body: string | Node;
  actions?: ModalAction[];
}

let host: HTMLElement;

export function initModal(el: HTMLElement): void {
  host = el;
}

export function closeModal(): void {
  host.hidden = true;
  host.replaceChildren();
}

export function showModal(o: ModalOptions): void {
  const actions = o.actions ?? [{ label: 'OK', primary: true }];
  const card = h(
    'div',
    { class: 'modal-card', role: 'dialog', 'aria-modal': 'true' },
    h('h2', {}, o.title),
    typeof o.body === 'string' ? h('p', {}, o.body) : o.body,
    h(
      'div',
      { class: 'modal-actions' },
      ...actions.map((a) =>
        h(
          'button',
          {
            class: `btn ${a.primary ? 'primary' : ''} ${a.danger ? 'danger' : ''}`,
            onclick: () => {
              if (a.onClick?.() === false) return;
              // An action may open the next modal: only close this one if it is still showing.
              if (host.contains(card)) closeModal();
            },
          },
          a.label,
        ),
      ),
    ),
  );
  host.replaceChildren(card);
  host.hidden = false;
}
