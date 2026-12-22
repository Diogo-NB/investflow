import { EAppErrorCode } from '@investflow/shared-domain';
import {
  investmentPlanFixture,
  OTHER_OWNER,
  OWNER,
} from '../shared/investment-plan-fixture';
import { CreateInvestmentPlanCommand } from './create-investment-plan.command';
import { CreateInvestmentPlanUseCase } from './create-investment-plan.use-case';

function setup() {
  const fixture = investmentPlanFixture(vi.fn);
  return {
    ...fixture,
    useCase: new CreateInvestmentPlanUseCase(
      fixture.planRepository,
      fixture.simulationRepository,
    ),
  };
}

describe('CreateInvestmentPlanUseCase', () => {
  it('saves an empty plan for the owner', async () => {
    const { useCase, planRepository } = setup();

    const result = await useCase.execute(
      CreateInvestmentPlanCommand.fromRequest(OWNER, {
        name: 'Reserva',
        description: 'Curto prazo',
      }),
    );

    const [plan] = vi.mocked(planRepository.save).mock.calls[0];
    expect(result.value).toEqual({ investmentPlanId: plan.id });
    expect(plan.ownerId).toBe(OWNER);
    expect(plan.description).toBe('Curto prazo');
    expect(plan.simulationIds).toEqual([]);
  });

  it("saves the plan with the owner's simulations", async () => {
    const { useCase, planRepository, givenSimulations } = setup();
    givenSimulations(OWNER, 'a', 'b');

    const result = await useCase.execute(
      CreateInvestmentPlanCommand.fromRequest(OWNER, {
        name: 'Reserva',
        simulationIds: ['a', 'b'],
      }),
    );

    const [plan] = vi.mocked(planRepository.save).mock.calls[0];
    expect(result.isOk()).toBe(true);
    expect(plan.simulationIds).toEqual(['a', 'b']);
    expect(plan.revision).toBe(1);
  });

  it("saves nothing when a simulation is not the owner's", async () => {
    const { useCase, planRepository, givenSimulations } = setup();
    givenSimulations(OWNER, 'a');
    givenSimulations(OTHER_OWNER, 'b');

    const result = await useCase.execute(
      CreateInvestmentPlanCommand.fromRequest(OWNER, {
        name: 'Reserva',
        simulationIds: ['a', 'b'],
      }),
    );

    expect(result.error.code).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);
    expect(planRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a plan without a name', async () => {
    const { useCase, planRepository } = setup();

    const result = await useCase.execute(
      CreateInvestmentPlanCommand.fromRequest(OWNER, { name: ' ' }),
    );

    expect(result.error.code).toBe(EAppErrorCode.INVESTMENT_PLAN_INVALID);
    expect(planRepository.save).not.toHaveBeenCalled();
  });
});
