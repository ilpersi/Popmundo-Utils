// Developer options: the Developer tab of the options page.
import { optionsShot } from '../lib/options-shot.mjs';

const parent = id => `#${id} >> xpath=..`;

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-developer',
      showDeveloper: true,
      targets: {
        card: '#tab-developer .card',
        loglevel: '#log_level',
        tools: [parent('item_category_db_builder'), parent('autograph_book_db_builder')],
        export: '#export_interaction_names',
      },
      clip: ['card'],
    }),
  },
};
