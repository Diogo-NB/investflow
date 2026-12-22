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
      'assumes over time. Read its values with get_curve.',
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
      'Reads one index curve: its values by period, and the revision edit_curve needs.',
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
      'Saves an index curve with the values the user wants to assume, such as "Selic falling ' +
      'to 10% in 2028", visible only to them, and returns its curveId for create_simulation. ' +
      'Intervals cannot overlap or leave a business day between them; those of IPCA cover ' +
      'whole months. The last value holds after the end, but dates before the first interval ' +
      'have no value, so start by the investment date. To change part of an existing curve, ' +
      'use duplicate_curve and edit_curve. Tell the user the values assumed. Simulations ' +
      'cannot use IPCA yet.',
    effect: 'create',
    output: z.object({ curveId: z.string() }),
  })
  create(request: CreateCurveRequest) {
    return this.curves.create(request);
  }

  @InvestFlowTool({
    name: 'duplicate_curve',
    title: 'Duplicar curva',
    description:
      "Copies a curve into the user's own, also a SYSTEM one, which cannot be edited, and " +
      'returns the curveId of the copy. Read it with get_curve before changing it with ' +
      'edit_curve.',
    effect: 'create',
    output: z.object({ curveId: z.string() }),
  })
  duplicate({ curveId }: CurveIdRequest) {
    return this.curves.duplicate(curveId);
  }

  @InvestFlowTool({
    name: 'edit_curve',
    title: 'Editar curva',
    description:
      "Changes one of the user's own curves; the fields left out keep their values, but " +
      'intervals are replaced as a whole and follow the rules of create_curve. When they ' +
      'change, every simulation that uses the curve is recalculated in the background: check ' +
      'them first with list_simulations (curveId), tell the user, and read them afterwards ' +
      'with get_simulation. To try other values without changing those, use duplicate_curve. ' +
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
      'but cannot be calculated until edit_simulation gives them another curve, so check them ' +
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
