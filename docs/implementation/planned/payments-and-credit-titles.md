# Payments Before Maturity and Credit Titles

> **Status: pending, not started.** Left out of the index plus spread and Tesouro
> Direto work (2026-12-23) to ship those first; the bonds without semiannual interest
> have shipped since. Delete this file once it ships.

Simulations pay everything at maturity. This adds investments that pay interest
or principal earlier, and the titles that need it.

## Titles, by importance to an individual investor

Holders and balances are from B3's
[June 2026 report](https://content.b3.com.br/wp-content/uploads/2026/08/Uma-analise-da-evolucao-dos-investidores-na-B3-_1_.pdf);
sales are from the Treasury's
[June 2026 balance](https://cdn.tesouro.gov.br/sistemas-internos/apex/producao/sistemas/thot/arquivos/publicacoes/55174_1725700/Balan%C3%A7o%20TD%20-%20Junho%202026.pdf).

| Title                               | Evidence                                            | Needs payments                |
| ----------------------------------- | --------------------------------------------------- | ----------------------------- |
| Tesouro Reserva                     | 14.2% of Tesouro Direto sales, launched in May 2026 | no                            |
| CRA                                 | 641.7 thousand investors, R$ 134.5 billion          | yes                           |
| CRI                                 | 508.6 thousand investors, R$ 113.2 billion          | yes                           |
| Debentures, common and incentivised | with CRI, CRA and similar, 954 thousand investors   | yes                           |
| Tesouro Renda+ and Educa+           | 4.6% and 2.0% of sales                              | yes                           |
| Tesouro with semiannual interest    | 3.5% (IPCA+) and 1.3% (Prefixado) of sales          | yes                           |
| RDB, LC, LF, LIG, LCD               | no separate figure found                            | RDB and LC no; the others may |

Importance and cost disagree twice. Tesouro Reserva already sells a lot and
costs least, a new title rule. CRI, CRA and debentures come next but need everything
under "What it needs", while RDB and LC are nearly free and matter little,
because an RDB is simulated today as a CDB.

## What it needs

- **Schedule in the offer:** interest at maturity or every 1, 3, 6 or 12
  months; principal at maturity or in equal instalments from a date. Irregular
  instalments, which real CRIs use, are a later decision.
- **Projection:** a list of payments, each with interest, principal, taxes and
  net amount. The balance falls on each payment.
- **Tax on each payment**
  ([IN RFB 1.585/2015, art. 46, §§ 4 to 6](https://www.normaslegais.com.br/legislacao/instrucao-normativa-1585-2015.htm)):
  the rate follows the days since the purchase; only the part earned since the
  purchase or the previous payment is taxed; an untaxed part of the first
  payment lowers the purchase cost used at maturity.
- **Return:** the internal rate of return over the net payments, on 252
  business days. It equals today's rate with a single payment. Money received
  early is not reinvested.
- **Comparison and plans:** amounts in reais compare only between simulations
  with one payment; the maturity schedule counts each payment in its month.

## Terms with one owner

Giving an offer's terms (title, maturity, and remuneration) one owner, an `OfferTerms` value object, was designed on
2026-12-24 and postponed until a payment schedule is added, because until then no user benefits. The branch
`refactor/offer-terms` holds its first commit.

## Rules by title

| Title                            | Income tax                          | Limits found                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CRI                              | exempt until 2026, 5% from 2027     | monthly price index only from 36 months ([B3 booklet](https://www.b3.com.br:443/data/files/55/25/50/0E/7794F6109A4874F6AC094EA8/Caderno%20de%20Formulas%20-%20CRI%20e%20CCI.pdf))                                                                                                                                             |
| CRA                              | exempt until 2026, 5% from 2027     | minimum term to confirm                                                                                                                                                                                                                                                                                                       |
| Common debenture                 | regressive, like a CDB              | [B3 booklet](https://www.b3.com.br/data/files/F6/26/EA/D2/F051F610AF4EF0F6AC094EA8/Caderno%20de%20Formulas%20-%20Debentures%20Cetip%2021.pdf)                                                                                                                                                                                 |
| Incentivised debenture           | exempt, reported as kept after 2026 | fixed or price index only, average term over 4 years, interest at least 180 days apart (Lei 12.431/2011, art. 1; from secondary sources)                                                                                                                                                                                      |
| LIG                              | exempt until 2026, 5% from 2027     | average term of 24 months; monthly price index from 36 ([CMN 4.598](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o&numero=4598))                                                                                                                                                       |
| LCD                              | exempt, reported as kept after 2026 | 12 months; interest at least 180 days apart ([CMN 5.169](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=5169))                                                                                                                                                            |
| LF                               | regressive                          | 24 months, R$ 50,000 minimum, interest at least 180 days apart ([CMN 5.007](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=5007))                                                                                                                                         |
| RDB, LC                          | regressive                          | same formulas as a CDB                                                                                                                                                                                                                                                                                                        |
| Tesouro with semiannual interest | regressive                          | coupons of 6% (IPCA+) and 10% (Prefixado) a year on the nominal value; the first one is paid in full whatever the purchase date, so the price is needed                                                                                                                                                                       |
| Tesouro Renda+, Educa+           | regressive                          | 240 and 60 monthly instalments; no custody fee when held to the end and receiving up to 6 and 4 minimum wages a month ([B3 circular 014/2024](https://b3.com.br/data/files/CC/A7/6E/11/CC543910B371F339AC094EA8/OC%20014-2024-VPC%20Pol%C3%ADtica%20de%20tarifa%C3%A7%C3%A3o%20do%20Tesouro%20Direto_cobranca_semestral.pdf)) |
| Tesouro Reserva                  | regressive                          | 100% of the Selic, bought and redeemed at par ([Decreto 12.814/2026, art. 5](https://www2.camara.leg.br/legin/fed/decret/2026/decreto-12814-9-janeiro-2026-798653-publicacaooriginal-177754-pe.html)); custody rule to confirm                                                                                                |

## Decided

- IGP-M is not supported (2026-12-23), so older CRIs are out.
- Left out: poupança (its own engine: TR, the target Selic and monthly
  credits), notas comerciais, CDCA and CPR-F (rare for individuals), COE, FIDC
  and funds (no fixed-income terms), and infrastructure debentures as a title
  of their own (the benefit is the issuer's).

## Decisions needed first

- The official text of Lei 15.588/2026 for CRI, CRA, LIG, LCD and incentivised
  debentures. The exemptions above come from press analyses.
- Whether equal instalments are enough for the first version.
- Whether Tesouro Reserva ships on its own, before the rest (recommended).

## Done when

The chosen titles calculate with their payments and taxes, against official
figures, on the web and through the assistant, and this file is deleted.
