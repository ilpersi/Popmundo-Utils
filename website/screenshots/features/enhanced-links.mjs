// Enhanced Links: the tab with one link turned on (Move to Locale, on by default) and its icon box.
import { optionsShot } from '../lib/options-shot.mjs';

const ON = '.pm-link-chip-row:has(.pm-chip.is-on)';

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-enhanced-links',
      targets: {
        section: '#tab-enhanced-links',
        link: `${ON} .pm-chip`,
        icon: `${ON} .pm-link-icon-input`,
        reset: '#reset_icons',
      },
      clip: ['section'],
      pad: 0,
    }),
  },
};
