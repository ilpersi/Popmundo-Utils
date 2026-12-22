// Misc Options: the main card of the tab.
import { optionsShot } from '../lib/options-shot.mjs';

const parent = id => `#${id} >> xpath=..`;

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-misc',
      targets: {
        card: '#tab-misc .card',
        achievements: parent('achievement_tracker_enable'),
        display: [parent('progress_bar_percent'), parent('show_msg_helper')],
        sender: parent('mass_item_sender'),
        shopping: parent('item_category_searcher_enable'),
      },
      clip: ['card'],
    }),
  },
};
