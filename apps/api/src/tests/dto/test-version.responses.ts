import { z } from 'zod';
import { paginationMetaSchema } from '../../common/swagger/pagination.responses.js';
import { createdTestVersion } from './create-test-version.dto.js';
import { versionStatus } from './query-test-version.dto.js';

const versionSummary = createdTestVersion
  .omit({ scoring_config: true })
  .extend({
    status: versionStatus,
    published_at: z.iso.datetime().nullable(),
    _count: z.object({ testSections: z.number().int().nonnegative() }),
  });
export const testVersionPage = z.object({
  data: versionSummary.array(),
  meta: paginationMetaSchema,
});
export const testVersionDetail = versionSummary.extend({
  scoring_config: z.looseObject({}),
});
