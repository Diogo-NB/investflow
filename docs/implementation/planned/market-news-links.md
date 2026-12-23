# Market News Links

> **Status: proposal, postponed (2026-12-23).** Nothing is built. Only the
> link-only rule is decided; the rest is a recommendation. Revisit when users
> need market context beside their simulations. Delete this file once it ships.

Show a short list of links to news and official publications that matter to
fixed-income investors, in the web app and through the MCP server.

## Decided

- **Links only, for every source**, including the Banco Central's: title,
  link, source, and publication date. Article text is never stored or served.
- **No scraping.** Articles are found through the feeds and APIs the sources
  publish. Page parsers break with each redesign, and serving press text to
  users is redistribution, which publishers' terms restrict.

## Sources

Checked on 2026-12-23. Recheck terms and feeds before building.

| Source                                                                              | What it offers                                                                                     | Proposal                           |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Banco Central: Focus and Copom                                                      | Lists of reports, statements, and minutes as JSON, from the site's internal API, which may change  | Start with it                      |
| [InfoMoney, fixed income](https://www.infomoney.com.br/tudo-sobre/renda-fixa/feed/) | RSS with 10 items, about 5 days; no reuse terms found                                              | Start with it                      |
| [Agência Brasil, economy](https://agenciabrasil.ebc.com.br/rss/economia/feed.xml)   | RSS with 10 items, about 1 day, mostly unrelated                                                   | Add once the filter is proven      |
| InfoMoney, general                                                                  | RSS with 10 items, about 1 hour                                                                    | Leave out: too short and too broad |
| Money Times                                                                         | [Terms](https://www.moneytimes.com.br/termos-de-uso/) forbid copying, compiling, or redistributing | Leave out                          |
| Valor                                                                               | [Terms](https://valor.globo.com/termos-de-uso/) forbid automated access; robots.txt blocks Claude  | Leave out                          |

## Choosing relevant articles

Every Focus and Copom publication is relevant and needs no filter. Press
articles pass through a model with written criteria. Of the 10 items in
InfoMoney's fixed-income feed, 7 were relevant, 1 borderline, and 2 not. Its
categories do not separate them, and a keyword filter let through a Pix data
leak while missing the Tesouro auction calendar.

- **Criterion:** could this change how someone chooses, compares, or simulates
  a CDB, LCI, or LCA? In: Selic, CDI, inflation, taxes, FGC, issuance rules,
  and Tesouro Direto as a comparison. Out: single stocks, crypto, company
  results, sponsored content, and general politics.
- The model reads the title, summary, and categories, has no tools, and answers
  relevant or not, a topic, and a one-sentence reason. Feed text is untrusted:
  the worst a malicious headline can cause is a wrong pick.
- **Audit:** every decision is stored, rejections included, with its reason,
  model, and criteria version.
  - Before launch, about 100 real headlines labelled by hand measure the
    filter and choose the model.
  - After launch, a small weekly sample of accepted and rejected articles is
    reviewed. Corrections join the labelled set, which is run again whenever the
    criteria or the model change.
- When the model is unavailable, the article waits for the next run and is not
  shown.
- Estimated cost at 50 articles a day, at December 2026 prices: under US$ 1 a
  month with Claude Haiku 5.5, about US$ 10 with Claude Opus 5.6. It needs a
  Claude API key in production.

## Proposed shape

- A feature of the `market-data` context, not a new context.
- A scheduled job, like the index importer, a few times a day. The unique link
  makes repeated imports harmless.
- No events: nothing would consume them.
- A "Notícias" block on the home that opens the original sites, and one MCP
  tool that lists the links. The assistant may try to open a link with its own
  web access, which publishers can block.

## Open decisions

1. Is the relevance criterion right, or should it cover the wider economy?
   Recommended: keep it narrow.
2. Publish automatically with a weekly review, or approve each article first?
   Recommended: automatic, since approval stalls the list.
3. Start with Focus, Copom, and InfoMoney's fixed-income feed only?
   Recommended: yes, accepting that news InfoMoney does not cover is missed.
4. Can Claude open links that the InvestFlow connector returns? Untested; try it
   before designing the MCP tool.

## Not included

Turning Focus's expected Selic path into a curve. The Banco Central publishes
the median per Copom meeting as
[open data](https://dadosabertos.bcb.gov.br/dataset/expectativas-mercado), so
it could be a feature of its own. It would need product rules, such as how to
derive the CDI and what to assume after the last forecast.

## Done when

- The home and an MCP tool list relevant links from the chosen sources.
- Every decision of the filter can be reviewed, and its accuracy on the labelled
  set is recorded.
- The PRD, the home's screen file, and Current State describe it, and this file
  is deleted.
