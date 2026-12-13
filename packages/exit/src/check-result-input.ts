import type { CheckResult } from '@orch/core/types';

export type CheckResultInput = Pick<CheckResult, 'kind' | 'check_id' | 'label' | 'status' | 'exit_code' | 'duration_ms' | 'output_tail'>;
