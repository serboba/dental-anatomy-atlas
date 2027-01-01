// All surgeries (checked by `npm run surgery -- check`). Add new ones here.
import { ABSCESS_DRAINAGE } from './abscessDrainage.ts';
import { APICAL } from './apical.ts';
import { CALDWELL_LUC } from './caldwellLuc.ts';
import { CORONECTOMY } from './coronectomy.ts';
import { FILLING } from './filling.ts';
import { IMPLANT } from './implant.ts';
import { ROOT_CANAL } from './rootCanal.ts';
import { SECTIONED_MOLAR } from './sectionedMolar.ts';
import { SIMPLE_EXTRACTION } from './simpleExtraction.ts';
import { THIRD_MOLAR } from './thirdMolar.ts';
import { SINUS_LIFT } from './sinusLift.ts';
import { SINUS_CLOSURE } from './sinusClosure.ts';
import type { SurgeryDef } from './types';
import { WISDOM_TOOTH } from './wisdomTooth.ts';

export const SURGERIES: SurgeryDef[] = [THIRD_MOLAR, SIMPLE_EXTRACTION, FILLING, ROOT_CANAL, CALDWELL_LUC, IMPLANT, APICAL, WISDOM_TOOTH, SECTIONED_MOLAR, SINUS_LIFT, CORONECTOMY, ABSCESS_DRAINAGE, SINUS_CLOSURE];
