import { InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  curve,
  curveWithIntervals,
  type curveInterval,
  type economicIndex,
} from './curve.schema';

const PATH = '/investment-simulator/curves';

const savedCurve = z.object({ curveId: z.string() });

export interface CurveContentInput {
  readonly name: string;
  readonly description?: string | null;
  readonly intervals: readonly z.infer<typeof curveInterval>[];
}

@Injectable()
export class CurveApi {
  constructor(private readonly api: InvestFlowApi) {}

  async list(index?: z.infer<typeof economicIndex>) {
    return z.array(curve).parse(await this.api.get(PATH, { index }));
  }

  async get(curveId: string) {
    return curveWithIntervals.parse(await this.api.get(`${PATH}/${curveId}`));
  }

  async create(
    input: CurveContentInput & {
      readonly index: z.infer<typeof economicIndex>;
    },
  ) {
    return savedCurve.parse(await this.api.post(PATH, input));
  }

  async duplicate(curveId: string) {
    return savedCurve.parse(
      await this.api.post(`${PATH}/${curveId}/duplicates`, {}),
    );
  }

  // Fields left out keep their values.
  async edit(
    curveId: string,
    changes: Partial<CurveContentInput> & { readonly revision: number },
  ): Promise<void> {
    await this.api.patch(`${PATH}/${curveId}`, changes);
  }

  delete(curveId: string): Promise<void> {
    return this.api.delete(`${PATH}/${curveId}`);
  }
}
