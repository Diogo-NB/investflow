import { InvestFlowTool } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import {
  latestIndexValues,
  PublishedIndexValuesApi,
} from '../api/published-index-values-api';

@Injectable()
export class PublishedIndexValuesTools {
  constructor(private readonly indexValues: PublishedIndexValuesApi) {}

  @InvestFlowTool({
    name: 'get_latest_index_values',
    title: 'CDI e Selic atuais',
    description:
      'Reads the latest CDI and Selic rates InvestFlow has from the Banco Central do ' +
      'Brasil. Always tell the referenceDate, which may be some days old. Simulations use ' +
      'the values of their curve, not these.',
    effect: 'read',
    output: latestIndexValues,
  })
  getLatest() {
    return this.indexValues.getLatest();
  }
}
