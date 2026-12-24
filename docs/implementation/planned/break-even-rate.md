# Break-even Rate

> **Status: in [Version 2.0.0](./version-2.md), step 7; not started (2026-12-24).** It depends on
> calculating without storing, which needs a domain refactor first, and on the decisions below. Delete
> this file once it ships.

Answer "what percentage of the CDI matches IPCA + 7.4%?": the rate at which one
investment returns the same, net of taxes, as another.

## Why

It is the question behind most comparisons, and it tells the user which offers are worth
looking at. Finding the rate may take many calculations that nobody wants
stored, so [unlisted simulations](./unlisted-simulations.md) do not serve it.

## Condition: no rule gets a second owner

Calculating without storing must reuse every rule and check, never copy one. The calculator is
already pure, but the rules around it are tied to stored simulations:

| Rule                                                          | Today                                                      | Needed                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| Remuneration, maturity day, and redemption each title accepts | private in `Offer.checkTerms()`                            | one `OfferTerms` value object that `Offer` and `InvestmentScenario` use |
| Who can use an offer or a forecast                            | `SimulationPremisesService`, from the id of a stored offer | the same check for terms without an offer                               |
| Ranking and comparable amounts                                | `SimulationComparison`, over stored simulations            | reused as it is, or not needed                                          |
| Shape of a result and its tax explanations                    | written from database rows                                 | one mapping for both                                                    |

`InvestmentScenario` does not check the first row. Built without an `Offer`, a Tesouro
bond that pays 110% of the CDI would be calculated instead of refused. Nothing does that
today, since every scenario comes from an offer. `OfferTerms` would close this gap and is worth
doing on its own.

## Decisions needed first

- What "the same" compares. Recommended: the net annual return, which already ranks
  comparisons.
- Whether both investments must share their dates.
- How the rate is found, its precision, and the limit of work per request, since it
  would be calculated inside the request.
- What to answer when no rate matches.

## Done when

The assistant and the web app answer a break-even rate, a simulation created with that rate returns
the same as the other one, no rule is duplicated, and this file is deleted.
