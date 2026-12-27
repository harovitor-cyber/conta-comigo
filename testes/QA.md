# QA do Conta Comigo

O foco desta rodada foi conferir se os relatórios batem com o saldo, se a recorrência pode gerar duplicatas e se a restauração preserva o que já existe. Os testes usam contas e valores fictícios.

## Resultado da versão inicial

**9 testes automatizados aprovados, sem falhas ou testes ignorados.** A análise estática e a compilação de produção também passaram. Ambiente local com Node.js 24, Java 25 e emuladores de Authentication e Firestore. Consulte as [instruções de execução](../README.md#testes-funcionais).

| Caso | Ação | Resultado conferido |
| --- | --- | --- |
| CT01 | Alterar o mês, os valores e a ordem dos lançamentos | A lista, os totais e as categorias acompanharam as mudanças |
| CT02 | Escolher um PDF com conteúdo incompatível, um PDF grande e uma foto acima do limite | A seleção foi recusada |
| CT03 | Editar o lançamento e manter, trocar e remover o anexo | A alteração preservou a associação e o acesso ficou restrito ao titular |
| CT04 | Apurar janeiro com 82 linhas e registros nas duas fronteiras do mês | Receitas de R$ 4.050,00, despesas de R$ 546,50 e saldo de R$ 3.503,50 |
| CT05 | Exportar Excel com acentos, símbolos e descrição iniciada por sinal de igual | A descrição ficou como texto, a última despesa como número negativo e a data como data |
| CT06 | Gerar PDF com descrição longa e múltiplas páginas | O PDF abriu, com três páginas no conjunto de 82 lançamentos |
| CT07 | Calcular o dia 31 em fevereiro, incluindo ano bissexto, e pausar | Vencimentos em 28 ou 29 e nenhuma ocorrência durante a pausa |
| CT08 | Processar a mesma despesa em duas sessões e tentar ler com outra conta e com e-mail pendente | Dois meses geraram dois registros ao todo. O banco recusou os acessos e os campos inválidos |
| CT09 | Excluir um registro com comprovante, alterar outro e restaurar duas vezes | O anexo voltou, a edição foi mantida e a segunda importação inseriu zero itens. A recorrência recuperada ficou pausada |

Os testes estão em [lançamentos](lancamentos.mjs), [comprovantes](comprovantes.mjs), [exportação](exportacao.mjs) e [planejamento e backup](planejamento.mjs). A estrutura da planilha e o PDF também foram conferidos com leitores independentes, openpyxl e PyMuPDF. A validação da planilha não incluiu a abertura no Excel para desktop.

## Roteiro manual reproduzível

1. Inicie a [demonstração](../README.md#experimentar-sem-criar-conta). Confira cinco lançamentos e saldo de R$ 2.561,60.
2. Abra **Exportar**. No mês anterior, confira três lançamentos e R$ 2.116,30. Volte mais um mês e verifique se o botão fica desativado. Escolha o mês atual e baixe os dois formatos.
3. Em **Planejar**, defina limite de R$ 2.200,00. Restam R$ 511,60. Crie uma meta de R$ 3.000,00 com R$ 1.250,00 já guardados. O saldo permanece igual.
4. Cadastre uma despesa fixa de R$ 99,90 com vencimento hoje. O saldo passa a R$ 2.461,70, o limite disponível para R$ 411,70 e a diferença de saldo frente ao mês anterior para R$ 345,40.
5. Alterne o tema em **Minha conta** e baixe uma cópia em **Backup e restauração**.

Roteiro conferido no navegador. As [telas de planejamento](../docs/planejar.jpg) e [exportação](../docs/mobile.jpg) são capturas da demonstração. A largura da página foi verificada em 320 e 375 pixels em uma janela simulada. A instalação e o download em aparelhos físicos não foram testados nesta rodada.

## Relato de defeito CC-01 · Demonstração vazia no primeiro dia do mês

- **Impacto** — quem experimentava o projeto no primeiro dia via o painel vazio e não conseguia experimentar a exportação do mês atual.
- **Reprodução** — simular 1º de janeiro e calcular as cinco datas da demonstração subtraindo 1, 2, 3, 5 e 7 dias.
- **Esperado** — cinco exemplos dentro do mês aberto.
- **Observado** — os cinco exemplos caíam no mês anterior. A contagem para janeiro era zero.
- **Correção e reteste** — limitar as datas dos cinco exemplos ao primeiro dia do mês e criar exemplos separados para o período anterior. Na simulação de 1º de janeiro, a contagem passou de zero para cinco. A mudança afeta apenas a demonstração.

## Desempenho e escopo

O [relatório de carga](RESULTADOS.md) registra as medições anteriores da consulta mensal com emuladores. A série não mede as novas rotinas de planejamento, geração de arquivos ou restauração. O pico de sessões local não representa um limite de produção.
