// ============================================================================
// ARTGUITAR 2.4 — Central Registry of Gold-Standard Enriched Academy Lessons
// Lot 1: Unit 1 (b1_1..b1_6) + Unit 2 (b2_1..b2_5) + Unit 3 (b3_1..b3_5)
// Future Lots 2 & 3 will merge Units 4–5 and 6–7 here cleanly.
// ============================================================================

import { UNIT1_ENRICHED, type EnrichedLessonContent, type LessonQuizQuestion } from './unit1Enriched';
import { UNIT2_3_ENRICHED } from './unit2_3Enriched';

export type { EnrichedLessonContent, LessonQuizQuestion };

export const ENRICHED_LESSONS: Record<string, EnrichedLessonContent> = {
  ...UNIT1_ENRICHED,
  ...UNIT2_3_ENRICHED,
};
