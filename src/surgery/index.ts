// All surgeries (checked by `npm run surgery -- check`). Add new ones here.
import { FILLING } from './filling.ts';
import { SIMPLE_EXTRACTION } from './simpleExtraction.ts';
import { THIRD_MOLAR } from './thirdMolar.ts';
import type { SurgeryDef } from './types';

export const SURGERIES: SurgeryDef[] = [THIRD_MOLAR, SIMPLE_EXTRACTION, FILLING];
