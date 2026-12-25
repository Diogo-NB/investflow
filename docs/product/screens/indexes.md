# Telas de Índices

Telas em `/indices`, "Índices" no menu. Mostram, de cada índice, os valores publicados e a previsão do mercado,
somente leitura, e as previsões do usuário para ele, que têm [telas próprias](./index-forecasts.md). As regras estão
em [Valores dos Índices](../index-values.md).

- A lista mostra CDI, SELIC efetiva e IPCA, cada um com sua convenção, o último valor publicado e a data dele, desde
  quando há valores e até quando vai o Focus ("13,65% a.a. em 23/12/2026", "Publicado desde 02/01/2024 · Focus até
  31/12/2031").
- `/indices/CDI` mostra um índice, com "Nova previsão" como ação principal. Um índice desconhecido leva à lista.
  - Os termos dizem o período dos valores publicados, até quando vai a previsão do mercado e a data da pesquisa ("Até
    31/12/2031, pelo Focus de 18/12/2026", ou "Ainda não há") e o valor que vale depois dela (no IPCA, também em um
    ano: "0,32% no mês em diante, ou 3,91% ao ano").
  - "Minhas previsões" vem logo depois dos termos (ver [Telas de Previsões](./index-forecasts.md)).
  - "Valores por período" tem um gráfico (em degraus no CDI e na SELIC, em barras por mês no IPCA) e a tabela dos
    períodos. Nela, a previsão fica depois dos valores publicados, sob o título "Previsão do mercado, pelo Focus de
    18/12/2026". No CDI e na SELIC, a primeira linha dela é a taxa atual até a próxima mudança prevista. Antes da
    primeira pesquisa, só há os publicados.
  - "Simulações com a previsão do mercado" funciona como nas ofertas, com "Ver todas (N)" levando à lista de
    simulações filtrada por essa previsão.
- O gráfico, o mesmo das telas de previsões:
  - A previsão é pontilhada, ou listrada nas barras do IPCA, e sua leitura termina em "(previsão)".
  - No CDI e na SELIC, cada degrau vai até o início do período seguinte. Depois do último, o último valor aparece
    tracejado por um sexto do período anterior (no mínimo 31 dias), com a leitura "após dd/mm/aaaa (valor mantido)".
  - No IPCA, há uma barra por mês, a partir de zero; meses de deflação descem abaixo da linha do zero. Um período de
    vários meses dá o seu valor a cada um deles. Depois do último mês não há barras, porque não há valores: uma linha
    tracejada marca o valor mantido por um sexto dos meses anteriores (no mínimo dois).
  - Uma legenda nomeia os valores publicados, a previsão e o valor mantido.
  - O valor sob o cursor, ou sob o foco do teclado, aparece numa faixa acima do gráfico, nunca sobre o eixo, com as
    datas do período (CDI e SELIC) ou o mês (IPCA).
- Os endereços antigos, em `/curvas`, levam à lista.
