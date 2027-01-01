// Where each injection goes: the point where the needle enters, where the solution is placed and what goes numb.
// Shown as numbered points in the 3D picture and as a list in the step card. The points themselves come from the kit
// (checked against the model); these are our own words, on the review list in docs/CONTENT.md.
import type { Injection } from './types';

export const NERVE_BLOCK: Injection = {
  name: 'Inferior alveolar nerve block',
  short: 'nerve block',
  into: 'On the inner side of the jaw behind the last molar: between its front edge (feel it with the thumb) and the fold behind the teeth, 6 to 10 mm above the biting surface. The syringe comes from the premolars of the other side.',
  to: 'Just above the opening where the nerve enters the jaw, in adults about 20 to 25 mm deep. The needle gently touches bone and comes back about 1 mm. Aspirate, then give the solution slowly. No bone felt: do not inject; draw back and aim again.',
  nerves: ['inferior_alveolar_nerve', 'lingual_nerve', 'mental_nerve', 'incisive_nerve'],
};
const cheekGum = (at: string): Injection => ({
  name: 'Cheek-side gum',
  short: 'cheek side',
  into: `In the fold between gum and cheek, ${at}.`,
  to: 'Only a few millimetres deep, just under the surface. It reaches the end branches of the buccal nerve.',
  nerves: ['buccal_nerve'],
  reach: 1.6,
});
export const CHEEK_36 = cheekGum('beside the first molar');
export const CHEEK_38 = cheekGum('beside the wisdom tooth');
export const INFRAORBITAL_BLOCK: Injection = {
  name: 'Infra-orbital block',
  short: 'infra-orbital nerve',
  into: 'In the fold above the first premolar, along the line of the tooth. A finger on the skin feels the opening below the eye.',
  to: 'Just in front of that opening, not inside it. The needle stops when it gently touches bone; too far, and it can enter the eye socket. Aspirate, then inject slowly.',
  nerves: ['infra_orbital_nerve', 'anterior_superior_alveolar_nerve', 'middle_superior_alveolar_nerve'],
  up: true,
};
export const PSA_BLOCK: Injection = {
  name: 'Posterior superior alveolar block',
  short: 'behind the upper jaw',
  into: 'In the fold above the second molar. The needle goes up, inwards and back, each at about 45°.',
  to: 'Behind the rounded back of the upper jaw, where the nerve enters the bone. About 16 mm deep, only 10 to 14 mm in small patients: no bone stops the needle, and a net of veins lies behind. Aspirate, then inject slowly.',
  nerves: ['posterior_superior_alveolar_nerve'],
};
export const BEHIND_MOLARS: Injection = {
  name: 'Behind the molars',
  short: 'behind the molars',
  into: 'High in the fold between gum and cheek, beside the last molars.',
  to: 'Beside the bone, towards the posterior superior alveolar nerve.',
  nerves: ['posterior_superior_alveolar_nerve'],
  reach: 4,
};
export const CHEEK_FRONT: Injection = {
  name: 'Cheek side, in front of the gap',
  short: 'cheek side',
  into: 'In the fold above the premolars.',
  to: 'Beside the bone above the root tips. The solution soaks through to the middle superior alveolar nerve.',
  nerves: ['middle_superior_alveolar_nerve'],
  reach: 4,
};
export const PALATE: Injection = {
  name: 'Palate',
  short: 'palate',
  into: 'Into the firm gum of the palate beside the gap, half way between the ridge and the middle line.',
  to: 'Only a few millimetres deep, where the greater palatine nerve runs forwards. Give little, slowly: the gum is tight here.',
  nerves: ['greater_palatine_nerve'],
  reach: 2.5,
};
export const FRONT_23: Injection = {
  name: 'Infiltration at 23',
  short: 'infiltration at 23',
  into: 'In the fold above the canine, where the lip turns into the gum.',
  to: 'Beside the bone, level with the root tip. The solution soaks through the thin bone to the nerve of the front teeth.',
  nerves: ['anterior_superior_alveolar_nerve'],
  reach: 2,
};
export const BUCCAL_BLOCK: Injection = {
  name: 'Buccal nerve',
  short: 'buccal nerve',
  into: 'In the cheek just behind and beside the last molar, level with the biting surface, where the nerve crosses the front edge of the jaw.',
  to: 'Only 2 to 4 mm deep, until it touches bone. Aspirate, then inject slowly. If the swelling reaches this far back, do not inject here.',
  nerves: ['buccal_nerve'],
  reach: 3.5,
};
