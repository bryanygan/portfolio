// Pressing recipes for the disc shader, matched by eye to Discogs photos of
// each release. Anything not listed is read from the format text.
// kind, colours, then opacity. Kinds live in src/components/vinyl/disc.ts.
export const byRelease = {
  11150838: ['solid', ['#0f8a63'], .78], 12543588: ['smoke', ['#c0103a', '#4d0a2c', '#e8486b'], .86],
  12755437: ['smash', ['#0c1112', '#e9ecea']], 14013189: ['solid', ['#0b9a45'], .76],
  14198724: ['solid', ['#e3c694']], 14994721: ['solid', ['#1268c8']], 15522170: ['solid', ['#8d4a92'], .9],
  15925087: ['splatter', ['#d9d412', '#14130c', '#14130c'], .88], 15968317: ['solid', ['#59601a'], .82],
  18215137: ['splatter', ['#b9cf25', '#10110c', '#10110c']], 18676300: ['solid', ['#9b9d95']],
  19004686: ['solid', ['#1235b4'], .74], 19525015: ['smoke', ['#cf1220', '#1a0508', '#e02a30'], .84],
  19947814: ['marble', ['#7d8894', '#c6ced5', '#434c57']], 21044713: ['glitter', ['#c20d1c', '#ff8a8a'], .84],
  22217659: ['solid', ['#f3d90f']], 22460704: ['galaxy', ['#77777a', '#1a1a1c', '#b3b3b6']],
  22978199: ['solid', ['#1899ad']], 24333098: ['solid', ['#9cc4e2'], .8], 24046841: ['solid', ['#d3d0c8']],
  24759683: ['solid', ['#0c9f3d'], .78], 24806675: ['marble', ['#c3cbd1', '#e9eef0', '#8fa9c0'], .86],
  26369930: ['marble', ['#eee4e3', '#d6808e', '#55474c']], 27367248: ['marble', ['#58b8c9', '#c5e9ec', '#3a9db4']],
  27401169: ['burst', ['#0f8b5a', '#0a0f0d']], 27608577: ['solid', ['#0c0c0e']],
  27716877: ['solid', ['#86cf3a']], 28058949: ['solid', ['#45aebd']],
  28428895: ['smoke', ['#c9761a', '#2a1406', '#e29a35'], .88],
  28704172: ['splatter', ['#b9bd7c', '#2f7d63', '#d7b52c', '#a8443a'], .9],
  31437998: ['solid', ['#63c2c8'], .84], 33893595: ['glitter', ['#a30a14', '#ff7b70'], .86],
  33937626: ['marble', ['#a298bd', '#d5cde2', '#6e659c']], 33962364: ['solid', ['#8f2b9c'], .84],
  34513843: ['glitter', ['#c4c8cb', '#ffffff'], .8], 34895966: ['solid', ['#a6cbd8'], .72],
  36167056: ['splatter', ['#b9b7ab', '#2b7ba3', '#26292d', '#9a5a3a']],
  36358903: ['marble', ['#c8201f', '#ef6a58', '#7a0b12']], 36396919: ['solid', ['#8e9194']],
  36413995: ['split', ['#f2a29f', '#4d7a42']], 37259214: ['solid', ['#b7cdc4'], .42],
  38056695: ['galaxy', ['#a9a8ad', '#19181c', '#dcdce0'], .92], 38152785: ['smash', ['#1c50a8', '#7bc79a'], .92],
  38406918: ['marble', ['#cfd8e2', '#8fb0d6', '#eef1f3']], 38458812: ['burst', ['#b98a2c', '#0e0d0c', '#ece9e0']],
  38460903: ['solid', ['#e4ebe6']], 38725314: ['glitter', ['#a8c8d6', '#f4fbff'], .82],
  39048212: ['solid', ['#e497b5'], .72], 34740270: ['solid', ['#f5840f']], 37049382: ['solid', ['#ee7414']],
  31638367: ['solid', ['#2e2520'], .8], 33072486: ['solid', ['#bcc3c1']], 26331032: ['smoke', ['#6d6a62', '#17150f', '#8b877c'], .74],
  35262241: ['solid', ['#b3b6b9'], .74], 28677166: ['solid', ['#c3121f']], 27873015: ['solid', ['#b5b6b8'], .74],
  25373470: ['solid', ['#c3121f']],
};
const words = [
  [/teal/i, '#1899ad'], [/navy/i, '#15234f'], [/light blue|sky/i, '#8fc3e4'], [/hot pink/i, '#ef3f8f'], [/blush|pink/i, '#f0a3b8'],
  [/deep red/i, '#8f0c18'], [/red|tomato/i, '#c81a24'], [/orange|tangerine/i, '#f07a18'], [/lemon|yellow/i, '#f0d42a'],
  [/lavender|purple|orchid/i, '#8d5fb0'], [/green/i, '#1d9a4c'], [/blue/i, '#1f5fc0'], [/brown/i, '#5e3b25'],
  [/silver|gr[ea]y|metallic/i, '#b0b2b5'], [/white|natural|cream/i, '#efeee8'], [/clear/i, '#dfe6e6'],
];
export function pressing(id, text = '') {
  const known = byRelease[id];
  if (known) return { kind: known[0], colors: known[1], opacity: known[2] ?? 1 };
  const hit = words.find(([w]) => w.test(text.replace(/alt\S* (cover|artwork)/ig, '')));
  if (!hit) return { kind: 'solid', colors: ['#0c0c0e'], opacity: 1 };
  const clear = /clear/i.test(text), thin = /transl|transp/i.test(text);
  return { kind: 'solid', colors: [hit[1]], opacity: clear ? .34 : thin ? .78 : 1 };
}
