# Valores dos Índices

## Objetivo e Status

Esta especificação reúne o contexto de negócio dos valores de CDI, SELIC e IPCA usados pelo
[Simulador de Investimentos em Renda Fixa](./investment-simulator-prd.md): os publicados pelo
Banco Central e os esperados depois deles. Descreve significado, escolhas do usuário, regras,
exemplos e pendências de produto. Não define classes, APIs, tabelas, serviços ou estrutura de código.

As decisões confirmadas aqui refinam o PRD. Recomendações e pendências estão
identificadas separadamente e não devem ser tratadas como requisitos aprovados.
As referências de mercado fundamentam os cálculos; elas não tornam todas as
modalidades de títulos citadas parte do escopo do produto.

## Problema de Negócio

Uma simulação de investimento precisa dos valores do índice em cada data para calcular
seu rendimento durante o tempo. Um único CDI ou IPCA informado para todo o prazo não representa
mudanças de cenário nem permite comparar diferentes expectativas para o mesmo investimento.

Esses valores têm duas partes:

- **O que já aconteceu**, publicado pelo Banco Central. É um fato, igual para todos, e o sistema o
  mantém atualizado.
- **O que se espera depois**, uma [previsão](#previsão). A do mercado vem da pesquisa Focus; quem
  espera algo diferente, como um cenário otimista ou pessimista, escreve a sua.

As simulações acompanham as mudanças das duas partes. O produto também precisa reconhecer quando
faltam valores para o período necessário, em vez de produzir silenciosamente um resultado incompleto.

## Uso Pretendido

O usuário:

1. Seleciona uma oferta.
2. Informa a data de aplicação, que pode estar no passado.
3. Informa o valor inicial.
4. Quando a remuneração depende de um índice, fica com a previsão do mercado ou
   escolhe uma sua.
5. Salva a simulação e acompanha seu resultado, calculado de forma assíncrona,
   com os valores de cada mês.

Quando a previsão muda, a simulação é recalculada e o resultado passa a refletir os novos valores.

O horizonte deste recorte termina no vencimento da oferta. Resgate antecipado
e recebimentos antes do vencimento estão fora deste escopo, mesmo quando a
oferta possui liquidez diária.

O investimento prefixado não depende de um índice: sua taxa vem da oferta, e a simulação não tem previsão.
Uma simulação só aceita uma previsão do índice que a oferta paga; a SELIC não substitui o CDI.

## Vocabulário

| Conceito            | Significado no simulador                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| Índice              | Referencial econômico identificado: CDI, SELIC efetiva ou IPCA.                                      |
| Valores publicados  | O que o Banco Central divulgou de um índice, desde a primeira data que o sistema guarda.             |
| Convenção           | Significado dos valores: unidade, periodicidade e base de capitalização, quando aplicável.           |
| Competência         | Período econômico medido por um índice, como um mês de inflação.                                     |
| Cobertura           | Disponibilidade dos valores necessários para um cálculo específico.                                  |
| Previsão            | O que se espera de um índice depois do último valor publicado, como mudanças previstas.              |
| Previsão do mercado | A que segue a pesquisa Focus. O sistema mantém uma por índice, somente leitura.                      |
| Previsão do usuário | A que um usuário escreve, privada. Nas telas, "Minha previsão".                                      |
| Mudança prevista    | A data em que um valor esperado começa a valer, e o valor.                                           |
| Valor mantido       | O último valor de uma previsão, que vale em diante.                                                  |
| Revisão             | Número da previsão incrementado a cada alteração salva.                                              |
| Revisão dos valores | Número da previsão incrementado quando muda algum valor que ela faz as simulações usarem.            |
| Oferta              | Título, emissor, remuneração, taxa, vencimento e liquidez de um investimento.                        |
| Simulação           | Hipótese de investir um valor em uma data sob uma oferta e, se indexada, com uma previsão do índice. |
| Resultado           | Cálculo atual da simulação, com as revisões das premissas que usou.                                  |
| Rendimento do mês   | Saldo bruto no fim do mês menos o do mês anterior ou, no primeiro, o valor aplicado.                 |

## Decisões Confirmadas

| Decisão               | Regra                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| O passado é publicado | Até o último valor publicado, vale sempre o do Banco Central. O usuário não o informa nem o altera (decisão 2026-12-25). |
| Previsão              | Um só conceito, do mercado ou do usuário, com a mesma regra de leitura (decisão 2026-12-24).                             |
| Previsão do usuário   | O usuário informa só o que espera; os valores publicados vêm do sistema (decisão 2026-12-24).                            |
| Valores do mercado    | Sem outra escolha, uma simulação indexada usa a previsão do mercado do seu índice (decisão 2026-12-24).                  |
| Valor mantido         | O valor da última mudança prevista vale em diante, sempre identificado.                                                  |
| Ausência de valores   | A falta de um valor necessário impede o cálculo.                                                                         |
| Convenções            | CDI e SELIC efetiva em taxa anual base 252; IPCA em variação mensal.                                                     |
| Valores               | Juros não negativos; inflação maior que −100%; zero é permitido.                                                         |
| Resultado por mês     | O cálculo passa por todos os dias úteis e fornece rendimento e acumulação brutos de cada mês.                            |
| Tributos              | IOF e IR são apurados e apresentados somente no resumo do vencimento.                                                    |
| Horizonte atual       | O cálculo não considera saída ou recebimento antecipado.                                                                 |

## Valores Publicados

O sistema mantém os valores de cada índice, visíveis para todos e somente leitura.

| Índice        | Publicado desde | Cada valor vale para                              |
| ------------- | --------------- | ------------------------------------------------- |
| CDI           | 02/01/2024      | Um dia útil, divulgado no dia útil seguinte       |
| SELIC efetiva | 02/01/2024      | Um dia útil, divulgado no dia útil seguinte       |
| IPCA          | 01/2023         | Um mês, divulgado por volta do dia 10 do seguinte |

O IPCA começa um ano antes porque os contratos aplicam a inflação de meses anteriores à data
da aplicação.

- Um processo automático importa os novos valores em uma frequência definida. Dias seguidos com o
  mesmo valor aparecem como um único período, com início e fim inclusivos.
- Não há lacunas: todo dia útil (ou mês, no IPCA) entre o primeiro valor e o último tem um. Se a
  importação encontra um valor que pularia um deles, espera pelo que falta. Fins de semana e feriados
  sem valor não são lacunas, pois a capitalização por dias úteis não os lê.
- Um valor publicado nunca é alterado pelo usuário, e quem espera outra coisa para o futuro escreve
  uma [previsão](#previsão), que continua recebendo os valores publicados.

O valor de uma taxa de juros é anual: 12% em outubro não é um rendimento de 12% durante outubro.
O do IPCA é a variação do mês inteiro: não é aplicado integralmente em cada dia, e a competência
não determina, sozinha, as datas em que aquela inflação corrige uma aplicação. Suportar variações
diárias de inflação exigiria uma decisão de negócio sobre o índice e sua convenção.

### Fonte do IPCA

Decisão de 2026-12-23. O sistema usa a variação mensal do IPCA (série 433), com
duas casas decimais. Os títulos são corrigidos pelo número-índice do
[IBGE](https://sidra.ibge.gov.br/tabela/1737), do qual essa variação é o
arredondamento. A diferença não justifica outra fonte: acumular as variações
de janeiro de 2016 a novembro de 2026 difere do número-índice em 0,0004%, e desde
agosto de 1994, em 0,002%. O IBGE não revisa o IPCA publicado, então um valor
guardado não muda.

### Dias Sem Valor Publicado (Decisão Provisória)

O calendário do produto não inclui fechamentos exclusivos da B3 nem
alterações extraordinárias (ver o PRD). Nesses dias, ele exige uma taxa que o
Banco Central não publica. Provisoriamente, a importação repete o valor do dia
útil anterior nesses dias, para que não haja lacunas. A decisão
pode ser revista (ver [Pendências de Produto](#pendências-de-produto)).

## Convenções

A convenção diz como ler os valores de um índice. Cada índice tem uma só, igual para os
valores publicados e para os de qualquer previsão, e o usuário não a escolhe:

| Índice        | Convenção                                      |
| ------------- | ---------------------------------------------- |
| CDI           | Taxa anual efetiva com base de 252 dias úteis. |
| SELIC efetiva | Taxa anual efetiva com base de 252 dias úteis. |
| IPCA          | Variação acumulada por competência mensal.     |

A SELIC efetiva e a meta SELIC são referenciais distintos. O Banco Central
publica a série 11 como SELIC em percentual ao dia e identifica a série 432
como meta SELIC. Uma eventual conversão na entrada precisa preservar esse
significado. [SELIC diária — Banco Central](https://dadosabertos.bcb.gov.br/pt_BR/dataset/11-taxa-de-juros---selic)
e [meta SELIC — Banco Central](https://bcb.gov.br/estatisticas/detalhamentoGrafico/graficoshome/selic).

Usar uma trajetória de meta SELIC para remunerar uma aplicação exigiria uma
regra explícita de transformação. Essa transformação não está definida.

O sistema importa e guarda a meta SELIC (série 432, em percentual ao ano) como
referência, a partir de sua primeira importação em produção, sem histórico
anterior. Nenhuma simulação a usa; o Início
mostra seu último valor (ver [Estrutura do Aplicativo](./screens/app-shell.md)).
O Banco Central publica um valor para cada dia corrido
e antecipa os dias até a próxima decisão do Copom; só são guardados os dias até
a data da importação, pois os seguintes ainda não estão em vigor.

O sistema também importa e guarda a cotação do dólar: a PTAX de venda de
fechamento (série 1), em reais por dólar, publicada nos dias úteis, desde
02/01/2024, como os valores de CDI e SELIC. É um preço, e
não uma taxa: nenhuma simulação a usa. O Início
mostra seu último valor.
[Dólar PTAX — Banco Central](https://dadosabertos.bcb.gov.br/dataset/dolar-americano-usd-todos-os-boletins-diarios)

Assistentes de IA podem consultar o último valor de cada índice guardado e seu
histórico entre duas datas. Um dia sem valor publicado, como um fim de semana,
responde com o último valor anterior, com sua data. No IPCA, a data é o primeiro
dia do mês medido, então um mês ainda não publicado responde com o último
publicado e a data mostra que ele é de outro mês. Datas anteriores à primeira
importação não têm valor.

Valores negativos de inflação precisam ser representáveis. Limites numéricos
e validações respeitam a convenção: CDI e SELIC efetiva admitem taxas iguais
ou superiores a zero; IPCA admite variações maiores que −100%, incluindo
deflação. Os valores são decimais: 12% equivale a 0,12. Valores ausentes são
diferentes de valores explicitamente informados como zero.

## Cobertura e Dados Ausentes

O cálculo determina quais datas ou competências precisa, conforme a oferta e o calendário.

| Situação                               | Consequência                                                |
| -------------------------------------- | ----------------------------------------------------------- |
| Até o último valor publicado           | Usar o valor publicado.                                     |
| Depois do último publicado             | Usar a previsão, identificada como tal.                     |
| Depois da última mudança prevista      | Usar o último valor, identificado como mantido.             |
| Dia não útil excluído da capitalização | Não exigir uma taxa de juros para esse dia.                 |
| Antes do primeiro valor publicado      | Impedir o cálculo e informar o período sem valores.         |
| Valor explicitamente igual a zero      | Interpretar conforme a convenção; não tratar como ausência. |

Só faltam valores antes do primeiro publicado. A simulação passa a "Requer ação", com o período que
falta, e o usuário corrige mudando as datas dela: nem a oferta nem a previsão fornecem o passado. Um
valor que falta nunca é substituído por zero, pelo último conhecido ou por uma interpolação.

Para o IPCA, as competências exigidas podem anteceder a data da aplicação,
conforme a defasagem contratual. Uma busca simples por datas dentro do
período investido não basta para verificar a cobertura de inflação. Com o contrato
padrão, a primeira pode ser a de dois meses antes.

## Previsão

Decisão de 2026-12-24. Uma previsão diz o que se espera de um índice depois do último
valor publicado: mudanças, cada uma com a data em que começa e o valor a partir dela, na
[convenção do índice](#convenções). A do mercado e a do usuário são o mesmo conceito e seguem as mesmas regras.

|                    | Do mercado                                | Do usuário                                      |
| ------------------ | ----------------------------------------- | ----------------------------------------------- |
| Quem a escreve     | O sistema, a partir da pesquisa Focus     | O usuário                                       |
| Quantas            | Uma por índice, que sempre existe         | Quantas quiser, cada uma com um nome            |
| Quem a vê          | Todos, somente leitura                    | Só quem a escreveu                              |
| Quando muda        | A cada nova pesquisa, uma vez por mês     | Quando o usuário a edita; ela não segue o Focus |
| Mudanças previstas | As da pesquisa; nenhuma antes da primeira | De 1 a 120                                      |

O passado de um índice é um fato, igual para todos; o futuro é uma opinião. O usuário escreve só a
opinião. Assim, a previsão dele continua recebendo os valores publicados, e um passado inventado não
faz uma comparação parecer válida.

### Os Valores que um Cálculo Usa

Até o último valor publicado, vale sempre o publicado. Depois dele:

| Índice     | Situação da previsão                         | Valor                                                        |
| ---------- | -------------------------------------------- | ------------------------------------------------------------ |
| CDI, SELIC | Ainda há mudança por vir                     | A taxa publicada até a próxima mudança; depois, cada mudança |
| CDI, SELIC | Todas as mudanças já passaram                | O da última mudança                                          |
| IPCA       | Uma mudança já começou                       | O da que está valendo em cada mês                            |
| IPCA       | Nenhuma começou ainda                        | O último publicado, em cada mês até a primeira               |
| Todos      | Não há mudanças (mercado, antes da pesquisa) | O último publicado                                           |

O valor da última mudança vale em diante. Exemplo, com o CDI publicado até 23/12/2026 a 13,65%:

| Previsão                                     | A partir de 24/12/2026               | A partir de 01/07/2027 |
| -------------------------------------------- | ------------------------------------ | ---------------------: |
| 9% a partir de 01/07/2027                    | 13,65%, a taxa publicada             |                     9% |
| 12% a partir de 01/12/2026, 9% de 01/07/2027 | 13,65%: a mudança para 12% já passou |                     9% |
| 12% a partir de 01/12/2026                   | 12%: é a última mudança              |                    12% |

- **Os fatos vencem.** Um valor publicado substitui o previsto para a sua data,
  mesmo que os dois sejam diferentes.
- **Uma taxa publicada vale até a próxima mudança.** Por isso, enquanto há outra por vir, uma mudança que já passou não tem
  mais efeito. Para esperar outra taxa já nos próximos dias, a mudança precisa começar depois do último dia
  publicado; se nesse dia sair outra taxa, vale a que saiu.
- **No IPCA, um mês não diz nada do seguinte**, então a mudança que está valendo continua depois dele.
- **IPCA que começa depois.** Quando a primeira mudança do usuário começa depois do
  primeiro mês não publicado, os meses entre eles repetem a última variação publicada, uma
  projeção fraca, e o usuário é avisado.
- **O passado não é informado.** Um valor anterior ao primeiro publicado continua
  faltando, e a simulação que precisa dele requer ação.
- Duas mudanças não podem começar na mesma data. No IPCA, cada uma começa no primeiro dia de um mês, e seu
  valor é a variação de cada mês a partir dele. Não há data de fim, então não há lacunas nem sobreposições.
- A previsão é sempre identificada, a do mercado com a data da pesquisa, e nunca se mistura com os valores publicados.

### O Que Recalcula uma Simulação

| Acontecimento                      | Recalcula                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------- |
| O usuário muda o que espera        | As simulações nessa previsão. Renomeá-la não recalcula nenhuma.           |
| Um valor do índice é publicado     | As simulações nas previsões que ele contradiz, do mercado ou de usuários. |
| Uma nova pesquisa Focus é aplicada | As simulações que seguem o mercado.                                       |

Um valor publicado contradiz uma previsão de CDI ou SELIC quando não é a taxa que ela supunha
para o dia, quando uma mudança que ela previa até ali não aconteceu, ou quando ela não tem mais mudanças e a última taxa
não é a publicada. No IPCA, quando a variação do mês não é a prevista, o que acontece em quase todos os meses. Um dia que sai como
esperado, inclusive uma decisão do Copom igual à prevista, não muda nenhum resultado.

Um resultado está atualizado enquanto os valores da previsão não mudam. Quando mudam, todas as simulações nela são
recalculadas, inclusive as que já venceram, que chegam aos mesmos números. Nos primeiros instantes depois de uma publicação
que contradiz a previsão, os resultados ainda aparecem como atualizados.

### Visibilidade, Edição e Exclusão

- A previsão do usuário é privada. A de outro usuário é tratada como inexistente. A do mercado é
  de todos, e nenhum usuário a altera.
- O índice não muda depois da criação. Nome e mudanças são editáveis, e só as mudanças recalculam.
- Antes de salvar uma edição das mudanças, a interface informa quantas simulações do usuário serão
  recalculadas.
- Resultados passados não são reproduzíveis: o produto não preserva os valores anteriores de uma
  previsão editada nem os resultados calculados com eles.
- Uma previsão em uso não pode ser excluída: o usuário vê quantas simulações a usam,
  escolhe outra nelas ou as exclui, e então a exclui. A exclusão é definitiva para o usuário.

### Curvas Convertidas

Decisão de 2026-12-25. Até a versão 1.2.0, o usuário escrevia curvas, que misturavam o passado com o
que ele esperava. Cada uma virou uma previsão com o mesmo nome, e as simulações dela a acompanharam:

- Ficam o valor que valia no último dia publicado e as mudanças posteriores. Quando todas as posteriores repetem
  esse valor, só ele fica.
- O passado escrito pelo usuário dá lugar ao publicado, e a descrição deixa de existir.
- Uma simulação que dependia de um passado anterior ao publicado passa a "Requer ação".
- Uma curva com mais de 120 mudanças as mantém. Renomeá-la é possível; para mudar os valores, é
  preciso reduzi-las a 120.

### De Onde Vem a Previsão do Mercado

Decisão de 2026-12-23 para o IPCA e de 2026-12-24 para o CDI e a SELIC. Ela segue as medianas
da pesquisa Focus, do Banco Central, atualizada uma vez por mês: as medianas mudam com
frequência, e cada atualização recalcula as simulações no mercado. Uma pesquisa mais antiga que a atual é ignorada.

#### IPCA

Manter a última variação por todo o prazo é uma projeção fraca: 0,36% equivale a
4,4% ao ano, e a deflação de −0,32% de agosto de 2026 equivaleria a −3,8% ao ano.

| Meses                                        | Variação prevista                                                   |
| -------------------------------------------- | ------------------------------------------------------------------- |
| Com mediana mensal na pesquisa (cerca de 25) | A mediana do mês.                                                   |
| Seguintes, em ano com mediana anual          | A mediana do ano em variações mensais iguais: (1 + ano)^(1/12) − 1. |
| Depois do último ano pesquisado              | A última, mantida.                                                  |

- As medianas mensais costumam terminar no meio de um ano. Os outros meses desse
  ano usam a taxa mensal equivalente do ano, sem forçar o total do ano a coincidir
  com a mediana anual, o que distorceria os meses restantes.
- A variação mensal calculada de um ano é arredondada em quatro casas do
  percentual, a precisão mostrada nas telas. O efeito é menor que 0,001 ponto
  percentual ao ano.
- A atualização é feita depois da divulgação do IPCA do mês.

#### CDI e SELIC

Manter a última taxa por todo o prazo favorecia esses títulos nas comparações: em
dezembro de 2026, o mercado esperava a meta SELIC em 13,75% até meados de 2027 e
em 10% no fim de 2030.

| Datas                                                      | Taxa prevista                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Das reuniões do Copom na pesquisa (16, cerca de dois anos) | A mediana da meta em cada reunião, menos 0,10 ponto.                              |
| Seguintes, até o último ano pesquisado                     | Degraus iguais até a mediana do fim de cada ano, um por reunião que falta no ano. |
| Depois do último ano pesquisado                            | A última taxa, mantida.                                                           |

- **0,10 ponto abaixo da meta.** A pesquisa pergunta pela meta SELIC, não pelo CDI
  nem pela SELIC efetiva. As duas ficaram exatamente 0,10 ponto abaixo dela em
  todos os dias úteis desde 01/10/2018 (CDI) e 30/04/2015 (SELIC). A taxa prevista
  nunca é negativa.
- **O CDI segue a SELIC.** Quando a previsão da SELIC recebe uma nova pesquisa, a do CDI
  recebe a mesma logo depois.
- **Vigência.** A decisão de uma reunião vale a partir do primeiro dia útil depois
  dela. A data de uma reunião ainda não anunciada é estimada: a mesma reunião do ano
  anterior, 52 semanas depois.
- **Degraus.** O Copom faz 8 reuniões por ano, então um ano inteiro tem 8 degraus,
  com cerca de 45 dias cada; quando a pesquisa termina no meio de um ano, ele tem um
  por reunião que falta. O último acontece na última reunião do ano. São espaçados
  por igual, não nas datas das reuniões.
- **Uma surpresa do Copom** muda os valores uma vez: a taxa nova vale até a mudança prevista seguinte, e a
  próxima pesquisa atualiza o restante.

## Relação com os Cálculos

### CDI: Percentual Aplicado à Taxa Diária

A metodologia da B3 converte o DI anual para uma taxa diária equivalente,
aplica o percentual contratado a essa taxa e acumula os fatores diários.
[Metodologia de cálculo acumulado do DI — B3](https://www.b3.com.br/pt_br/market-data-e-indices/indices/indices-de-segmentos-e-setoriais/di/metodologia-de-calcudo-acumulado-de-di/).

Com valores decimais, 12% equivale a 0,12 e 105% do CDI equivale a 1,05:

```text
taxa_diaria_CDI = (1 + CDI_anual) ^ (1 / 252) - 1
fator_diario_aplicacao = 1 + taxa_diaria_CDI * percentual_contratado
saldo_bruto = saldo_bruto_anterior * fator_diario_aplicacao
```

Os valores do índice fornecem o CDI anual de referência. O percentual contratado pertence
à oferta. Multiplicar primeiro o CDI anual pelo percentual contratado não
representa essa metodologia. O PRD usa a fórmula diária descrita aqui.

### Data da Taxa e Data do Saldo

A B3 usa taxas da data inicial inclusive até a final exclusive. Já o PRD
define contagem excluindo a data inicial e incluindo a final. É necessário
conciliar a data de referência da taxa com a data do saldo apresentado.
[Metodologia de cálculo acumulado do DI — B3](https://www.b3.com.br/pt_br/market-data-e-indices/indices/indices-de-segmentos-e-setoriais/di/metodologia-de-calcudo-acumulado-de-di/).

A regra confirmada trata a taxa de um dia útil como a remuneração até o próximo
dia útil e apresenta o saldo correspondente na data final desse período.
A aplicação e o vencimento devem ser úteis para executar o cálculo; não há
ajuste automático. Uma simulação com datas não úteis é rejeitada ao ser
salva; uma oferta editada para um vencimento não útil leva as
simulações que a usam a "Requer ação".

O cálculo de percentual da SELIC efetiva usa a mesma convenção temporal e a
mesma aplicação do percentual sobre a taxa diária equivalente. Usa os valores
da SELIC efetiva em taxa anual base 252, sem substituição por CDI ou meta SELIC.

Para taxas variáveis, manter a quantidade de dias não garante o mesmo
resultado se as datas das taxas utilizadas forem deslocadas. A regra de
cobertura deve usar as datas efetivamente requeridas pelo cálculo.

### IPCA: Atualização e Parcela Fixa

O caderno de fórmulas da B3 para CDBs contempla correção mensal ou anual,
aniversários, proporcionalização e correção defasada conforme o instrumento.
Os juros fixos incidem sobre o valor nominal atualizado pela inflação.
[Caderno de fórmulas de CDBs — B3, seções 2 e 5](https://b3.com.br/data/files/2C/84/37/A0/A394F6109A4874F6AC094EA8/Caderno%20de%20Formulas%20-%20CDBs-DIs-DPGE-LAM-LC-LF-LFS-LFSC-LFSN-IECI-RDB.pdf).

A composição conceitual é multiplicativa:

```text
montante_bruto = principal * fator_IPCA * fator_juros_fixos
```

A ANBIMA descreve, para debêntures indexadas ao IPCA, proporcionalização
geométrica pela razão entre dias úteis decorridos e dias úteis entre
aniversários. Quando o índice fechado está indisponível, há tratamento com
projeções. Essa referência não define uma regra universal para CDBs.
[Guia de metodologias ANBIMA, páginas 45–46](https://www.anbima.com.br/data/files/41/33/64/17/5EAB77103EDB69776B2BA2A8/Guia%20de%20metodologias%20ANBIMA%20de%20Precificacao_161120.pdf).

Distribuir uma variação pelos dias úteis do mês civil não reproduz um contrato
real. O cálculo usa os períodos entre aniversários do contrato padrão da B3, descrito
em [IPCA Mais Taxa](./investment-simulator-prd.md#ipca-mais-taxa) no PRD. As
responsabilidades se dividem assim:

| Responsabilidade dos valores do índice      | Responsabilidade da oferta                   |
| ------------------------------------------- | -------------------------------------------- |
| Valores por competência e convenção.        | Periodicidade da atualização.                |
| Data do último valor publicado.             | Datas de aniversário ou referência.          |
| Cobertura das competências solicitadas.     | Defasagem e critérios de proporcionalização. |
| O que se espera depois do último publicado. | Parcela fixa da remuneração e sua base.      |

### Precisão e Calendário

Mantêm-se as regras de precisão e o calendário descritos no PRD. Os valores de um
índice não definem feriados nem mudam o calendário.

As metodologias da B3 possuem truncamentos e arredondamentos próprios.
Reproduzir seus valores exatamente exigiria adotar essas regras, enquanto o
PRD mantém precisão sem arredondamento de negócio. Essa diferença deve ser
considerada na comparação com resultados externos.
[Metodologia de cálculo acumulado do DI — B3](https://www.b3.com.br/pt_br/market-data-e-indices/indices/indices-de-segmentos-e-setoriais/di/metodologia-de-calcudo-acumulado-de-di/).

## Resultados Esperados

A trajetória de saldo bruto é calculada sem descontar tributos durante a
capitalização. O cálculo passa por todos os dias úteis; o resultado guarda e mostra
cada mês (decisão de 2026-12-23), com:

- dias úteis;
- rendimento bruto do mês;
- rendimento bruto acumulado desde a aplicação;
- montante bruto no último dia útil.

Mostrar o valor do índice e o fator aplicado em cada linha é uma recomendação
para explicar o cálculo, não um requisito de apresentação já aprovado.

O resumo no vencimento contém valor inicial, montante bruto, rendimento bruto,
IOF, IR, total de impostos e montante líquido. As regras tributárias e a ordem
IOF antes de IR são as do PRD. Não há desconto ou coluna de imposto em cada
mês neste escopo.

O rendimento de um mês é a diferença entre saldos brutos consecutivos. O
rendimento bruto acumulado é o montante bruto menos o principal. O resumo
líquido não altera retroativamente a trajetória de capitalização.

O vencimento deve ocorrer em dia útil. O saldo do último
mês é o bruto no vencimento; o resumo desconta os tributos. A taxa do vencimento
não é necessária, pois o último intervalo usa a taxa do dia útil anterior.

## Fluxo de Negócio do Cálculo

1. Identificar a oferta, o investimento e a previsão escolhidos, com
   suas revisões atuais.
2. Verificar se a previsão é do índice que a oferta paga.
3. Determinar as datas ou competências exigidas até o vencimento.
4. Verificar toda a cobertura; se faltar algum valor, impedir o cálculo e
   registrar o motivo com os períodos descobertos.
5. Calcular a trajetória bruta por todos os dias úteis e o resultado de cada mês.
6. Apurar os tributos e o montante líquido no vencimento.
7. Substituir o resultado atual, registrando as revisões da oferta e dos
   valores da previsão usadas e a versão da metodologia, somente se essas entradas não
   forem mais antigas que as do resultado registrado.

Uma previsão de outro índice e a falta de valores são motivos distintos para impedir o cálculo, e o
usuário vê qual precisa corrigir. Um cálculo nunca troca silenciosamente a previsão escolhida por outra.

## Pendências de Produto

| Pendência                | O que precisa ser decidido                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Dias sem valor publicado | Rever a repetição provisória do valor anterior nos dias úteis do produto sem valor do Banco Central. |

## Fora do Escopo Atual

- Detalhamento técnico de classes, APIs e persistência neste documento.
- Importação de outros índices e fontes além do CDI, da SELIC efetiva, da meta
  SELIC, do dólar PTAX e do IPCA do Banco Central.
- Previsões calculadas pelo sistema ou curvas de juros a termo; a do mercado é a pesquisa Focus (ver
  [De Onde Vem a Previsão do Mercado](#de-onde-vem-a-previsão-do-mercado)).
- Um passado diferente do publicado.
- Substituição automática de um índice por outro.
- Resgate, recebimento antecipado e reinvestimento.
- Definição completa da carteira.
