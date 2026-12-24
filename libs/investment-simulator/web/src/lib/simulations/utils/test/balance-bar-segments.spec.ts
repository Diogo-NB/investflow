import { balanceBarSegments } from '../balance-bar-segments';

describe('balanceBarSegments', () => {
  it('stacks the earnings over the amount invested', () => {
    expect(balanceBarSegments('10450.25', '450.25')).toEqual({
      invested: 10000,
      earnings: 450.25,
    });
  });

  it('ends a bar with a loss at the gross balance', () => {
    expect(balanceBarSegments('9968.5', '-31.5')).toEqual({
      invested: 9968.5,
      earnings: 0,
    });
  });
});
