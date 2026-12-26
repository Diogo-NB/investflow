import { CreateSimulationCommand } from '../create/create-simulation.command';
import {
  EditSimulationCommandInput,
  SimulationIdCommandInput,
} from '../shared/simulation-command-input.type';

export class EditSimulationCommand {
  private constructor(
    private readonly props: {
      readonly simulationId: string;
      readonly revision: number;
      readonly simulation: CreateSimulationCommand;
    },
  ) {}

  get simulationId() {
    return this.props.simulationId;
  }
  get revision() {
    return this.props.revision;
  }
  get ownerId() {
    return this.props.simulation.ownerId;
  }
  get termsSource() {
    return this.props.simulation.termsSource;
  }
  get investment() {
    return this.props.simulation.investment;
  }

  static fromRequest(
    ownerId: string,
    params: SimulationIdCommandInput,
    request: EditSimulationCommandInput,
  ): EditSimulationCommand {
    return new EditSimulationCommand({
      simulationId: params.simulationId,
      revision: request.revision,
      simulation: CreateSimulationCommand.fromRequest(ownerId, request),
    });
  }
}
