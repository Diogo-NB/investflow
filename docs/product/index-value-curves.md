# Curvas de Valores dos Índices

## Objetivo e Status

Esta especificação reúne o contexto de negócio das curvas usadas pelo
[Simulador de Investimentos em Renda Fixa](./investment-simulator-prd.md).
Descreve significado, escolhas do usuário, regras, exemplos e pendências de
produto. Não define classes, APIs, tabelas, serviços ou estrutura de código.

As decisões confirmadas aqui refinam o PRD. Recomendações e pendências estão
identificadas separadamente e não devem ser tratadas como requisitos aprovados.
As referências de mercado fundamentam os cálculos; elas não tornam todas as
modalidades de títulos citadas parte do escopo do produto.

## Problema de Negócio

Uma simulação de investimento precisa de uma trajetória de índices para
calcular seu rendimento durante o tempo. Um único CDI ou IPCA informado para todo o
prazo não representa mudanças de cenário nem permite comparar diferentes
expectativas para o mesmo investimento.

Cada curva é uma dessas trajetórias, como uma trajetória base e alternativas
otimista e pessimista do mesmo índice, cada uma em sua própria curva. Esses
nomes identificam premissas escolhidas para o experimento; não representam
garantia de retorno ou classificação obrigatória das curvas.

O usuário ajusta suas curvas ao longo do tempo, e o sistema mantém curvas
públicas atualizadas. As simulações que usam uma curva acompanham essas
mudanças. Quem só espera algo diferente do mercado não precisa de uma curva: escreve
uma [previsão](#previsão), e o sistema fornece o que já aconteceu. O produto também precisa reconhecer quando os dados escolhidos não
cobrem o período necessário, em vez de produzir silenciosamente um resultado
incompleto.

## Uso Pretendido

O usuário:

1. Seleciona uma oferta.
2. Informa a data de aplicação, que pode estar no passado.
3. Informa o valor inicial.
4. Quando a remuneração depende de um índice, fica com os valores do mercado ou
   escolhe uma previsão sua ou uma curva.
5. Salva a simulação e acompanha seu resultado, calculado de forma assíncrona,
   com os valores de cada mês.

Quando a curva ou a previsão muda, a simulação é recalculada e o resultado passa
a refletir os novos valores.

O horizonte deste recorte termina no vencimento da oferta. Resgate antecipado
e recebimentos antes do vencimento estão fora deste escopo, mesmo quando a
oferta possui liquidez diária.

O investimento prefixado não necessita de uma curva de índice para remunerar
o capital: sua taxa vem da oferta. A curva é necessária quando o cálculo
depende de um índice. O conjunto exato de modalidades inicialmente suportadas
continua subordinado ao PRD e às pendências deste documento.

A escolha de uma curva de SELIC não substitui automaticamente uma curva de
CDI exigida pela oferta. A disponibilidade de diferentes índices não significa
que eles possam ser trocados sem uma regra de negócio específica.

## Vocabulário

| Conceito            | Significado no simulador                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| Índice              | Referencial econômico identificado, como CDI, SELIC efetiva ou IPCA.                                  |
| Curva               | Trajetória de valores de um único índice, com nome, descrição opcional, intervalos e dono.            |
| Convenção           | Significado dos valores: unidade, periodicidade e base de capitalização, quando aplicável.            |
| Intervalo           | Período declarado ao qual um valor se refere.                                                         |
| Competência         | Período econômico medido por um índice, como um mês de inflação.                                      |
| Cobertura           | Disponibilidade dos valores necessários para um cálculo específico.                                   |
| Previsão            | O que se espera de um índice depois do último valor publicado, como mudanças previstas.               |
| Previsão do mercado | A que segue a pesquisa Focus. O sistema mantém uma por índice, somente leitura.                       |
| Previsão do usuário | A que um usuário escreve, privada. Nas telas, "Minha previsão".                                       |
| Mudança prevista    | A data em que um valor esperado começa a valer, e o valor.                                            |
| Revisão             | Número da curva incrementado a cada alteração salva.                                                  |
| Revisão dos valores | Número incrementado quando intervalos ou valores mudam, salvo a extensão pela importação.             |
| Oferta              | Título, emissor, remuneração, taxa, vencimento e liquidez de um investimento.                         |
| Simulação           | Hipótese de investir um valor em uma data sob uma oferta e, se indexada, com os valores de um índice. |
| Resultado           | Cálculo atual da simulação, com as revisões das premissas que usou.                                   |
| Rendimento do mês   | Saldo bruto no fim do mês menos o do mês anterior ou, no primeiro, o valor aplicado.                  |

Uma curva é uma trajetória de premissas do simulador. Não se presume que ela
seja uma curva de juros a termo extraída de preços de mercado.

## Decisões Confirmadas

| Decisão                      | Regra                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| Representação por intervalos | Os valores possuem início e fim explícitos; depois do último fim, o último valor vale em diante.         |
| Capacidade diária            | Início igual ao fim representa um intervalo de um único dia, quando compatível com a convenção.          |
| Convenção única              | Todos os valores de uma curva utilizam a convenção do seu índice.                                        |
| Ausência de cobertura        | A falta de um valor necessário impede o cálculo.                                                         |
| Curvas independentes         | Cada curva fixa seu índice e é editável por seu dono; não há grupo de curvas no modelo.                  |
| Edição                       | Editar uma curva altera a própria curva; mudar intervalos ou valores recalcula as simulações que a usam. |
| Visibilidade                 | Curvas de usuários são privadas; curvas do sistema são públicas e somente leitura para usuários.         |
| Duplicação                   | Duplicar cria uma curva privada com o mesmo índice e o mesmo conteúdo, inclusive de curvas do sistema.   |
| Exclusão                     | Excluir é definitivo para o usuário; simulações que usavam a curva passam a "Requer ação".               |
| Limites dos intervalos       | Início e fim inclusivos, sem sobreposição entre trechos.                                                 |
| Cadastro completo            | Sem dias úteis (ou meses, no IPCA) faltando entre o primeiro e o último intervalo (decisão 2026-10-13).  |
| Convenções iniciais          | CDI e SELIC efetiva em taxa anual base 252; IPCA em variação mensal.                                     |
| Valores                      | Juros não negativos; inflação maior que −100%; zero é permitido.                                         |
| Resultado por mês            | O cálculo passa por todos os dias úteis e fornece rendimento e acumulação brutos de cada mês.            |
| Tributos                     | IOF e IR são apurados e apresentados somente no resumo do vencimento.                                    |
| Horizonte atual              | O cálculo não considera saída ou recebimento antecipado.                                                 |
| Cadastro de intervalos       | Tabela editável com uma linha por intervalo (início, fim e valor), mantida contígua; no IPCA, meses.     |
| Último valor mantido         | Depois do fim do último intervalo, seu valor vale em diante, sempre identificado (decisão 2026-10-28).   |
| Curvas do BCB                | O sistema mantém CDI, SELIC efetiva e IPCA com os valores do Banco Central e o último mantido em diante. |
| Previsão                     | Um só conceito, do mercado ou do usuário, com a mesma regra de leitura (decisão 2026-12-24).             |
| Previsão do usuário          | O usuário informa só o que espera; os valores publicados vêm do sistema (decisão 2026-12-24).            |
| Valores do mercado           | Sem outra escolha, uma simulação indexada usa a previsão do mercado do seu índice (decisão 2026-12-24).  |

## Curva e Responsabilidades

A curva possui identidade própria, independente de ofertas e simulações. Ela
fixa o índice e, por ele, a convenção que interpreta todos os seus valores.

| Fixo após a criação             | Editável pelo dono                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| Identidade.                     | Nome e descrição opcional.                                                                      |
| Índice e, por ele, a convenção. | Intervalos e valores.                                                                           |
| Dono: um usuário ou o sistema.  | A revisão acompanha cada alteração salva; a revisão dos valores, só as de intervalos e valores. |

O índice nunca muda; mudar o índice significa criar outra curva. Alternativas
do mesmo índice, como base, otimista e pessimista, são curvas distintas. A
interface as apresenta agrupadas por índice e por origem (do sistema ou
minhas), ordenadas pelo nome; o agrupamento é apenas apresentação e não é
guardado.

A curva não possui o valor investido, o percentual do CDI contratado, a taxa
fixa da oferta, o vencimento do investimento ou suas regras tributárias. Uma
mesma curva pode alimentar várias simulações com resultados diferentes.

## Intervalos e Significado dos Valores

### Taxas de Juros

Para taxas de juros, os limites do intervalo são inclusivos e o valor é
constante nas referências cobertas. Intervalos não podem se sobrepor, mesmo
quando os valores forem iguais.

Exemplo fictício de CDI em taxa anual efetiva, base 252:

| Início     | Fim        | Taxa anual |
| ---------- | ---------- | ---------: |
| 01/10/2026 | 31/10/2026 |        12% |
| 01/11/2026 | 30/11/2026 |      11,5% |
| 01/12/2026 | 31/12/2026 |        11% |

O primeiro trecho declara uma taxa anual de 12% para cada data necessária
abrangida em outubro. Ele não declara um rendimento de 12% durante outubro.

Uma trajetória diária pode utilizar um intervalo de um dia por observação.
Essa capacidade prepara o domínio para futuros históricos ou carregamentos
diários; não exige implementar importação automática agora.

### Variações de Inflação

Para o IPCA, são guardadas variações mensais por competência. O
IPCA é um índice de periodicidade mensal, conforme o
[IBGE](https://www.ibge.gov.br/indicadores/indices-precos/ipca.html).

Exemplo fictício:

| Competência   | Variação mensal |
| ------------- | --------------: |
| Outubro/2026  |            0,4% |
| Novembro/2026 |            0,3% |

O valor representa a variação do mês inteiro. Não deve ser aplicado
integralmente em cada dia. A competência também não determina, sozinha, as
datas em que aquela inflação corrige uma aplicação.

Os intervalos mensais começam no primeiro dia de um mês e terminam no último
dia de um mês. Um trecho de outubro a dezembro com valor de 0,4% declara essa
variação em cada uma das três competências, não uma variação conjunta de 0,4%.
Consultar qualquer dia de outubro identifica a competência de outubro e
retorna seu valor mensal; isso não transforma o valor em inflação diária.

A capacidade de representar intervalos de um dia não autoriza atribuir
significado diário a um valor mensal. Suportar variações diárias de inflação
exigiria uma decisão de negócio sobre o índice e sua convenção.

## Convenções

Uma curva não pode misturar valores anuais, diários e mensais. O significado
deve ser suficiente para interpretar todos os seus valores sem depender do
nome escolhido pelo usuário.

A convenção é determinada pelo índice, e não escolhida separadamente pelo
usuário. Nesta etapa, cada índice possui uma única convenção; selecionar CDI,
SELIC ou IPCA também define como interpretar os valores de sua curva.

Convenções aprovadas para esta etapa:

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
anterior. Ela não alimenta nenhuma curva e não entra em nenhum cálculo; o Início
mostra seu último valor (ver [Estrutura do Aplicativo](./screens/app-shell.md)).
O Banco Central publica um valor para cada dia corrido
e antecipa os dias até a próxima decisão do Copom; só são guardados os dias até
a data da importação, pois os seguintes ainda não estão em vigor.

O sistema também importa e guarda a cotação do dólar: a PTAX de venda de
fechamento (série 1), em reais por dólar, publicada nos dias úteis, desde
02/01/2024, como as curvas de CDI e SELIC. É um preço, e
não uma taxa: não alimenta nenhuma curva nem entra em nenhum cálculo. O Início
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

Cobertura é verificada para a curva escolhida, os dados exigidos pela oferta
e o calendário utilizado. Ter um primeiro e um último valor não comprova
cobertura de todo o intervalo entre eles.

| Situação                                            | Consequência                                                |
| --------------------------------------------------- | ----------------------------------------------------------- |
| Taxa de juros necessária coberta por um intervalo   | Usar o valor declarado.                                     |
| Dia não útil excluído da capitalização              | Não exigir uma taxa de juros para esse dia.                 |
| Taxa necessária ausente entre trechos               | Impedir o cálculo.                                          |
| Taxa necessária anterior aos trechos                | Impedir o cálculo.                                          |
| Referência posterior ao último trecho, com previsão | Usar a previsão, identificada como tal.                     |
| Taxa necessária posterior ao último trecho          | Usar o último valor, identificado como mantido.             |
| Competência de inflação exigida pela oferta ausente | Impedir o cálculo.                                          |
| Valor explicitamente igual a zero                   | Interpretar conforme a convenção; não tratar como ausência. |

Uma lacuna não deve ser preenchida automaticamente com zero, com o último
valor conhecido ou com uma interpolação. Manter o último valor depois do fim
da curva não é preenchimento de lacuna: é regra da curva, sempre identificada
(ver [Taxa Mantida e Curvas do BCB](#taxa-mantida-e-curvas-do-bcb)). O
período descoberto deve ser identificado para que o usuário possa corrigir a
curva ou escolher outra. O cálculo deverá determinar as referências
necessárias; a curva não escolhe dias úteis nem competências defasadas por
conta própria. A forma de verificar o conjunto de referências será refinada
em uma etapa posterior.

### Exemplo de Lacuna Recusada

Uma curva possui taxas de 01/10/2026 a 06/10/2026 e de 08/10/2026 a
31/10/2026. O dia 07/10/2026 é um dia útil no calendário do PRD, então a
curva não pode ser salva assim: falta o valor de 07/10/2026.

A presença de valores nos dias anteriores e posteriores não autoriza deduzir
o valor do dia ausente; o usuário informa o valor que falta.

### Exemplo de Intervalo Sem Capitalização

Uma curva possui valores até sexta-feira, 02/10/2026, e a partir de
segunda-feira, 05/10/2026. A ausência de taxas para sábado e domingo não
constitui uma lacuna de juros para a capitalização por dias úteis.

### Curvas Completas

Decisão de 2026-10-13: uma curva precisa ter pelo menos um intervalo e não
pode ter lacunas. Entre o primeiro e o último intervalo, todo dia útil de uma
curva diária (CDI e SELIC efetiva) e todo mês de uma curva mensal (IPCA) tem
valor. Fins de semana e feriados sem valor não são lacunas, pois a
capitalização por dias úteis não os lê.

A cobertura continua sendo verificada a cada cálculo, mas só pode faltar antes
do primeiro intervalo: depois do último, seu valor é mantido. Uma edição que
muda o primeiro início pode mudar essa suficiência.

Para o IPCA, as competências exigidas podem anteceder a data da aplicação,
conforme a defasagem contratual. Uma busca simples por datas dentro do
período investido não basta para verificar a cobertura de inflação. Com o contrato
padrão, a primeira pode ser a de dois meses antes.

## Visibilidade e Propriedade

| Origem  | Visível para                    | Edição e exclusão                                       |
| ------- | ------------------------------- | ------------------------------------------------------- |
| Usuário | Somente o usuário que a criou.  | Pelo dono.                                              |
| Sistema | Todos os usuários autenticados. | Somente por processos do sistema, nunca pela interface. |

- Criar uma curva cria uma curva privada do usuário.
- Duplicar uma curva, inclusive do sistema, cria uma curva privada do usuário
  com o mesmo índice e o mesmo conteúdo, chamada "<nome> (cópia)". Os demais
  usuários não veem a cópia.
- Uma simulação só usa curvas visíveis para seu dono. Uma curva privada de
  outro usuário é tratada como inexistente.

## Edição, Revisões e Reação

Editar uma curva altera a própria curva: o identificador permanece e a
revisão é incrementada a cada alteração salva. Nome, descrição e intervalos são
editáveis; dividir, substituir ou unir intervalos é uma edição como as demais.
Somente mudanças de intervalos ou valores incrementam a revisão dos valores;
renomear a curva ou mudar sua descrição não muda nenhum cálculo. A exceção é a
importação que apenas estende o fim do último intervalo (ver
[Curvas do BCB](#curvas-do-bcb)).

- Cada resultado registra a revisão dos valores da curva que usou. Um
  resultado cuja revisão dos valores difere da atual está desatualizado e é
  recalculado.
- O recálculo é assíncrono. Entre a edição e o novo resultado, a simulação
  exibe o último resultado bem sucedido com seu estado (ver o PRD).
- Uma edição que retira cobertura necessária leva as simulações afetadas a
  "Requer ação", com os períodos descobertos. Corrigir a curva ou escolher
  outra as devolve ao cálculo.
- Antes de salvar uma mudança de intervalos ou valores, a interface informa
  quantas simulações do usuário serão recalculadas. Quem quiser preservar a trajetória anterior duplica a curva
  antes de editá-la.
- Cada alteração gera um evento que identifica a curva alterada. Curvas do
  sistema mantidas por processos de importação geram os mesmos eventos, e as
  simulações de todos os usuários que as usam são recalculadas, salvo quando o
  valor publicado é o que a curva já supunha. O que um valor publicado faz com
  quem usa uma previsão está em [Previsão](#previsão).

Resultados passados não são reproduzíveis: o produto não preserva a trajetória
anterior de uma curva editada nem os resultados calculados com ela.

### Exclusão

Excluir uma curva é definitivo para o usuário, mesmo que o armazenamento
mantenha um registro técnico. Cópias da curva são curvas independentes e não
são afetadas.

A curva excluída deixa de ser encontrada e não pode ser escolhida. As
simulações que o usavam passam a "Requer ação" com o motivo "Sem curva,
escolha outra" e mantêm o último resultado bem sucedido, identificado como
desatualizado, até que o usuário escolha outra curva. Restauração e
exclusão física não fazem parte desta etapa.

## Histórico e Projeções

A curva pode fornecer premissas para investimentos passados e futuros. A
distinção recomendada é entre valores observados e projetados, especialmente
quando uma trajetória combina histórico com expectativas futuras.

Uma previsão informada explicitamente é um dado da curva escolhida. Ela
não autoriza preencher lacunas; depois do último trecho vale o último valor,
sempre identificado. Nas curvas do BCB, a data do último valor
publicado separa o histórico da [previsão](#previsão). Classificar trechos
informados por usuários permanece pendente.

## Taxa Mantida e Curvas do BCB

Decisão de 2026-10-17. Uma curva com somente valores já publicados termina
no dia anterior ao atual, pois o CDI de um dia é publicado no dia seguinte.
Ela não serviria para simular uma oferta que ainda não venceu, nem uma
aplicação feita hoje. A taxa mantida permite essas simulações sem esconder do
usuário que o futuro é uma premissa.

### Último Valor Mantido

Decisão de 2026-10-28, que substitui o intervalo sem fim de 2026-10-17.

- Todo intervalo tem início e fim. Depois do fim do último intervalo, o
  valor dele vale para todas as referências seguintes; nenhuma curva deixa
  de cobrir o futuro.
- O fim do último intervalo é a última data declarada: a partir do dia
  seguinte, o valor é mantido. Mudar a premissa futura é editar ou adicionar
  intervalos.
- Nas curvas mensais (IPCA), o último valor vale para todas as competências
  depois do último mês. Os detalhes da curva mostram também quanto ele
  representa em um ano: 0,36% ao mês equivale a 4,41% ao ano.
- As curvas do BCB terminam no último valor publicado; o que vale depois é dito por uma [previsão](#previsão).
- A taxa mantida é sempre explícita. As telas que mostram uma curva informam
  que o último valor vale em diante, e o gráfico identifica o trecho mantido.
  O resultado de uma simulação que usa valores depois do fim da curva informa até
  quando ela os tem e se o restante é previsão ou o último valor mantido.

### Curvas do BCB

Em produção, os valores de CDI e SELIC de 02/01/2024 a 30/10/2026 foram
carregados uma única vez; daí em diante, a importação os mantém. Os do IPCA vêm
todos da importação, desde janeiro de 2023: um ano antes, porque os contratos
aplicam a inflação de meses anteriores à data da aplicação. No ambiente de desenvolvimento, as
curvas do sistema são as criadas pelo seed.

- O sistema mantém uma curva de CDI, uma de SELIC efetiva e uma de IPCA com os
  valores publicados pelo Banco Central do Brasil (BCB), na convenção de cada
  índice (ver [Convenções](#convenções)).
- Elas têm só valores publicados. O que vale depois deles é dito por uma
  [previsão](#previsão), do mercado ou do usuário.
- Essas são as curvas do sistema. Um processo automático as mantém,
  importando os valores publicados em uma frequência definida.
- A importação compara o último valor publicado com o último intervalo. Um
  valor igual estende o fim do último intervalo. Um valor diferente abre um
  novo intervalo a partir da data desse valor.
  Dias consecutivos com o mesmo valor formam um único intervalo.
- No IPCA, cada valor cobre o mês inteiro de sua competência, publicado por
  volta do dia 10 do mês seguinte. Um mês que falte não é preenchido: a curva
  espera por ele antes de receber os seguintes.
- As simulações só são recalculadas pela importação quando o valor publicado contradiz a previsão que
  elas usam (ver [Previsão](#previsão)). Os demais não mudam nenhum resultado; as telas passam a mostrar a nova data
  sem recálculo.
- As telas da curva informam a data do último valor publicado e o que vale
  depois dela. Informar a origem dos valores está planejado (ver
  [Curve Values Source Label](../implementation/planned/curve-values-source-label.md)).
- Quem quiser outra premissa para o futuro escreve uma
  [previsão](#previsão), que continua recebendo os valores publicados.
  Duplicar a curva ainda é possível, mas a cópia é independente e não os recebe.

### Fonte do IPCA

Decisão de 2026-12-23. A curva usa a variação mensal do IPCA (série 433), com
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
útil anterior nesses dias, para que a curva continue sem lacunas. A decisão
pode ser revista (ver [Pendências de Produto](#pendências-de-produto)).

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

Uma curva do usuário mistura um fato, o que o índice foi, com uma opinião, o que ele
será. Para dizer "o CDI cai para 9%", era preciso informar também o passado; a cópia de uma curva
do sistema nunca recebe os novos valores; e um passado inventado faz comparações parecerem válidas. Na
previsão, o usuário escreve só a opinião.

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
- "Duplicar" uma curva do sistema copia os valores publicados e a previsão do mercado como
  intervalos comuns: na cópia, eles são uma premissa do usuário.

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

Uma previsão em uso não pode ser excluída: o usuário vê quantas simulações a usam,
escolhe outra nelas ou as exclui, e então a exclui.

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

A curva fornece o CDI anual de referência. O percentual contratado pertence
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
mesma aplicação do percentual sobre a taxa diária equivalente. Exige uma curva
de SELIC efetiva em taxa anual base 252, sem substituição por CDI ou meta SELIC.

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

| Responsabilidade da curva                    | Responsabilidade da oferta                   |
| -------------------------------------------- | -------------------------------------------- |
| Valores por competência e convenção.         | Periodicidade da atualização.                |
| Identidade e revisão da curva.               | Datas de aniversário ou referência.          |
| Cobertura das competências solicitadas.      | Defasagem e critérios de proporcionalização. |
| Trajetória histórica ou projetada declarada. | Parcela fixa da remuneração e sua base.      |

### Precisão e Calendário

Mantêm-se as regras de precisão e o calendário descritos no PRD. A curva não
define feriados nem muda o calendário conforme os valores nela cadastrados.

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

1. Identificar a oferta, o investimento e a curva escolhidos, com
   suas revisões atuais.
2. Verificar a compatibilidade entre índice, convenção e remuneração.
3. Determinar as datas ou competências exigidas até o vencimento.
4. Verificar toda a cobertura; se faltar algum dado, impedir o cálculo e
   registrar o motivo com os períodos descobertos.
5. Calcular a trajetória bruta por todos os dias úteis e o resultado de cada mês.
6. Apurar os tributos e o montante líquido no vencimento.
7. Substituir o resultado atual, registrando as revisões da oferta e da
   curva usadas e a versão da metodologia, somente se essas entradas não
   forem mais antigas que as do resultado registrado.

Uma curva incompatível e uma curva sem cobertura suficiente são motivos
distintos para impedir o cálculo. O usuário deve conseguir identificar qual
condição precisa corrigir. Um cálculo nunca troca silenciosamente a curva
escolhida por outra.

## Regras de Consistência

- Início e fim inclusivos, com início menor ou igual ao fim.
- Ausência de sobreposição entre trechos de uma curva, mesmo quando seus
  valores são iguais; cada referência necessária resolve para um único valor.
- Identificação explícita da competência em curvas de inflação.
- Pelo menos um intervalo e nenhum dia útil (ou mês, no IPCA) faltando entre
  o primeiro e o último; a cobertura antes do primeiro é diagnosticada por
  cálculo, e depois do último vale o último valor.
- Índice e convenção fixos na curva; uma mudança de significado origina outra
  curva.
- Revisão da curva sempre crescente; uma alteração salva nunca reutiliza uma
  revisão.

## Pendências de Produto

| Pendência                | O que precisa ser decidido                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Histórico e projeções    | Definir se a origem observada/projetada é informada por trecho e quais dados de origem serão necessários. |
| Dias sem valor publicado | Rever a repetição provisória do valor anterior nos dias úteis do produto sem valor do Banco Central.      |

A decisão de impedir cálculo sem cobertura não é reaberta por essas
pendências. Interpolação, prolongamento e substituição automática de curvas
não estão autorizados como comportamento implícito; manter o último valor
depois do fim é regra da curva, sempre identificada.

## Fora do Escopo Atual

- Detalhamento técnico de classes, APIs e persistência neste documento.
- Importação de outros índices e fontes além do CDI, da SELIC efetiva, da meta
  SELIC, do dólar PTAX e do IPCA do Banco Central.
- Previsões calculadas pelo sistema ou curvas a termo; a do mercado é a pesquisa Focus (ver
  [De Onde Vem a Previsão do Mercado](#de-onde-vem-a-previsão-do-mercado)).
- Preenchimento automático de dados ausentes.
- Substituição automática de um índice por outro.
- Resgate, recebimento antecipado e reinvestimento.
- Definição completa da carteira.

A comparação de curvas otimista e pessimista motiva essa preparação, mas não
exige implementar agora um fluxo específico de comparação de curvas.
