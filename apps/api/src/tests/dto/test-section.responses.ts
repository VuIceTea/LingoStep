import { z } from 'zod';
import { createdTestSection } from './create-test-section.dto.js';

export const testSectionDetail = createdTestSection.extend({
  _count: z.object({ questionGroups: z.number().int().nonnegative() }),
});
export const testSectionList = testSectionDetail
  .omit({ rubric_config: true })
  .array();
