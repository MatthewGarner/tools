import {readoutType} from '../assets/visual-readouts.js';

// Keep the host's in-page analysis separate from portable figure styles.
// Figure controls write the Markdown. The surrounding analysis stays local.
readoutType({
  toolbar:document.querySelector('main > .tools') ?? document.querySelector('.decision-header'),
  analysis:!!document.getElementById('figures'),
});
