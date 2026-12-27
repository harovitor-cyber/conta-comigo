# Conta Comigo | Comparação das consultas de lançamentos

**Com 100 contas simultâneas e 200 lançamentos por conta distribuídos em dez meses, a consulta mensal retornou 90% menos documentos.** Em três comparações, a mediana dos tempos P95 para receber os dados do painel passou de 7,71 s para 5,65 s, uma queda de 27%. O P95 é o tempo em que 95% do grupo completou uma etapa.

| Cenário com 100 sessões | Histórico completo | Apenas o mês |
|---|---:|---:|
| Documentos recebidos no início, com 20 dos 200 registros no mês | 20.000 | 2.000 |
| P95 de leitura em três rodadas | 7,49 / 7,71 / 14,11 s | 5,65 / 4,40 / 6,39 s |
| Documentos recebidos com os 200 registros no mês | 20.000 | 20.000 |
| P95 de leitura no par com os 200 registros no mesmo mês | 10,87 s | 10,37 s |

As 3.085 sessões dos 25 grupos, somando as duas consultas, concluíram o fluxo sem falhas de etapa. No pico, 400 contas abriram o painel juntas, com 20 registros cada. O P95 foi de 20,58 s, ante 11,31 s no teste local anterior. Houve avisos de demora na comunicação com o emulador. O resultado mostra lentidão e não serve como estimativa da capacidade da hospedagem.

## Onde há ganho

O Firestore agora retorna somente o intervalo do mês escolhido. O app reaproveita os registros inalterados, calcula os totais do mês inteiro e mostra o histórico em grupos de 25. Um filtro ou uma busca considera o mês inteiro. A exibição em grupos reduz o trabalho da tela. Ela não diminui a quantidade de documentos dentro do mês.

Quando todos os lançamentos pertencem ao mesmo mês, não houve economia de documentos. A variação entre rodadas é grande demais para afirmar um ganho consistente nesse cenário. O teste de 100 sessões com os 200 registros no mesmo mês levou 10,28 s na série mes200, contra 5,81 s no teste anterior. Use as comparações pareadas acima para separar o efeito da consulta das diferenças entre execuções.

## Medições

Histórico e mês indicam registros por conta. Recebidos é a soma dos documentos do primeiro resultado do servidor. Os tempos são P95 em segundos, por etapa. Para as gravações, a tabela usa o pior P95 entre ciclos.

| Série | Consulta | Sessões | Histórico | Mês | Ciclos | Recebidos | Painel | Despesa | Investimento | Concluídas |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| antes1 | anterior | 50 | 200 | 20 | 2 | 10000 | 2,99 | 1,67 | 0,34 | 50 |
| antes1 | anterior | 100 | 200 | 20 | 2 | 20000 | 7,49 | 4,79 | 0,86 | 100 |
| depois1 | mensal | 50 | 200 | 20 | 2 | 1000 | 2,15 | 1,02 | 0,30 | 50 |
| depois1 | mensal | 100 | 200 | 20 | 2 | 2000 | 5,65 | 3,64 | 0,66 | 100 |
| depois2 | mensal | 100 | 200 | 20 | 2 | 2000 | 4,40 | 2,61 | 0,56 | 100 |
| antes2 | anterior | 100 | 200 | 20 | 2 | 20000 | 7,71 | 3,12 | 0,70 | 100 |
| antes3 | anterior | 100 | 200 | 20 | 2 | 20000 | 14,11 | 6,81 | 1,20 | 100 |
| depois3 | mensal | 100 | 200 | 20 | 2 | 2000 | 6,39 | 3,52 | 0,86 | 100 |
| densoA | anterior | 100 | 200 | 200 | 2 | 20000 | 10,87 | 5,05 | 1,02 | 100 |
| densoB | mensal | 100 | 200 | 200 | 2 | 20000 | 10,37 | 5,31 | 0,95 | 100 |
| mes20 | mensal | 10 | 20 | 20 | 2 | 200 | 0,41 | 0,22 | 0,08 | 10 |
| mes20 | mensal | 50 | 20 | 20 | 2 | 1000 | 1,34 | 0,43 | 0,19 | 50 |
| mes20 | mensal | 100 | 20 | 20 | 2 | 2000 | 2,41 | 1,42 | 0,37 | 100 |
| mes20 | mensal | 150 | 20 | 20 | 2 | 3000 | 5,10 | 1,55 | 0,54 | 150 |
| mes20 | mensal | 200 | 20 | 20 | 2 | 4000 | 5,87 | 2,84 | 0,81 | 200 |
| mes200 | mensal | 50 | 200 | 200 | 2 | 10000 | 3,84 | 3,48 | 0,77 | 50 |
| mes200 | mensal | 100 | 200 | 200 | 2 | 20000 | 10,28 | 4,32 | 0,86 | 100 |
| repetir | mensal | 100 | 20 | 20 | 2 | 2000 | 2,68 | 0,86 | 0,38 | 100 |
| repetir | mensal | 125 | 20 | 20 | 2 | 2500 | 3,19 | 1,42 | 0,82 | 125 |
| repetir | mensal | 150 | 20 | 20 | 2 | 3000 | 4,40 | 2,10 | 0,95 | 150 |
| duracao | mensal | 100 | 20 | 20 | 10 | 2000 | 3,86 | 1,17 | 0,53 | 100 |
| pico | mensal | 250 | 20 | 20 | 2 | 5000 | 9,16 | 3,42 | 1,20 | 250 |
| pico | mensal | 300 | 20 | 20 | 2 | 6000 | 11,84 | 6,05 | 1,61 | 300 |
| maximo | mensal | 400 | 20 | 20 | 2 | 8000 | 20,58 | 7,92 | 2,15 | 400 |
| completo | mensal | 100 | 20 | 20 | 2 | 2000 | 3,94 | 1,49 | 0,57 | 100 |

## Método e limites

- Cada série rodou em emuladores novos com duas sessões de aquecimento excluídas. Os pares antes1/depois1, antes2/depois2 e antes3/depois3 comparam as duas consultas. No segundo par, a consulta mensal rodou primeiro. O par densoA/densoB concentrou todo o histórico no mesmo mês.
- A opção anterior reproduz a consulta sem limite de data e filtra no cliente. A opção mensal usa a mesma consulta de intervalo do app. A etapa painel começa depois do login e termina com o primeiro resultado do servidor. O volume recebido não é uma medição de faturamento.
- Os grupos sincronizaram login, consulta de lançamentos, abertura de investimentos e ciclos de gravação de uma despesa e um investimento. Cada sessão conferiu seus próprios registros, valores e saldo mensal. O cenário de carga não enviou arquivos. Os comprovantes e sua proteção foram verificados em testes funcionais separados.
- As últimas séries antes3, depois3, densoA, densoB e completo já usaram as regras de comprovantes e a nova gravação em lote, sempre sem anexo. Cada par usou a mesma versão de gravação nos dois lados.
- Node.js 24, Firebase JS 13.5.1, Firebase CLI 16.0.1, Java 25 e emulador do Firestore 1.23.0 no mesmo computador. Não foram medidas a renderização, a rede pública nem a capacidade do Firebase hospedado. Os tempos dependem da carga da máquina. Veja como repetir no [README](../README.md#teste-de-carga-local).
