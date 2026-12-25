import { Injectable } from '@nestjs/common';
import {
  SimulationAssumptionsReader,
  SimulationNotFoundError,
  SimulationResultValidityReader,
} from '@investflow/investment-simulator-application';
import { Clock, QueryHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  SimulationWorkspaceProjection,
  simulationWorkspaceSelect,
  toSimulationWorkspace,
} from './simulation-workspace-projection';
import { SimulationWorkspaceQueryError } from './simulation-workspace-query.error';

export interface GetSimulationWorkspaceQuery {
  readonly ownerId: string;
  readonly simulationId: string;
}

export type GetSimulationWorkspaceOutput = SimulationWorkspaceProjection;

// Whether the result holds, and what the current terms take for granted, come
// from read ports in domain terms; this handler reads what the screen shows and
// shapes the output.
@Injectable()
export class GetSimulationWorkspaceQueryHandler
  implements
    QueryHandler<GetSimulationWorkspaceQuery, GetSimulationWorkspaceOutput>
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly validities: SimulationResultValidityReader,
    private readonly assumptions: SimulationAssumptionsReader,
  ) {}

  async execute({
    ownerId,
    simulationId,
  }: GetSimulationWorkspaceQuery): Promise<
    Result<GetSimulationWorkspaceOutput, AppError>
  > {
    const [validities, assumptionsById] = await Promise.all([
      this.validities.findOwned(ownerId, [simulationId]),
      this.assumptions.findOwned(ownerId, [simulationId]),
    ]);
    if (validities.isErr()) return validities;
    if (assumptionsById.isErr()) return assumptionsById;
    const validity = validities.value.get(simulationId);
    const assumptions = assumptionsById.value.get(simulationId);
    if (!validity || !assumptions) {
      return Result.err(new SimulationNotFoundError(simulationId));
    }
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.simulation.findFirst({
          where: { id: simulationId, ownerId, deletedAt: null },
          select: simulationWorkspaceSelect,
        });
        return record
          ? toSimulationWorkspace({
              record,
              validity,
              assumptions,
              today: this.clock.today(),
            })
          : null;
      },
      (cause) => new SimulationWorkspaceQueryError(cause),
    );
    if (result.isErr()) return result;
    // Null when deleted after its validity was read.
    return result.value
      ? Result.ok(result.value)
      : Result.err(new SimulationNotFoundError(simulationId));
  }
}
