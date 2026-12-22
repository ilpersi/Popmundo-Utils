// Mass Interact: the interaction buttons on the options tab, with a group's All/None buttons.
import { optionsShot } from '../lib/options-shot.mjs';

const GROUP = n => `#tab-mass-interact .pm-chip-section >> nth=${n}`;

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-mass-interact',
      targets: {
        groups: [GROUP(0), GROUP(1)],
        chip: `${GROUP(0)} >> .pm-chip.is-on`,
        actions: `${GROUP(0)} >> .pm-chip-section__actions`,
        count: `${GROUP(0)} >> .pm-chip-section__count`,
      },
      clip: ['groups'],
      pad: 16,
    }),
  },
};
