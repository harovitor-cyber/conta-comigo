# Conta Comigo

Aplicação web para organizar receitas, gastos e investimentos pessoais. O painel mostra quanto sobrou no mês, como as despesas se distribuem e quanto ainda cabe no limite de gastos. Feita com React, TypeScript, Vite e Firebase, com instalação pelo navegador em dispositivos compatíveis.

![Visão geral do Conta Comigo com lançamentos fictícios e despesas por categoria](docs/visao.jpg)

[Planejamento no modo escuro](docs/planejar.jpg) · [Exportação no celular](docs/mobile.jpg) · [Portfólio de QA](testes/QA.md) · [Teste de carga](testes/RESULTADOS.md)

## Experimentar sem criar conta

Em uma cópia nova do repositório, use Node.js 24 e execute os comandos abaixo.

```sh
npm ci
npm run dev
```

Abra o endereço exibido no terminal. Sem a configuração do Firebase, o app apresenta dois meses de dados fictícios em memória. Recarregar a página apaga as alterações e os anexos da demonstração. Todas as imagens e relatórios deste repositório usam exemplos fictícios.

## Funcionalidades

- Criar conta e entrar com e-mail e senha. O botão de olho mostra ou oculta a senha. Ao criar uma conta, a lista de requisitos é atualizada enquanto você digita.
- Confirmar o e-mail de novos cadastros antes de acessar os lançamentos e investimentos.
- Recuperar o acesso por e-mail. No login, escolha **Esqueci minha senha**, confira o endereço e selecione **Enviar link de recuperação**. Abra o link enviado pelo Firebase para definir uma nova senha e volte ao login.
- Registrar receitas e despesas com valor, categoria, data e descrição.
- Digitar valores em centavos com formatação automática em reais. Digite `123456` para obter R$ 1.234,56. Ao colar, use o valor em reais, como `1.234,56` ou `150` para R$ 150,00.
- Ver saldo, entradas, saídas e despesas agrupadas por categoria no mês.
- Buscar, filtrar, editar e excluir lançamentos. Selecione um lançamento e escolha **Editar** para alterar os campos.
- Anexar, baixar, trocar ou remover um comprovante opcional por lançamento.
- Registrar onde investiu e o valor aplicado. A aba **Investimentos** é independente do saldo mensal.
- Escolher o mês e baixar o relatório em Excel ou PDF.
- Definir um limite por mês, registrar despesas fixas, acompanhar metas de economia e comparar meses em **Planejar**.
- Alternar entre os modos claro e escuro em **Minha conta**. A preferência fica neste navegador.
- Baixar um backup e recuperar registros ausentes na mesma conta.
- Abrir no celular e instalar pelo menu do navegador quando a plataforma oferecer essa opção.

## Exportar lançamentos

Em **Visão geral**, **Lançamentos** ou **Planejar**, selecione **Exportar**, escolha o mês e o formato e toque em **Baixar Excel** ou **Baixar PDF**. O mês do relatório pode ser diferente do mês que está na tela. A prévia mostra a quantidade de registros e o saldo. Em meses vazios o download fica desativado.

Os arquivos são gerados no dispositivo. Incluem todas as receitas e despesas do período, mesmo que a tela esteja filtrada ou paginada. Os valores saem visíveis. Uma coluna informa se existe comprovante. Anexos e investimentos ficam fora do relatório. No Excel, as despesas são negativas, as datas e os valores são editáveis e os totais refletem o momento da exportação. A fonte do PDF pode substituir emojis e caracteres fora do alfabeto latino por um ponto de interrogação.

Exemplos com cinco lançamentos e saldo de R$ 2.561,60 em [Excel](docs/exemplo.xlsx) e [PDF](docs/exemplo.pdf).

## Planejamento

- **Limite mensal** acompanha as despesas do mês selecionado e avisa quando o total ultrapassa o limite. O valor não bloqueia lançamentos.
- **Metas de economia** permitem atualizar manualmente o valor guardado. Metas e investimentos não alteram o saldo.
- **Despesas fixas** geram lançamentos ao abrir ou manter o app aberto, a partir do vencimento. A data segue o calendário do dispositivo. Se o dia escolhido não existir, vale o último dia do mês. O app registra despesas e não realiza pagamentos. Pausar ou excluir a recorrência preserva o histórico. Retomar desconsidera os meses anteriores.
- **Comparar meses** mostra receitas, despesas e saldo. A diferença é o mês do topo menos o mês escolhido para comparar.

