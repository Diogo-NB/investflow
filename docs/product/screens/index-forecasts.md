# Telas de Previsões

Uma previsão é o que se espera de um índice: mudanças previstas, cada uma com a data em
que começa e o valor. As regras estão em [Previsão](../index-values.md#previsão). Estas telas são das
previsões do usuário. A do mercado aparece na página do seu índice, somente leitura, e o endereço dela leva
para lá.

Uma previsão pertence a um índice, então não há uma lista geral nem item no menu:
ela é encontrada na página do seu índice e aberta a partir
dali ou da simulação. Cada tela de previsão mostra "Índices › CDI" acima do título, com link para
essa página. `/previsoes`, sozinho, leva a `/indices`.

## Na página do índice

A página do índice (ver [Telas de Índices](./indexes.md)) traz o bloco
"Minhas previsões" depois dos termos e antes dos valores.

- Cada linha mostra o nome, a última mudança e quantas são ("9% a.a. a partir de
  01/07/2028 · 2 mudanças"), e abre a previsão.
- Sem nenhuma, o bloco explica para que servem ("Espera algo diferente do Focus?
  Escreva sua previsão e simule com ela. Os valores já publicados vêm do app.").
- "Nova previsão" abre o editor já com o índice.

## Previsão

`/previsoes/:id` mostra uma previsão.

- O subtítulo diz até quando há valores publicados ("CDI · valores publicados até
  23/12/2026; depois, a sua previsão").
- O gráfico separa "Publicado", "Sua previsão" e "Valor mantido", com uma
  legenda, e segue o gráfico da página do índice no restante.
- A tabela lista os valores depois do último publicado: o que se repete até a primeira
  mudança ("último valor publicado, até a primeira mudança"), cada mudança e, na
  última, que ela vale em diante.
- No IPCA, quando a primeira mudança começa depois do primeiro mês não publicado,
  um aviso diz que a última variação publicada se repete até ela.
- "Simulações com esta previsão" funciona como nas ofertas, com "Ver todas (N)".
- "Excluir" uma previsão em uso não pede confirmação: informa que é preciso
  escolher outra antes ("1 simulação usa esta previsão. Escolha outra previsão
  nela antes de excluí-la."), com link para as simulações. Sem uso, pede confirmação.
- Uma previsão inexistente ou excluída tem seu próprio estado.

## Editor

`/previsoes/nova?indice=CDI` e `/previsoes/:id/editar`. Um índice ausente ou
desconhecido leva a `/indices`. O índice não muda depois da criação.

- Uma previsão nova começa com os valores do Focus ("Começamos com o Focus de
  18/12/2026. Mude o que você espera diferente."), para que o usuário mude só o que
  pensa diferente. "Começar em branco" os troca por uma única linha vazia; no
  IPCA, ela já vem com o primeiro mês não publicado.
- Cada linha é uma mudança: "a partir de", com data (CDI e SELIC) ou MM/AAAA
  (IPCA), e o valor, em % ao ano ou % no mês. As linhas ficam em ordem de data ao
  salvar, e são no máximo 120. Uma previsão convertida de uma curva pode ter mais: ela pode ser renomeada, e mudar
  seus valores exige chegar a 120.
- "Começar em branco" e remover uma linha oferecem "Desfazer".
- Uma mudança em data que já tem valor publicado mostra "já passou". Não é erro.
- Uma data repetida é apontada na própria linha.
- Um texto abaixo das linhas diz o que vale fora delas: no CDI e na SELIC, "A taxa publicada
  (13,65% a.a.) vale até a próxima mudança. A última vale em diante."; no IPCA, "Até a primeira mudança vale o último valor
  publicado (0,36% no mês). A última vale em diante.".
- No IPCA, começar depois do primeiro mês não publicado mostra um aviso com
  "Começar em MM/AAAA", que corrige em um clique. O aviso não impede salvar.
- Ao editar, enquanto as mudanças diferem das salvas, o editor informa quantas
  simulações serão recalculadas. Mudar só o nome não mostra o aviso.
- Alterações não salvas são confirmadas antes de sair. Se a previsão foi alterada
  em outro lugar, salvar avisa, mantém o que foi digitado e oferece "Recarregar".
- No celular, cada linha mantém data e valor lado a lado, com a unidade no
  título da coluna.

## Na simulação

A escolha da previsão, na simulação, está em [Telas de Simulações](./simulations.md).
