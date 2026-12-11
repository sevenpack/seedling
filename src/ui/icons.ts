import type { ProducerId } from '../core/content/era1';

const svg = (body: string) => `<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">${body}</svg>`;

export const PRODUCER_ICONS: Record<ProducerId, string> = {
  leaf: svg('<path d="M6 26C6 13 15 6 27 5c0 13-8 21-21 21z" fill="#6aaf5c"/><path d="M6 26L21 11" stroke="#3f7a3a" stroke-width="1.6" fill="none"/>'),
  twig: svg('<path d="M16 29V15M16 18l-7-7M16 15l6-8" stroke="#8a6247" stroke-width="2.4" stroke-linecap="round" fill="none"/><ellipse cx="8" cy="10" rx="3.5" ry="2.2" fill="#6aaf5c"/><ellipse cx="23" cy="6" rx="3.5" ry="2.2" fill="#6aaf5c"/>'),
  branch: svg('<path d="M16 30V18M16 22L8 12M16 18l8-9M8 12l-3-5M8 12l1-6M24 9l-1-5M24 9l4-3" stroke="#74513a" stroke-width="2.6" stroke-linecap="round" fill="none"/>'),
  bough: svg('<circle cx="16" cy="12" r="10" fill="#5e9e55"/><circle cx="10" cy="15" r="6" fill="#6aaf5c"/><circle cx="22" cy="15" r="6" fill="#6aaf5c"/><path d="M16 30V16" stroke="#74513a" stroke-width="4" stroke-linecap="round"/>'),
  blossom: svg('<g fill="#f6b8cf"><circle cx="16" cy="9" r="5"/><circle cx="23" cy="14" r="5"/><circle cx="20" cy="22" r="5"/><circle cx="12" cy="22" r="5"/><circle cx="9" cy="14" r="5"/></g><circle cx="16" cy="16" r="3.4" fill="#f5c842"/>'),
  root: svg('<path d="M16 3v10M16 13c-1 5-6 7-9 12M16 13c1 5 6 7 9 12M16 13v15M11 20l-5 1M21 20l5 1" stroke="#c9a875" stroke-width="2.2" stroke-linecap="round" fill="none"/><rect x="4" y="2" width="24" height="3" rx="1.5" fill="#6b4a33"/>'),
};

export const SUN = '☀';
export const SEED = '🌰';
export const WATER = '💧';