Os documentos ficam em `users/{uid}/planning/{id}`. Cada recorrência tem uma próxima competência. O registro da despesa e o avanço do mês acontecem na mesma transação do Firestore, com um identificador estável para cada vencimento.

## Backup e restauração

Use **Minha conta → Backup e restauração**. A cópia JSON inclui todos os meses, investimentos, planejamento e comprovantes. O arquivo contém o identificador da conta, não inclui senha e **não é criptografado**. Guarde-o em local privado. O limite é de 64 MB. A leitura percorre o histórico e os comprovantes da conta, por isso pode consumir mais leituras do Firestore que a visualização mensal.

Escolha um arquivo da mesma conta, confira as quantidades e confirme a restauração. Somente identificadores ausentes são recuperados. As despesas fixas recuperadas ficam pausadas. Se a conexão falhar, repita a importação para concluir. A cópia é feita por coleção e pode refletir instantes diferentes se outra sessão estiver editando registros.

## Usar com sua própria conta

Se ainda não existir um arquivo `.env.local`, copie o modelo e preencha os valores do app Web conforme a seção **Preparar Firebase**.

```bash
cp .env.example .env.local
```

No PowerShell, a cópia equivalente é:

```powershell
Copy-Item .env.example .env.local
```

Depois inicie o servidor local:

```bash
npm run dev
```

Sem variáveis Firebase, o app abre com dados de demonstração em memória. Esses lançamentos não são salvos.

## Preparar Firebase

