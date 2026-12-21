import { Injectable } from '@nestjs/common';
export type GradingMethod = 'automatic' | 'manual' | 'unsupported';
@Injectable()
export class GradingService {
  methodFor(type: string): GradingMethod {
    if (type === 'choice' || type === 'fill_blank') return 'automatic';
    if (type === 'essay') return 'manual';
    return 'unsupported';
  }
}
