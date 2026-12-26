# Telas de Simulações

Uma simulação segue uma oferta ou tem termos próprios. Quando a remuneração é
indexada, usa também uma previsão do índice (a do mercado ou uma do usuário).
Ela guarda o valor aplicado e a data da aplicação. Tudo isso é editável.
Seu único resultado é recalculado de forma assíncrona sempre que algo muda. As
regras estão no [PRD](../investment-simulator-prd.md).

## Lista

`/simulacoes` lista as simulações do usuário, 20 por página.

- Uma barra de filtros restringe a lista por busca no apelido ou emissor da
  oferta ("Buscar por oferta ou emissor") e por oferta, previsão, tipo de título, tipo
  de remuneração e situação do cálculo, com "Limpar filtros". O filtro de previsão
  oferece "Do mercado, CDI" (e os demais índices) e "Minhas previsões".
  - Uma oferta ou previsão que não existe mais aparece como "Oferta
    excluída" ou "Previsão excluída". Não há filtro por índice: o tipo de remuneração já o
    define. "Calculada" avisa que inclui resultados desatualizados.
  - A barra se organiza pela própria largura, pois o diálogo de planos a reusa:
    abaixo de 36rem (cerca de 656px nesta página), os filtros se recolhem em
    "Filtros (N)", com N contando os filtros ativos, inclusive a busca.