1. No [Console do Firebase](https://console.firebase.google.com/), crie um projeto e registre um app **Web**. O Firebase Hosting é opcional.
2. Em **Bancos de dados e armazenamento → Firestore**, crie o banco **Standard**, com ID `(default)`, em **modo de produção**. Escolha a região com cuidado, pois ela fica fixa depois da criação.
3. Em **Segurança → Authentication → Método de login**, habilite **E-mail/senha**. Em **Configurações → Ações do usuário**, mantenha a criação de contas ativada para permitir cadastro pelo app.
4. Em **Authentication → Configurações → Política de senha**, marque **Exigir a aplicação**. Para novas senhas, configure pelo menos 6 caracteres, incluindo uma letra maiúscula, uma minúscula e um caractere especial (por exemplo, `!`, `@` ou `#`). Deixe **Exigir caractere numérico** e **Forçar upgrade no login** desmarcados e salve. Assim, as contas existentes podem entrar com a senha atual. Se alterar a política, atualize também a validação em [src/password.ts](src/password.ts).
5. Em **Firestore → Regras**, publique o conteúdo de [firestore.rules](firestore.rules) no banco novo. Até a publicação, o modo de produção bloqueia o acesso do app.
6. Em **Configurações do projeto → Geral → Seus apps**, selecione o app Web. Copie os valores de `firebaseConfig` para as variáveis correspondentes de `.env.local` e reinicie o Vite.

| Campo do Firebase | Variável local |
| --- | --- |
| `apiKey` | `VITE_FIREBASE_API_KEY` |
| `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `VITE_FIREBASE_PROJECT_ID` |
| `storageBucket` | `VITE_FIREBASE_STORAGE_BUCKET` |
| `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
| `appId` | `VITE_FIREBASE_APP_ID` |

Use **Criar minha conta** na primeira visita. O Firebase Authentication cria o identificador da conta (UID) e envia um link em português. Abra o link e toque em **Já confirmei meu e-mail** no Conta Comigo. O app atualiza a sessão para que o Firestore reconheça a confirmação. Se necessário, confira a pasta de spam ou use **Reenviar e-mail**. O reenvio fica disponível um minuto após o envio. Para corrigir um endereço digitado errado, volte ao login e faça o cadastro com o endereço correto.

O app só inicia a leitura de lançamentos e investimentos depois de confirmar o acesso. As regras também validam o UID e a confirmação no servidor. Ao salvar o primeiro lançamento, o Firestore cria a coleção de movimentações automaticamente. Cada documento fica em `users/{uid}/transactions/{transactionId}`.

A recuperação usa [sendPasswordResetEmail](https://firebase.google.com/docs/auth/web/manage-users?hl=pt-br#send_a_password_reset_email) e a página de redefinição do Firebase. O aplicativo solicita o e-mail em português do Brasil e mostra a mesma confirmação para endereços cadastrados e desconhecidos.

Os investimentos ficam em `users/{uid}/investments/{investmentId}`. Cada registro contém o destino (`place`), o valor em centavos (`amountCents`) e a data de criação no servidor (`createdAt`). O app mantém os valores informados sem calcular rendimentos.

### Histórico e comprovantes

O painel consulta o mês selecionado. Os totais e a busca consideram todos os registros do mês, mesmo quando a tela mostra apenas os primeiros 25. Se a edição mudar a data para outro mês, o app abre o mês de destino.

Selecione **Anexar arquivo** ao criar ou editar. O app aceita PDF de até 900 KB e imagens JPG, PNG ou WebP de até 12 MB. Imagens acima de 900 KB são reduzidas no aparelho para caber no limite de armazenamento. Se a redução falhar, escolha uma imagem menor. Para documentos cuja fidelidade seja importante, guarde o original.

O lançamento contém apenas um indicador do anexo. O arquivo fica em `users/{uid}/receipts/{transactionId}` no Firestore e é buscado ao baixar o comprovante ou gerar um backup. O lançamento e o anexo são gravados ou excluídos em conjunto. Alterar apenas um campo preserva o arquivo. Publique a versão correspondente de [firestore.rules](firestore.rules) antes de usar anexos em um projeto próprio.

### Transição de contas preexistentes

Em um projeto novo, não é necessário criar exceções. Em um projeto que já tem contas, antes de publicar as novas regras, confira quais titulares precisam manter acesso até a confirmação. Somente o administrador pelo console pode cadastrar o documento `legacyAccess/{uid}` com `enabled` do tipo booleano e valor `true`. Não inclua endereços ou identificadores reais no código. Cada conta pode consultar somente o próprio documento de transição. O aplicativo não pode listar, criar, alterar ou excluir essas permissões.

A permissão não muda o status do e-mail no Firebase Authentication. Para encerrar uma transição, primeiro confirme a verificação do endereço no Authentication e a atualização da sessão do titular. Depois, altere `enabled` para `false` no console e confira o login.

## Publicar no GitHub e Vercel

Para compartilhar o código, mantenha o arquivo `.env.example` vazio e a configuração pessoal em `.env.local`, que o Git ignora. Antes de publicar, confira os arquivos incluídos no commit. Use somente dados fictícios nas imagens e exemplos. Guarde chaves de contas de serviço, exportações e comprovantes reais fora do repositório.

Para apresentar uma demonstração pública, gere o site sem as variáveis do Firebase. Para o uso pessoal com dados persistentes, configure uma implantação separada. A configuração web é visível no navegador. As [regras de segurança do Firebase](https://firebase.google.com/docs/projects/api-keys?hl=pt-br) controlam o acesso aos dados.

### Publicação automática pela Vercel

O projeto usa a integração oficial da Vercel com o GitHub. Cada envio para `main`, inclusive ao concluir um pull request, inicia a publicação de produção. Alterações que estão apenas no computador ainda não chegam ao site.

Para configurar uma cópia do projeto, siga estes passos na Vercel.

1. Em **Build and Deployment**, escolha **Vite**. O comando `npm run build` gera a pasta `dist`.
2. Em **Environment Variables**, cadastre as seis variáveis `VITE_FIREBASE_*` do seu projeto Firebase em **Production**. Deixe **Preview** sem essas variáveis para testar outras branches com os dados fictícios.
3. Em **Git**, conecte o repositório desejado. Em **Environments → Production**, confira se **Branch Tracking** aponta para `main` e se a atribuição automática de domínios está ativa.
4. Após um envio, abra **Deployments** e confira se a publicação corresponde ao commit do GitHub, está em **Production** e chegou a **Ready**. Abra o domínio principal e verifique se a tela de login aparece.

A integração publica o aplicativo web. Alterações em `firestore.rules` precisam ser publicadas separadamente no Firebase.

Para um domínio gerenciado na Cloudflare, adicione o domínio na Vercel e crie na Cloudflare os registros DNS indicados pela Vercel. Se usar Cloudflare somente para DNS, deixe esses registros como **DNS only**.

### Aviso de nova versão

O Conta Comigo verifica se há novidades ao abrir, ao voltar para o app, quando a conexão retorna e a cada cinco minutos com a tela ativa. Se o app já estava aberto antes da primeira publicação desse recurso, recarregue a página uma vez para ativá-lo.

Quando aparece **Nova atualização disponível**, toque em **Atualizar agora** para carregar a nova versão ou em **Mais tarde** para dispensar o aviso dessa versão enquanto a página estiver aberta. O aviso fica oculto durante a edição de um lançamento. Antes de recarregar, o app aguarda as gravações pendentes no Firestore e confirma que a versão está disponível. Se a consulta falhar, você pode tentar de novo.

Para verificar na hora, abra **Minha conta → Verificar atualizações**. Isso também permite rever uma atualização adiada. A cada mudança, o app guarda no aparelho apenas o identificador da versão carregada, após conferi-lo com o servidor.

O aviso **Conta Comigo atualizado com sucesso!** aparece uma vez quando uma nova versão é carregada, inclusive ao reabrir o app pelo ícone. Toque em **Entendi** para fechar. O primeiro acesso estabelece a versão inicial sem mostrar a confirmação. Se o aparelho bloquear ou apagar o armazenamento local, o app pode deixar de reconhecer a troca de versão.

Cada compilação grava o mesmo identificador no HTML e em `/version.json`. O identificador depende dos arquivos do app. Uma alteração apenas no README não gera aviso. Para testar a verificação localmente, use `npm run build` e `npm run preview`.

## Scripts

- `npm run dev` — servidor de desenvolvimento.
- `npm run build` — gerar a versão de produção.
- `npm run preview` — abrir localmente a versão gerada.
- `npm run lint` — análise estática do código.

## Testes funcionais

Com Node.js 24 e Java 25 instalados, rode os testes nos emuladores locais.

```sh
npx firebase-tools@16.0.1 emulators:exec --project demo-conta-comigo --config firebase.carga.json --only auth,firestore "npm test"
```

Veja o [relatório de QA e casos de teste](testes/QA.md). Para executar somente os testes de exportação, use `node --test testes/exportacao.mjs` sem precisar dos emuladores.

Para testar a consulta de versões sem os emuladores, use `node --test testes/atualizacoes.mjs`.

## Teste de carga local

O [roteiro de carga](testes/carga.mjs) usa o SDK do Firebase e o arquivo `firestore.rules` deste projeto. Ele cria contas fictícias já confirmadas no Authentication local. Nenhum e-mail é enviado. Os dados ficam nos emuladores e são descartados quando o comando termina.

Com as dependências do app instaladas, use Node.js 24 e Java 25 disponíveis no terminal. Execute na raiz do projeto.

```sh
npx firebase-tools@16.0.1 emulators:exec --project demo-conta-comigo --config firebase.carga.json --only auth,firestore "node testes/carga.mjs 10,50,100 20 2"
```

Os três primeiros argumentos são os tamanhos dos grupos, a quantidade inicial de lançamentos por conta (número par) e os ciclos de gravação por usuário. Os grupos rodam um após o outro. Em cada grupo, as contas entram juntas, abrem o painel e os investimentos e mantêm as duas consultas ativas. Cada ciclo salva uma despesa e um investimento. A conferência final compara os registros e o saldo de cada conta.

Para comparar consultas, substitua o trecho entre aspas por `node testes/carga.mjs 100 200 2 20 anterior` e repita com `node testes/carga.mjs 100 200 2 20 mensal`. O quarto argumento indica quantos lançamentos há no mês selecionado e o quinto escolhe a consulta. Veja as [medições e limitações](testes/RESULTADOS.md).

Cada linha `RESULT` informa quantas sessões concluíram a conferência e traz os tempos em milissegundos. Descarte o aquecimento (`warmup: true`). `p95` é o tempo em que 95% do grupo concluiu a etapa. Compare as etapas separadamente. Os tempos incluem o computador que gera a carga e os emuladores locais. O teste não mede a tela no celular nem a capacidade do Firebase em produção.
