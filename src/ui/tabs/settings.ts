import { backupAge } from '../../core/backup';
import { h, setText } from '../dom';
import { showModal } from '../modal';
import type { Actions, Tab } from '../types';
import { DEV, DEV_SWITCHABLE } from '../devMode';
import { VIBRATION_STRENGTHS } from '../haptics';

export function settingsTab(actions: Actions): Tab {
  let haptics: HTMLInputElement;
  let sound: HTMLInputElement;
  return {
    id: 'settings',
    label: '⚙',
    visible: () => true,
    badge: () => false,
    signature: () => '',
    build(s) {
      haptics = h('input', { type: 'checkbox', onchange: () => actions.setHaptics(haptics.checked) });
      haptics.checked = s.settings.haptics;
      sound = h('input', { type: 'checkbox', onchange: () => actions.setSound(sound.checked) });
      sound.checked = s.settings.sound;

      const exportBtn = h('button', {
        class: 'btn',
        onclick: () => {
          const text = actions.exportSave();
          const area = h('textarea', { class: 'save-text', readonly: true, rows: 5 }, text);
          showModal({
            title: 'Export save',
            body: h('div', {}, h('p', {}, 'Copy this text somewhere safe. You can load it on any device.'), area),
            actions: [
              { label: 'Copy', primary: true, onClick: () => { void navigator.clipboard?.writeText(text); actions.markBackup(); showAge(); } },
              { label: 'Close' },
            ],
          });
          area.select();
        },
      }, 'Copy as text');

      const importBtn = h('button', {
        class: 'btn',
        onclick: () => {
          const area = h('textarea', { class: 'save-text', rows: 5, placeholder: 'Paste your save here' });
          showModal({
            title: 'Import save',
            body: h('div', {}, h('p', {}, 'This replaces your current progress.'), area),
            actions: [{ label: 'Load', primary: true, onClick: () => actions.importSave(area.value) }, { label: 'Cancel' }],
          });
        },
      }, 'Paste text');

      const lastEl = h('div', { class: 'sub' });
      const showAge = () => setText(lastEl, `Last backup: ${backupAge(Date.now(), actions.lastBackup())}`);
      showAge();
      const statusEl = h('div', { class: 'sub save-status' }, 'The game saves automatically on this device.');
      void actions.storageStatus().then((st) =>
        setText(
          statusEl,
          st === 'kept'
            ? '🔒 Saved on this device, and the browser has promised to keep it.'
            : st === 'installed'
              ? 'Saved on this device. A backup also protects it if you change phones.'
              : 'Saved on this device. Browsers can clear saved data when space runs low, and Safari after 7 days without a visit. Add Seedling to your home screen, or save a backup.',
        ),
      );

      const backupBtn = h('button', {
        class: 'btn',
        onclick: () => void actions.saveBackup().then(showAge),
      }, '💾 Save backup');

      const fileInput = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true });
      fileInput.addEventListener('change', () => {
        const f = fileInput.files?.[0];
        fileInput.value = '';
        if (!f) return;
        void f.text().then((text) =>
          showModal({
            title: 'Load this backup?',
            body: `${f.name} replaces your current progress.`,
            actions: [{ label: 'Load', primary: true, onClick: () => actions.importSave(text) }, { label: 'Cancel' }],
          }),
        );
      });
      const restoreBtn = h('button', { class: 'btn', onclick: () => fileInput.click() }, '📂 Load backup');

      const resetBtn = h('button', {
        class: 'btn danger',
        onclick: () =>
          showModal({
            title: 'Start over?',
            body: 'This erases everything: sunlight, seeds and traits. It cannot be undone.',
            actions: [{ label: 'Erase everything', danger: true, onClick: () => actions.hardReset() }, { label: 'Cancel', primary: true }],
          }),
      }, 'Start over');

      const devToggle = (key: 'bestValue' | 'autoBuy' | 'infiniteGifts', label: string) => {
        const box = h('input', { type: 'checkbox', 'data-dev': key, onchange: () => actions.setDevSetting?.(key, box.checked) });
        box.checked = s.settings[key];
        return h('label', { class: 'toggle dev-toggle' }, h('span', {}, label), box);
      };
      const debug = actions.debugSkip
        ? h('div', { class: 'card' }, h('div', { class: 'title' }, 'Developer'),
          devToggle('bestValue', 'Highlight best value'),
          devToggle('autoBuy', 'Auto-buy best value'),
          devToggle('infiniteGifts', 'Infinite gifts'),
          DEV_SWITCHABLE ? h('div', { class: 'btn-row' }, h('button', { class: 'btn', onclick: () => actions.setDevMode(false) }, 'Turn off developer mode')) : null,
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn', onclick: () => actions.debugSkip!(3600) }, 'Skip 1h'),
            h('button', { class: 'btn', onclick: () => actions.debugSkip!(8 * 3600) }, 'Skip 8h'),
          ), h('div', { class: 'btn-row' },
            h('button', { class: 'btn', onclick: () => actions.debugEvent?.('rain') }, '🌧 Rain'),
            h('button', { class: 'btn', onclick: () => actions.debugEvent?.('heat') }, '🔥 Heat'),
            h('button', { class: 'btn', onclick: () => actions.debugEvent?.('bee') }, '🐝 Bee'),
            h('button', { class: 'btn', onclick: () => actions.debugEvent?.('ant') }, '🐜 Ant'),
            h('button', { class: 'btn', onclick: () => actions.debugGift?.() }, '🎁 Gift'),
            h('button', { class: 'btn', onclick: () => actions.debugSeason?.() }, '🍂 Next season'),
            h('button', { class: 'btn', onclick: () => actions.debugFriends?.() }, '🐾 All friends'),
          ))
        : null;

      // Vibration strength: each choice vibrates once when tapped, so the player can feel it.
      // Phones differ a lot: some ignore pulses shorter than ~100 ms.
      const vibeResult = h('div', { class: 'sub' }, 'How long a purchase vibrates. Tap to feel it.');
      const strengthBtns = VIBRATION_STRENGTHS.map((v) =>
        h('button', { class: `seg-btn ${s.settings.vibration === v.ms ? 'on' : ''}`, onclick: () => {
          actions.setVibration(v.ms);
          strengthBtns.forEach((b, i) => b.classList.toggle('on', VIBRATION_STRENGTHS[i].ms === v.ms));
          const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
          if (typeof nav.vibrate !== 'function') setText(vibeResult, 'This browser has no vibration (iPhones never do).');
          else if (!nav.vibrate(v.ms)) setText(vibeResult, 'The browser refused to vibrate.');
          else setText(vibeResult, `${v.label}: ${v.ms} ms. Felt nothing? Try a stronger one, or check the phone's vibration settings.`);
        } }, v.label),
      );
      const vibeTest = h('div', { class: 'card' },
        h('div', { class: 'title' }, 'Vibration strength'),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Vibration strength' }, ...strengthBtns),
        vibeResult,
      );

      // Tapping "About" 7 times offers developer mode (for testing in the installed app).
      let aboutTaps = 0;
      let aboutTimer = 0;
      const aboutTitle = h('div', { class: 'title', onclick: () => {
        clearTimeout(aboutTimer);
        aboutTimer = window.setTimeout(() => (aboutTaps = 0), 2000);
        if (++aboutTaps < 7 || DEV) return;
        aboutTaps = 0;
        showModal({
          title: 'Developer mode',
          body: 'Adds buttons to Settings to skip time, start events, add gifts and switch seasons, plus auto-buy and best-value switches. Meant for testing: it makes the game much easier. It can be turned off again in Settings.',
          actions: [{ label: 'Turn on', primary: true, onClick: () => actions.setDevMode(true) }, { label: 'Cancel' }],
        });
      } }, 'About');

      return h(
        'div',
        {},
        h('label', { class: 'card toggle' }, h('span', {}, 'Sound effects'), sound),
        h('label', { class: 'card toggle' }, h('span', {}, 'Vibration on purchases'), haptics),
        vibeTest,
        h('div', { class: 'card' }, h('div', { class: 'title' }, 'Your save'), statusEl, lastEl, h('div', { class: 'btn-row' }, backupBtn, restoreBtn, fileInput), h('div', { class: 'btn-row' }, exportBtn, importBtn)),
        debug,
        h('div', { class: 'card' }, aboutTitle, h('div', { class: 'sub' }, 'Seedling has no ads, no purchases and no timers to pay off. Ever. Your time away counts fully, so close the app whenever you like.'), h('div', { class: 'btn-row' }, resetBtn)),
      );
    },
    update() {},
  };
}
