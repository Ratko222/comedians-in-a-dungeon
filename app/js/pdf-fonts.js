// Fonts with Lithuanian (and all Latin Extended-A) letters for the PDFs. Liberation Sans and
// Serif have the same letter widths as Helvetica and Times, so sheets keep their layout; they
// take over those two names in each PDF. Loaded the first time someone exports.
import { assetUrl, bufferToBase64 } from './util.js';

export const FONT_FILES = {
  'helvetica normal': 'LiberationSans-Regular',
  'helvetica bold': 'LiberationSans-Bold',
  'times normal': 'LiberationSerif-Regular',
  'times bold': 'LiberationSerif-Bold',
  'times italic': 'LiberationSerif-Italic',
};

let loading = null;
let active = false;

export function loadFont(file) {
  return fetch(assetUrl(`assets/fonts/${file}.ttf`)).then((response) => {
    if (!response.ok) throw new Error(`Font ${file} answered ${response.status}`);
    return response.arrayBuffer();
  });
}

function loadAll() {
  loading ??= Promise.all(Object.entries(FONT_FILES).map(async ([key, file]) => [key, file, bufferToBase64(await loadFont(file))]))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

// Without the fonts (no connection, say) PDFs still work, with accents dropped as before.
export async function useUnicodeFonts(doc) {
  try {
    for (const [key, file, base64] of await loadAll()) {
      const [family, style] = key.split(' ');
      doc.addFileToVFS(`${file}.ttf`, base64);
      doc.addFont(`${file}.ttf`, family, style);
    }
    active = true;
  } catch {
    active = false;
  }
  return active;
}

export const unicodeFontsActive = () => active;