- Uma linha acima da lista informa o total ("N simulações", ou "N simulações
  encontradas" quando filtrada) e "Atualizando simulações…" enquanto outra
  página ou filtro carrega, com as linhas anteriores esmaecidas. Limpar os
  filtros leva o foco a essa linha.
- "Ordenar por" oferece "Mais recentes" (padrão) e "Maior rentabilidade
  líquida", que ordena pela rentabilidade líquida anual para o usuário achar a
  melhor opção entre muitas. Simulações sem resultado bem sucedido vêm por
  último, e uma desatualizada é ordenada pelo último resultado, ainda marcada.
  Mudar a ordem volta à primeira página. Ordenar não é filtrar: com os filtros
  recolhidos, a ordem continua visível ao lado de "Filtros (N)" e não conta em
  N.
- Filtros, ordem, página e seleção ficam no endereço da página e acompanham o
  usuário até uma simulação e de volta à lista, inclusive depois de excluí-la.
  Mudar um filtro volta à primeira página.
- Uma busca sem resultados diz "Nenhuma simulação corresponde aos filtros."
  com "Limpar filtros", diferente de não haver simulações.
- Cada linha mostra a oferta pelos termos ("CDB 110% do CDI"), com o emissor
  ("Sem emissor"), o apelido e "Termos próprios", quando for o caso, abaixo, a previsão quando indexada ("Do
  mercado", o nome da previsão do usuário, "Previsão excluída" depois de excluída, "—" num título prefixado), o valor aplicado, o período,
  o valor líquido do último resultado bem sucedido, sua rentabilidade líquida anual
  ("10,28% a.a.", ou "—" sem resultado) e um marcador em texto quando o
  resultado não está atualizado ("Calculando", "Requer ação", "Falha
  técnica"). No desktop é uma tabela com colunas de largura fixa e o período
  em duas linhas; abaixo de 1280px, linhas rotuladas. A linha inteira abre a
  simulação.
- Cada linha tem a caixa "Comparar {oferta}" no lugar do ícone da oferta. A
  seleção, de 2 a 6 simulações, se mantém entre filtros, ordem e páginas. Com
  seis, as demais caixas ficam desabilitadas. Enquanto houver seleção, uma
  barra presa ao fim da lista mostra "N selecionadas", "Limpar" e "Comparar",
  desabilitado abaixo de duas com uma dica; leitores de tela a anunciam.

## Comparação

`/simulacoes/comparar` compara de 2 a 6 simulações, sem guardar nada.

- A tela se atualiza sozinha enquanto alguma simulação está sendo calculada.
  Uma simulação excluída ou desconhecida mostra que uma simulação não foi
  encontrada, com link de volta à seleção. Com menos de duas válidas, volta à
  lista com elas selecionadas.
- Um veredito no topo responde qual rende mais: a líder pela rentabilidade
  líquida anual (empates nomeados juntos), a diferença de cada outra em p.p. e,
  somente quando os valores são comparáveis (mesmo valor aplicado, data da
  aplicação e data do pagamento), em R$. Ele diz quando só uma tem resultado, nomeia
  as que não têm e chama a comparação de provisória enquanto alguma não está
  atualizada. Resultados desatualizados continuam no ranking, marcados como
  "Resultado anterior". Quando alguma atualizada usa a previsão do mercado ou uma
  previsão do usuário, nomeia, entre as atualizadas, as que usam cada uma e as que
  mantêm o último valor, pois se apoiam em premissas diferentes.
- No desktop, uma tabela com uma coluna por simulação, na ordem da seleção,
  para que as colunas não mudem de lugar enquanto os resultados chegam, com a
  coluna de rótulos fixa e os grupos Premissas, Líquido, "Tributos e taxas" (com a
  taxa de custódia, quando alguma a paga) e Bruto. O
  cabeçalho de cada coluna leva à simulação e mostra a posição, a oferta pelos
  termos com o emissor e o apelido abaixo, a situação e um botão de remover.
  O veredito nomeia cada simulação pelos termos e só acrescenta o emissor e o
  apelido, e depois o valor aplicado e a data da aplicação, enquanto outra
  simulação comparada tiver os mesmos; quando só esses distinguem duas
  simulações da mesma oferta, o cabeçalho também os mostra. A melhor linha
  classificada leva "Melhor", em texto e ícone, e a diferença aparece abaixo
  das demais. Abaixo de 1024px, cartões
  classificados com a rentabilidade, o montante líquido, o IR e a liquidez, e
  "Detalhes" com todas as linhas. "Mostrar só diferenças" esconde as linhas
  com todos os valores iguais.
- "Adicionar" e o caminho de navegação voltam à lista com a seleção. "Comparar
  com…" na simulação abre a lista com ela já selecionada.

## Simulação

`/simulacoes/nova` e `/simulacoes/:id` mostram as premissas ao lado dos
resultados (empilhados abaixo de 1024px). O título de uma simulação salva é a
oferta pelos termos ("CDB 112% do CDI"); abaixo vêm o emissor, o apelido, o
valor aplicado, o período e a origem da oferta.

- "Oferta": os termos da simulação (tipo de título, remuneração, taxa,
  vencimento e liquidez) ficam sempre editáveis. Escolher uma oferta entre as
  visíveis ao usuário (do sistema e próprias, agrupadas por tipo de título e
  origem: "CDB · Do sistema", "CDB · Minhas") preenche os termos com os dela;
  o tipo de título vem com seu tratamento de IR ("IR regressivo de 22,5% a
  15%" ou "IR de 5% em aplicações a partir de 01/01/2027; isento antes") e
  prazo mínimo. No Tesouro Direto, mostra também a taxa de custódia, e os termos
  seguem as regras do editor de [ofertas](./offers.md). "Escolha uma
  oferta ou preencha os termos" também aceita termos digitados sem oferta.
  - Emissor e apelido aparecem abaixo da oferta escolhida ("Banco X · Reserva").
    Termos próprios guardam o emissor. O apelido exibido vem da oferta de origem.
    Termos digitados sem oferta pedem o emissor (opcional).
  - A simulação acompanha a oferta enquanto o usuário deixa seus termos intactos.
    Se a oferta for atualizada com o formulário aberto, ele mostra os novos termos
    e preserva o valor e a data da aplicação digitados. Se o usuário já alterou
    termos, a tela conserva o que ele digitou e salva como termos próprios. Se a
    oferta for excluída, ficam os últimos termos dela, salvos como termos próprios.
  - Uma simulação salva com termos próprios mostra "Termos próprios" na
    escolha de oferta e, abaixo, "Baseados em CDB 110% do CDI" ("(excluída)"
    quando a oferta foi excluída); o tipo de título fica fixo. Termos próprios não aparecem em
    Ofertas nem em outra simulação, e mudanças na oferta original não os
    alcançam. Alterá-los mostra "Ao salvar, os termos desta simulação mudam.
    Nenhuma oferta muda."
  - Com termos próprios salvos, três ações ficam abaixo dos termos,
    desabilitadas enquanto há alterações não salvas ("Salve as alterações
    antes."):
    - "Voltar à oferta" pede confirmação, descarta os termos próprios e volta
      a seguir a oferta original; só aparece enquanto ela existe.
    - "Aplicar à oferta" pede confirmação, atualiza a oferta e preserva seu
      apelido e emissor. Só aparece quando a oferta original é do usuário e do
      mesmo tipo de título. Para segui-la depois, use "Voltar à oferta".
    - "Salvar como oferta" cria uma oferta em Ofertas › Minhas, com o apelido da
      oferta original, se houver. A tela confirma a criação com "Ver oferta" e
      troca o botão por "Seguir a oferta". Se os termos próprios mudarem, volta
      a oferecer "Salvar como oferta".
  - Uma oferta excluída mostra "Oferta excluída. Escolha outra ou salve para
    manter estes termos só nesta simulação."
  - Abaixo da taxa, o último valor publicado serve de referência, como no editor
    de [ofertas](./offers.md).
- O tipo de título mostra sua tributação e os prazos mínimos ("vencimento mínimo de
  6 meses, ou 36 meses com IPCA").
- Mudar o tipo de remuneração limpa a taxa. A liquidez começa em
  "No vencimento", ou em "Diária" no Tesouro Direto, a única que ele tem. Nele, a data
  da aplicação avisa que é a da liquidação da compra.
- "Investimento": valor aplicado, data da aplicação e, nos tipos indexados, a
  previsão do índice da oferta ("Previsão do CDI"). Uma simulação nova começa em
  "Do mercado", que mostra a data da pesquisa ("Focus de 18/12/2026"). Depois dela
  vem "Minhas previsões", só do mesmo índice.
  - Mudar os termos, em qualquer campo ou escolhendo uma oferta, mantém a previsão escolhida enquanto o índice
    é o mesmo ("110% do CDI" para "CDI + 1%"). Se o índice muda, ela volta para "Do mercado"; num título
    prefixado, não há previsão. "Voltar à oferta" e "Seguir a oferta" seguem a mesma regra.
  - No lugar de uma previsão excluída, o campo fica vazio e pede outra ("Sem previsão, escolha outra.").
  - Abaixo do campo, "Ver previsão" abre a escolhida e "Criar previsão" abre o
    editor já com o índice, ambos em outra aba. Ao voltar, a nova previsão já está entre
    as opções, sem perder o que foi digitado.
  - O texto do campo diz até quando há valores publicados e o que vale depois ("Publicados até
    30/11/2026; depois, o Focus até 31/12/2030."). Valores que faltam são apontados pelo resultado, com os períodos.
- Os calendários da aplicação e do vencimento apagam fins de semana e
  feriados. Datas digitadas não são bloqueadas pelo calendário: o formulário
  recusa uma fora dos anos aceitos, e o sistema recusa um dia não útil no seu
  campo.
- "Salvar e calcular" fica desabilitado sem alterações. O texto abaixo dele
  diz o que salvar faz: "Salvar guarda estes termos só nesta simulação e
  calcula o resultado." quando os termos passam a ser próprios e "Salvar
  altera os termos desta simulação e recalcula o resultado." quando já são.
  Uma simulação recusada
  não é salva: o formulário mantém as edições como não salvas e o motivo
  aparece no campo responsável (valor aplicado, dia não útil, prazo mínimo,
  índice, oferta ou previsão ausente). Se a simulação foi alterada em outro lugar,
  salvar avisa e oferece recarregar. Uma simulação nova aceita abre sua
  própria página, já aguardando o cálculo.

### Situação do Cálculo

- O painel de resultados sempre mostra a situação do cálculo e sua causa
  ("Calculando · simulação alterada"; "oferta ou valores do índice alterados" quando o
  recálculo veio de uma mudança na oferta ou na previsão), anunciada a leitores
  de tela. A página
  se atualiza sozinha, então cálculos concluídos, edições feitas em outra aba
  e mudanças nas premissas aparecem sem ação do usuário, sem nunca alterar o
  formulário. Uma versão mais nova da simulação oferece "Recarregar".
- Até a situação ficar atualizada, o painel mostra o último resultado bem
  sucedido, marcado como anterior às mudanças; uma simulação que nunca teve
  sucesso mostra só a situação. Quando algo de que o resultado depende mudou, o aviso diz
  que o novo costuma aparecer em instantes e, se não aparecer, que basta salvar e calcular.
- "Requer ação" mostra o motivo e como resolver: escolher outra previsão ou
  oferta quando foi excluída ("Sem previsão, escolha outra",
  "Sem oferta, escolha outra") ou corrigir o campo. Um prazo abaixo do mínimo diz a partir de quando o
  vencimento é aceito. A falta de cobertura, que só acontece antes do
  primeiro valor publicado, nomeia os períodos sem valor e como resolver ("Faltam valores do índice
  entre 02/01/2023 e 29/12/2023. Mude as datas da simulação.").
  Depois que a oferta muda de índice, o motivo nomeia o índice novo ("A previsão
  não é do SELIC, o índice da oferta. Escolha uma do SELIC e salve.";
  "A oferta é prefixada e não usa previsão." numa oferta prefixada), e o
  formulário já passa a "Do mercado", ou a nenhuma, de modo que salvar resolve.
- "Falha técnica" explica que as novas tentativas automáticas se esgotaram e
  oferece "Tentar novamente", que pede o cálculo de novo.

### Prazo Restante

O painel de uma simulação salva começa pelo prazo, acima da situação e em
qualquer situação, pois depende só das datas salvas: "Vence em 14/10/2028 ·
faltam 1 ano, 11 meses e 28 dias", "Começa em 03/11/2026 · prazo de 2 anos"
antes da aplicação, "Vence hoje" e "Venceu em 14/10/2028" depois. As partes
zeradas são omitidas, e a divisão em anos, meses e dias segue a regra de meses
civis do PRD. Uma simulação não salva não mostra prazo.

### Resultados

- O valor líquido no vencimento vem com a rentabilidade líquida anual ao lado
  ("10,28% ao ano, já descontados os tributos", ou "os tributos e a taxa de
  custódia" quando ela é cobrada), respondendo às duas primeiras
  perguntas do usuário: quanto recebe e quão bom isso é. Depois vêm o bloco
  "Rentabilidade" e valor aplicado, saldo bruto, rendimento bruto, IOF, IR,
  total de tributos, taxa de custódia (quando é cobrada) e valor líquido, com as datas
  (e a do pagamento, quando o vencimento não é dia útil), os dias úteis e o instante do
  cálculo no horário de São Paulo. "Evolução do saldo" fica recolhida.
- Notas dizem em que o resultado se apoia, só quando se aplicam e só num resultado
  atualizado; um desatualizado pode vir de outros termos e mostra apenas seu aviso:
  - no Tesouro Direto, a regra da taxa de custódia e, no Tesouro Selic, que a
    simulação conta como a única no limite isento;
  - com o IPCA, a regra de correção: "Corrigido todo dia 15 pelo IPCA do mês
    anterior, a regra padrão da B3. Confira a do seu título." (no Tesouro IPCA+, que tem
    uma regra só, sem a segunda parte);
  - com uma previsão: "Valores publicados até 30/11/2026; depois, o resultado usa a previsão do mercado de
    18/12/2026, que pode não se confirmar.", ou "a sua previsão “Queda lenta”.", e, quando o prazo passa do que ela
    diz, "A partir de 01/01/2031, o último valor é mantido.".
- "Rentabilidade" é uma pequena tabela com as linhas "Ao ano", "Ao mês" e "No
  período" e as colunas "Líquida" (primeiro) e "Bruta", com duas casas
  decimais. Quando as duas são iguais, como em LCI e LCA isentas, mostra uma só coluna,
  "Líquida e bruta", com a nota da isenção de IR em vez de repetir números.
- "Como a rentabilidade é calculada" (com um ícone de informação) abre uma
  explicação breve em palavras simples:
  - líquida é depois de IOF, IR e taxa de custódia, quando há;
  - "ao ano" distribui o rendimento do período em 252 dias úteis por ano,
    nomeando os dias úteis usados; por isso, numa oferta prefixada, a
    rentabilidade bruta anual coincide com a taxa, no CDI ou na SELIC o
    rendimento segue os valores do índice vezes o percentual contratado, ou somados
    à taxa, e no IPCA ele inclui a inflação. Num resultado desatualizado, essa parte
    sobre a remuneração não aparece;
  - "ao mês" é a taxa mensal constante equivalente, não o que cada mês civil
    rendeu, que aparece em "Evolução do saldo";
  - toda taxa supõe o dinheiro aplicado até o vencimento, pois o resgate
    antecipado ainda não é calculado.

  As taxas pertencem ao resultado: são marcadas como anteriores às mudanças
  junto com ele e escondidas quando nunca houve resultado bem sucedido.

- "Evolução do saldo" abre com um gráfico de barras do saldo bruto no fim de
  cada mês, a partir de zero. Cada barra empilha o valor aplicado (listrado,
  embaixo) e o rendimento acumulado (liso, em cima), nomeados em uma legenda.
  A barra sempre termina no saldo bruto: com rendimento acumulado negativo não
  há segmento de rendimento, e o valor aplicado desenhado encurta até o saldo.
  O eixo é em reais abreviado, e o destaque mostra o saldo exato e o
  rendimento acumulado. A seção lista uma linha por mês (dias úteis, rendimento do mês,
  rendimento acumulado e saldo bruto no fim do mês).
- Tributos: as linhas de IOF e IR nomeiam a alíquota aplicada ("IOF · isento
  pelo prazo", "Imposto de renda · 22,5%", "Imposto de renda · 5%" ou
  "Imposto de renda · isento"; em LCI e LCA, a explicação trata da isenção ou
  da alíquota única, sem tabela de faixas). "Como os
  tributos foram calculados" (com um ícone de informação) abre uma explicação
  breve: o prazo da aplicação e, para IOF e IR, uma frase com a regra, a conta
  com os valores do cálculo e a tabela com a faixa aplicada marcada como "seu
  caso" (não só por cor).

### Ações

- O cabeçalho de uma simulação salva oferece "Nova simulação" (um formulário em
  branco), "Duplicar" e "Excluir".
- "Duplicar" abre uma nova simulação com a mesma oferta, previsão e investimento,
  para comparar lado a lado. Termos próprios vêm como termos baseados na
  mesma oferta, e salvar dá à nova simulação os seus. "Excluir" pede confirmação, informa que a
  exclusão é definitiva e, quando a simulação está em planos, que "Ela sai de N
  planos". Alterações não salvas são confirmadas antes de sair.

### Planos

- Sob o título, a linha "Planos" leva a cada plano que contém a simulação ("e
  mais N" depois de 100; "nenhum" sem planos), com seus próprios estados de
  carregamento e nova tentativa.
- "Adicionar ao plano" abre um painel com os planos do dono por nome, 20 por
  página, cada um com "Adicionar". Planos que já contêm a simulação ("Já
  inclui esta simulação") e planos cheios ("Plano cheio: 50 simulações") ficam
  desabilitados com o motivo em texto. Uma adição por vez; o resultado, ou a
  falha com o nome do plano e a mensagem do sistema, é anunciado no painel, que
  continua aberto. Esse é o caminho permanente para adicionar uma simulação a
  um plano.
- Uma simulação criada a partir de "Nova simulação" de um plano, depois de
  salva e com sua página aberta, mostra o aviso "Simulação criada. Adicionar ao
  plano {nome}?" com "Adicionar ao plano". A ação a adiciona (repeti-la não
  muda nada) e transforma o aviso em "Adicionada ao plano {nome}" com "Ver
  plano", ou "Não foi possível adicionar ao plano {nome}" com a mensagem do
  sistema. Um plano inexistente, excluído ou cheio não mostra aviso, e nada do
  plano faz a simulação parecer não salva.
