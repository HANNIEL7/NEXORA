# Nexora

Aplicação web de gestão para pequenos comércios. Reúne vendas, estoque, previsão de demanda e um chat que responde perguntas sobre a operação usando os dados da empresa.

> **Estado do produto:** projeto demonstrativo. Os cadastros feitos no onboarding recebem dados de demonstração; não há integração real com PDV, ERP ou planilhas.

## Índice

- [Funcionalidades](#funcionalidades)
- [Tecnologias e arquitetura](#tecnologias-e-arquitetura)
- [Requisitos e instalação](#requisitos-e-instalação)
- [Configuração](#configuração)
- [Executar localmente](#executar-localmente)
- [Conta de demonstração](#conta-de-demonstração)
- [Chat Nexora IA](#chat-nexora-ia)
- [API](#api)
- [Dados e persistência](#dados-e-persistência)
- [Testes e validação](#testes-e-validação)
- [Limitações conhecidas](#limitações-conhecidas)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Site de documentação (GitHub Pages)](https://hanniel7.github.io/NEXORA/)
- [Documentação Técnica Nexora (PDF)](./docs/Documentacao-Tecnica-Nexora.pdf)
- [Guias complementares](./docs/README.md)

## Funcionalidades

| Área | O que oferece |
|---|---|
| Autenticação | Cadastro, login, sessão JWT e onboarding de uma empresa. |
| Dashboard | KPIs de vendas e estoque, gráfico histórico/projetado, insight e alertas. |
| Estoque | Consulta, busca, filtros, contagem, cadastro de produtos, pedidos de reposição, recebimento de pedidos e exportação CSV. Após uma contagem, o status é recalculado conforme o estoque mínimo e os dias de cobertura. |
| Previsão | Projeção de demanda por produto e agregado, horizontes de 7, 15 ou 30 dias, filtros, precisão medida por backtest, gráfico com tooltip por data e exportação de relatório PDF com identidade visual Nexora. |
| Vendas | Resumo por período, série diária, produtos mais vendidos, baixo giro, insights e exportação CSV. |
| Nexora IA | Conversas persistentes sobre compras, estoque baixo, produtos, vendas, itens parados e previsão; seleção de fontes por mensagem, produto em foco, painéis recolhíveis e sugestões de reposição que exigem confirmação. |
| Preferências da IA | Perfil de cobertura, tom, exibição de fontes/confiança, ações rápidas, ativação do Copilot e retenção do histórico. |

As páginas Mercado, Recomendações, Relatórios, Alertas e Configurações ainda não foram desenvolvidas e exibem a mensagem **EM DESENVOLVIMENTO**. Alertas também aparecem no dashboard e na navegação.

## Tecnologias e arquitetura

- **Frontend:** React 19, TypeScript, Vite 8, React Router e Vitest.
- **Backend:** NestJS 12, TypeScript, TypeORM e Jest.
- **Persistência local:** SQLite com `better-sqlite3`.
- **Autenticação:** JWT Bearer; as rotas privadas são protegidas por um guard global.
- **Previsão:** Holt-Winters aditivo com sazonalidade semanal e backtest de 14 dias. Sem vendas no período avaliado, a precisão é 0% (não 100%); sem histórico, o insight pede o registro de vendas em vez de afirmar uma tendência.
- **IA generativa opcional:** API de mensagens da Anthropic. Sem chave ou se a chamada exceder 8 segundos, o texto usa o motor estatístico/local determinístico.

O sistema usa um **monólito modular em um monorepo npm**: frontend e API são pacotes separados, mas a API executa como uma única aplicação NestJS, organizada por domínios de negócio. Não é uma arquitetura de microsserviços.

```text
Navegador (React)
  └── /api (proxy do Vite em desenvolvimento)
        └── API REST NestJS
              ├── autenticação JWT e isolamento por empresa
              ├── serviços de vendas, estoque e previsão
              ├── SQLite via TypeORM
              └── chat: snapshot de dados → motor local ou Anthropic → validação final
```

O Vite encaminha `/api` para `http://localhost:3001`. A API usa `businessId` extraído do JWT para escopar os dados da empresa autenticada.
O documento [ARQUITETURA.md](./docs/ARQUITETURA.md) detalha as camadas, componentes e integrações.

## Requisitos e instalação

- Node.js compatível com Vite 8 (20.19+ ou 22.12+) e npm.
- Para os testes de navegador opcionais: Python, Playwright para Python e Chromium.

Na raiz do projeto:

```bash
npm ci
```

## Configuração

A aplicação pode ser executada sem chave de IA generativa. Para personalizar a API, copie o exemplo:

```bash
cp apps/api/.env.example apps/api/.env
```

Variáveis disponíveis:

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3001` | Porta da API. |
| `DB_PATH` | `nexora.sqlite` | Caminho do arquivo SQLite, relativo ao diretório da API quando relativo. |
| `JWT_SECRET` | `dev-secret-troque-em-producao` | Segredo de assinatura dos tokens. Defina um valor forte e privado fora do ambiente local. |
| `WEB_ORIGIN` | CORS aberto se omitido | Uma ou mais origens permitidas, separadas por vírgula. No desenvolvimento, use `http://localhost:5173`. |
| `ANTHROPIC_API_KEY` | não definido | Opcional. Habilita respostas generativas do chat e insights que usam Anthropic. |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | Modelo enviado à API Anthropic quando a chave está configurada. |

O arquivo `.env` e arquivos SQLite são ignorados pelo Git. Nunca inclua chaves ou segredos reais no repositório.

## Executar localmente

Abra dois terminais na raiz:

```bash
# Terminal 1: API em http://localhost:3001/api
npm run api
```

```bash
# Terminal 2: interface em http://localhost:5173
npm run web
```

Na inicialização, a API cria as tabelas e, se o banco ainda não tiver empresas, popula a conta de demonstração e seus dados. O frontend usa o proxy do Vite, portanto não é necessário configurar CORS para o fluxo local padrão.

### Acessar pelo celular na rede local

Não é necessário fazer deploy. Conecte o celular e o computador à mesma rede Wi-Fi e mantenha a API rodando no primeiro terminal. No segundo terminal, inicie o frontend aceitando conexões da rede:

```bash
npm run web:lan
```

No navegador do celular, abra `http://IP_DO_COMPUTADOR:5173` (por exemplo, `http://192.168.10.150:5173`). Para descobrir o IP local, use `hostname -I` no Linux, `ipconfig` no Windows ou `ipconfig getifaddr en0` no macOS. O endereço pode mudar quando o roteador renovar a conexão. Se a página não abrir, confirme que ambos estão na mesma Wi-Fi e permita conexões de entrada na porta `5173` no firewall do computador. A API continua sendo acessada pelo proxy local do frontend; não é necessário expor a porta `3001` ao celular.

## Conta de demonstração

| Campo | Valor |
|---|---|
| E-mail | `jose@mercadinhosaojose.com.br` |
| Senha | `nexora123` |

O conjunto de demonstração contém 14 produtos e até 120 dias de vendas gerados com semente fixa. Ao cadastrar uma nova conta, concluir o onboarding com qualquer opção disponível também carrega dados demonstrativos para a nova empresa; isso não importa dados de PDV, ERP ou planilha.

## Chat Nexora IA

### Fluxo de resposta

1. A interface permite selecionar as fontes de vendas, estoque, calendário e previsão para cada pergunta e indicar um produto em foco.
2. A API monta um snapshot filtrado pelas fontes selecionadas antes de chamar o motor local ou a Anthropic; campos de fontes desmarcadas não são incluídos nos dados enviados ao modelo. Ao mudar a seleção, mensagens de turnos anteriores com outro conjunto de fontes não entram no contexto generativo.
3. Se `ANTHROPIC_API_KEY` estiver definida, a API envia o snapshot selecionado, a pergunta e até oito mensagens anteriores à Anthropic para redigir a resposta.
4. Sem chave ou se a chamada generativa falhar, um motor local determinístico responde por regras e dados do snapshot.
5. A resposta passa por validação: cartões apontam apenas produtos existentes; ações só são aceitas quando há reposição sugerida; quantidades inválidas são corrigidas e quantidades válidas são limitadas a até 150% da sugestão.
6. A interface exibe as ações pendentes. **Nenhum pedido é criado até que o usuário selecione e confirme a execução.**

Quando a integração Anthropic estiver habilitada, somente as informações das fontes selecionadas contidas no snapshot, a pergunta e o histórico recente são transmitidos ao serviço externo. Avalie essa transferência antes de usar dados reais. O histórico de conversas e o painel de contexto podem ser recolhidos; cartões de produto e o seletor de foco ajudam a orientar perguntas subsequentes.

### Perguntas sugeridas

- “O que devo comprar esta semana?”
- “Quais produtos estão com estoque baixo?”
- “Quais produtos estão parados?”
- “Como foram as vendas dos últimos 30 dias?”
- “Qual a previsão de demanda para os próximos dias?”
- Perguntas sobre produtos cadastrados, por exemplo: “Como está o feijão?”

O motor local reconhece intenções de produto, compras/reposição, consulta geral de estoque e itens em risco, itens parados, vendas, previsão e resumo. Perguntas fora dessas categorias recebem um resumo geral; respostas livres dependem da integração generativa.

### Preferências

- **Perfil de decisão:** conservador (21 dias), equilibrado (14 dias) ou econômico (7 dias) de cobertura-alvo; afeta pedidos sugeridos em outras áreas também.
- **Tom:** direto ou analítico.
- **Transparência:** mostrar/ocultar confiança e fontes.
- **Ações rápidas:** habilitar/desabilitar sugestões de reposição no chat.
- **Copilot operacional:** quando desligado, novas perguntas são recusadas.
- **Retenção:** 30, 60, 90 ou 365 dias sem atividade; o padrão é 60 dias. Também é possível apagar todo o histórico manualmente.
- **Limite de envio:** 20 mensagens por minuto por empresa.

## API

Todas as rotas são prefixadas por `/api`. Exceto cadastro e login, as rotas exigem `Authorization: Bearer <token>`.

| Grupo | Rotas principais |
|---|---|
| Autenticação | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/onboarding` |
| Dashboard e alertas | `GET /dashboard`, `GET /alerts`, `DELETE /alerts/:key` |
| Estoque | `GET /inventory`, `/inventory/summary`, `/inventory/categories`, `/inventory/orders`, `/inventory/export.csv`; `POST /inventory`; `PATCH /inventory/:id/count`; `POST /inventory/:id/replenish`; `POST /inventory/orders/:orderId/receive` |
| Vendas | `GET /sales/summary`, `/sales/daily`, `/sales/top`, `/sales/slow`, `/sales/insight`, `/sales/export.csv` |
| Previsão | `GET /forecast/overview`, `/forecast/products`, `/forecast/insight` |
| Configuração da IA | `GET /ai/settings`, `PUT /ai/settings`, `POST /ai/settings/reset`, `POST /ai/analyze`, `GET /ai/data-summary` |
| Chat | `GET /chat/conversations`, `POST /chat/conversations`, `GET/PATCH/DELETE /chat/conversations/:id`, `POST /chat/conversations/:id/messages`, `POST /chat/conversations/:id/actions/execute`, `DELETE /chat/history`, `GET /chat/context`, `GET /chat/product/:id` |

Parâmetros comuns incluem período (`days`), horizonte de previsão (`horizon`), filtros e paginação de estoque, e busca de conversas (`q`). Os DTOs validam e transformam as entradas da API.

O envio de mensagem do chat aceita `text` e, opcionalmente, `sources` (chaves `vendas`, `estoque`, `calendario`, `previsao`) e `focusProductId`. Clientes antigos que omitirem `sources` continuam usando todas as fontes.

## Dados e persistência

As entidades incluem empresas, usuários, produtos, vendas diárias, pedidos de reposição, alertas dispensados, preferências de IA, conversas, mensagens e ações do chat. Todas as consultas operacionais são limitadas à empresa identificada no JWT.

O arquivo padrão `apps/api/nexora.sqlite` é local e descartável. Para recriar os dados demonstrativos, pare a API e execute:

```bash
npm run reset-db -w @nexora/api
```

> **Atenção:** esse comando apaga o banco SQLite local e os dados nele. Não o execute em uma base que precise ser preservada.

## Testes e validação

Com as dependências instaladas, na raiz:

```bash
npm run api:test       # Jest: testes da API
npm run web:test       # Vitest: testes do frontend
npm run web:build      # Type-check e build de produção do frontend
npm run api:test && npm run web:test
```

Build da API:

```bash
npm run build -w @nexora/api
```

Há scripts de smoke test com Playwright em `e2e/`. Eles pressupõem API e frontend em execução e Chromium instalado; o `e2e/smoke-chat.py` apaga o histórico de chat ao final, então execute-o somente com uma base de teste/demonstração que possa ser alterada.

## Limitações conhecidas

- A integração generativa depende de chave Anthropic, acesso de rede e modelo disponível. Sem ela, o motor local cobre as intenções descritas acima. Testes automatizados simulam a chamada; a resposta real da Anthropic depende de configuração externa.
- O motor de previsão usa sazonalidade semanal; feriados e efeitos de início de mês não são tratados pelo modelo.
- PDV, ERP, importação real de planilhas/notas fiscais, voz, anexos e fornecedores cadastrados não estão implementados.
- Sugestões de combos exigiriam dados por cupom; os dados atuais não permitem reconstruir cestas reais.
- O “ticket médio” dos dados demonstrativos é aproximado. Há apenas agregados diários de vendas.
- O banco SQLite, `synchronize: true`, segredo JWT padrão e ausência de proteção contra tentativas repetidas de login são adequados apenas para desenvolvimento/demonstração; não são uma configuração de produção.
- O texto do chat generativo não é uma fonte de verdade. Confira dados e pedidos antes de tomar decisões comerciais.

## Estrutura do projeto

```text
.
|-- .gitignore
|-- .tsupgrader/
|   `-- runtime-validation/
|       `-- eval-plan.json
|-- README.md
|-- apps/
|   |-- api/
|   |   |-- src/
|   |   |   |-- app.module.ts  # composicao da API
|   |   |   |-- main.ts        # inicializacao HTTP e prefixo /api
|   |   |   |-- ai/            # preferencias e configuracoes da IA
|   |   |   |-- auth/          # cadastro, login, JWT e onboarding
|   |   |   |-- chat/          # conversas, motor local e Anthropic
|   |   |   |-- common/        # autenticacao, calendario e regras comuns
|   |   |   |-- dashboard/     # KPIs e alertas
|   |   |   |-- database/      # entidades TypeORM e dados de demonstracao
|   |   |   |-- forecast/      # previsao e insights
|   |   |   |-- inventory/     # produtos, estoque e reposicao
|   |   |   `-- sales/         # agregacoes e relatorios de vendas
|   |   |-- .env.example
|   |   |-- jest.config.js
|   |   |-- nest-cli.json
|   |   |-- package.json
|   |   |-- package-lock.json
|   |   `-- tsconfig.json
|   `-- web/
|       |-- index.html
|       |-- src/
|       |   |-- App.tsx        # rotas e protecao de telas
|       |   |-- main.tsx       # entrada React
|       |   |-- components/    # layout e componentes reutilizaveis
|       |   |-- lib/           # cliente da API, sessao, tipos e formatacao
|       |   |-- pages/         # telas da aplicacao
|       |   `-- styles/        # estilos e tokens visuais
|       |-- package.json
|       |-- tsconfig.json
|       `-- vite.config.ts
|-- docs/
|   |-- README.md
|   |-- ARQUITETURA.md
|   `-- GUIA-CHAT-IA.md
|-- e2e/
|   |-- smoke.py
|   |-- smoke-2b.py
|   `-- smoke-chat.py
|-- package.json
`-- package-lock.json
```

`apps/api` e `apps/web` são os workspaces definidos no `package.json` da raiz. Para manter a instalação consistente, use os comandos de instalação e execução a partir da raiz; os diretórios `node_modules`, arquivos SQLite e saídas de build são artefatos locais e não fazem parte da estrutura versionada. O lockfile atualmente presente em `apps/api` foi mantido, assim como os caminhos existentes, para evitar mudanças que possam interromper fluxos locais.
