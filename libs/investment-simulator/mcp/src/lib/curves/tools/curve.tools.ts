import { InvestFlowTool } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { CurveApi } from '../api/curve-api';
import { curve, curveWithIntervals } from '../api/curve.schema';
import { CreateCurveRequest } from './requests/create-curve.request';
import { CurveIdRequest } from './requests/curve-id.request';
import { EditCurveRequest } from './requests/edit-curve.request';
import { ListCurvesRequest } from './requests/list-curves.request';

@Injectable()
export class CurveTools {
  constructor(private readonly curves: CurveApi) {}

  @InvestFlowTool({
    name: 'list_curves',
    title: 'Listar curvas',
    description:
      'Lists the index curves the user can simulate with: their own and the read-only ones ' +
      'everybody sees (SYSTEM). A curve is the values of one index that a simulation ' +
      'assumes over time. The one that followsMarket is what simulations use by default, so ' +
      'listing curves is not needed before create_simulation; what the user expects is in ' +
      'list_user_index_forecasts. coverage is the dates with values. After it, a curve with a forecast follows ' +
      'what the market expects, from the Banco Central Focus survey of surveyDate, until its ' +
      'endDate. The last value holds afterwards. Read the values with get_curve.',
    effect: 'read',
    output: z.object({ items: z.array(curve) }),
  })
  async list({ index }: ListCurvesRequest) {
    return { items: await this.curves.list(index) };
  }

  @InvestFlowTool({
    name: 'get_curve',
    title: 'Ver curva',
    description:
      'Reads one index curve: its values by period, and the revision edit_curve needs. Use it ' +
      'to tell the user what a simulation assumes. Values are decimal fractions: a rate per ' +
      'year for CDI and SELIC, the change in each month for IPCA. intervals are published ' +
      'values, or the ones the user entered. forecast is not published: it is what the ' +
      'market expects, from the Banco Central Focus survey of surveyDate, so say which dates ' +
      'rest on it. For CDI and SELIC it is the target Selic the market expects at each Copom ' +
      'meeting, less 0.10 points; the first of its intervals is the current rate until the ' +
      'next change expected. Copom meetings with no date announced yet are estimated, and in ' +
      'later years the rate moves to each surveyed year end in equal steps, so do not present ' +
      'those dates as Copom decisions. heldValue is the value of every later date, and ' +
      'annualEquivalent what it amounts to in a year.',
    effect: 'read',
    output: curveWithIntervals,
  })
  get({ curveId }: CurveIdRequest) {
    return this.curves.get(curveId);
  }

  @InvestFlowTool({
    name: 'create_curve',
    title: 'Criar curva',
    description:
      'For anything about the future, such as "the Selic falls to 10% in 2028", use ' +
      'create_user_index_forecast instead, which keeps the published values up to date. Use ' +
      'this only to assume values for dates before the published ones, for an older ' +
      'investment. Saves an index curve visible only to the user, and returns its curveId for ' +
      'create_simulation (CURVE). ' +
      'Intervals cannot overlap or leave a business day between them; those of IPCA cover ' +
      'whole months. The last value holds after the end, but dates before the first interval ' +
      'have no value, so start by the investment date. For a variation of an existing ' +
      'curve, read it with get_curve and send its intervals, then those of its forecast, with ' +
      'the changes. Tell the user the values assumed.',
    effect: 'create',
    output: z.object({ curveId: z.string() }),
  })
  create(request: CreateCurveRequest) {
    return this.curves.create(request);
  }

  @InvestFlowTool({
    name: 'edit_curve',
    title: 'Editar curva',
    description:
      "Changes one of the user's own curves; the fields left out keep their values, but " +
      'intervals are replaced as a whole and follow the rules of create_curve. When they ' +
      'change, every simulation that uses the curve is recalculated in the background: check ' +
      'them first with list_simulations (curveId), tell the user, and read them afterwards ' +
      'with get_simulation. To try other values without changing those, use create_curve. ' +
      'CURVE_REVISION_CONFLICT means it was changed elsewhere: read it again and confirm with ' +
      'the user. Every edit raises the revision, so read the curve again before the next one.',
    effect: 'change',
    output: z.object({ editedCurveId: z.string() }),
  })
  async edit({ curveId, ...changes }: EditCurveRequest) {
    await this.curves.edit(curveId, changes);
    return { editedCurveId: curveId };
  }

  @InvestFlowTool({
    name: 'delete_curve',
    title: 'Excluir curva',
    description:
      "Permanently deletes one of the user's own curves. The simulations that use it stay, " +
      'but cannot be calculated until edit_simulation gives them other index values, so check them ' +
      'first with list_simulations (curveId). It cannot be undone: confirm with the user, ' +
      'naming the curve and how many simulations use it.',
    effect: 'change',
    output: z.object({ deletedCurveId: z.string() }),
  })
  async delete({ curveId }: CurveIdRequest) {
    await this.curves.delete(curveId);
    return { deletedCurveId: curveId };
  }
}
