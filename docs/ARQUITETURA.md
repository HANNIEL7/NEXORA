# Arquitetura da Nexora

Este documento descreve a arquitetura existente da Nexora e as dependências entre suas partes. A aplicação é um monorepo npm com uma SPA React e uma API NestJS organizada como monólito modular.

## Visão Geral da Arquitetura

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph Client["Cliente"]
        Browser["Navegador"]
    end
    subgraph Web["Apresentacao - React 19"]
        SPA["SPA com React Router"]
        ViteProxy["Vite proxy /api"]
    end
    subgraph Backend["API e regras de negocio - NestJS 12"]
        REST["API REST /api"]
        Guard["Guard global JWT"]
        Services["Servicos por dominio"]
        Chat["Servico de chat"]
        LocalEngine["Motor local e validacao"]
    end
    subgraph Persistence["Persistencia"]
        TypeORM["TypeORM"]
        SQLite[("SQLite better-sqlite3")]
    end
    subgraph External["Integracao externa opcional"]
        Anthropic["Anthropic Messages API"]
    end

    Browser -->|"usa a aplicacao"| SPA
    SPA -->|"chamadas /api"| ViteProxy
    ViteProxy -->|"proxy em desenvolvimento"| REST
    REST -->|"validacao e autorizacao"| Guard
    Guard -->|"requisicoes autorizadas"| Services
    Services -->|"contexto de negocio"| Chat
    Services -->|"repositorios"| TypeORM
    Chat -->|"fallback sem chave ou em erro"| LocalEngine
    Chat -.->|"quando configurada"| Anthropic
    TypeORM -->|"le e grava dados locais"| SQLite
```

### Resumo da Stack Tecnológica

As versões abaixo são as faixas declaradas nos manifests dos workspaces, salvo onde a versão é uma versão mínima do runtime.

| Camada | Tecnologia | Versão | Finalidade |
|---|---|---:|---|
| Runtime | Node.js | 20.19+ ou 22.12+ | Executar ferramentas de build, frontend e API. |
| Frontend | React | ^19.3.1 | Interface da aplicação em SPA. |
| Frontend | React Router | ^7.18.7 | Rotas e navegação do cliente. |
| Frontend | TypeScript | ^7.0.2 | Tipagem e compilação do frontend. |
| Frontend | Vite | ^8.3.8 | Servidor de desenvolvimento, proxy da API e build. |
| Backend | NestJS | ^12.6.0 | API HTTP e composição dos componentes do servidor. |
| Backend | TypeScript | ^6.0.3 | Tipagem e compilação da API. |
| Persistencia | TypeORM | ^1.1.3 | Mapeamento de entidades e acesso a dados. |
| Persistencia | better-sqlite3 | ^12.11.1 | Banco SQLite local. |
| Autenticacao | JWT NestJS | ^12.0.5 | Assinatura e validação de tokens Bearer. |
| Testes | Jest | ^30.5.2 | Testes do backend. |
| Testes | Vitest | ^5.1.1 | Testes do frontend. |
| IA opcional | Anthropic Messages API | Configuravel | Geração de respostas do chat quando existe chave. |

### Persistência de Dados e Serviços Externos

O backend persiste os dados em um arquivo SQLite por meio do TypeORM e do driver `better-sqlite3`. As entidades cobrem empresas, usuários, produtos, vendas diárias, pedidos, alertas dispensados, preferências de IA, conversas, mensagens e ações do chat. O escopo operacional é associado ao `businessId` do usuário autenticado. A integração Anthropic é opcional: quando ativada, recebe a pergunta, o histórico recente e um snapshot dos dados do negócio; quando indisponível, o chat usa o motor local determinístico.

### Decisões Arquiteturais

- O backend é um monólito modular organizado por domínio, não um conjunto de microsserviços.
- O frontend chama a API REST pelo prefixo `/api`; o proxy do Vite faz a ponte para a porta da API somente no desenvolvimento.
- Um guard JWT global protege as rotas privadas, e os serviços limitam consultas ao negócio autenticado.
- O chat calcula o contexto com serviços internos, valida a resposta e exige confirmação explícita antes de executar ações sugeridas.

## Relacionamento entre Componentes

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph FrontendLayer["Frontend"]
        cPages["Paginas React"]
        cApiClient["Cliente HTTP com JWT"]
    end
    subgraph HttpLayer["API HTTP"]
        cControllers["Controllers por dominio"]
        cJwtGuard["Guard JWT global"]
    end
    subgraph BusinessLayer["Logica de negocio"]
        cServices["Servicos de auth, estoque, vendas e previsao"]
        cChat["Servico de chat"]
        cLocal["Motor local"]
        cFinalize["Validacao da resposta e das acoes"]
    end
    subgraph DataLayer["Persistencia"]
        cRepositories["Repositorios TypeORM"]
        cEntities["Entidades TypeORM"]
        cDatabase[("SQLite")]
    end
    subgraph ExternalLayer["Servico externo opcional"]
        cAnthropic["Anthropic Messages API"]
    end

    cPages -->|"solicita dados"| cApiClient
    cApiClient -->|"HTTP /api"| cControllers
    cJwtGuard -.->|"protege rotas privadas"| cControllers
    cControllers -->|"delega operacoes"| cServices
    cControllers -->|"encaminha conversas"| cChat
    cChat -->|"consulta previsao e vendas"| cServices
    cChat -->|"usa se necessario"| cLocal
    cChat -.->|"quando configurada"| cAnthropic
    cChat -->|"valida saida"| cFinalize
    cServices -->|"le e grava"| cRepositories
    cChat -->|"persiste conversas"| cRepositories
    cRepositories -->|"mapeia"| cEntities
    cEntities -->|"persistencia local"| cDatabase
```

### Inventário de Componentes

| Componente | Camada | Tipo | Responsabilidade |
|---|---|---|---|
| Páginas e componentes React | Frontend | UI | Renderizar as telas e iniciar ações do usuário. |
| Cliente HTTP | Frontend | API client | Enviar JSON e token JWT, tratar erros e baixar CSV. |
| Controllers NestJS | HTTP | Controllers | Expor rotas REST para autenticação, dashboard, estoque, vendas, previsão, IA e chat. |
| Guard JWT global | HTTP | Guard | Validar Bearer token e disponibilizar a identidade autenticada. |
| Serviços por domínio | Negocio | Services | Aplicar regras de autenticação, estoque, vendas, previsão, alertas e preferências. |
| Serviço de chat | Negocio | Service | Montar snapshot, gerenciar conversas e coordenar geração e ações. |
| Motor local e validação | Negocio | Chat pipeline | Responder sem provedor externo e validar produtos, quantidades e ações sugeridas. |
| Repositórios TypeORM | Dados | Data access | Consultar e persistir as entidades da aplicação. |
| Entidades TypeORM | Dados | Data model | Mapear os conceitos de negócio para as tabelas SQLite. |
| SQLite | Dados | Database | Armazenar localmente os dados do ambiente de demonstração. |
| Anthropic Messages API | Integracao | External service | Gerar texto para o chat quando a integração estiver configurada. |
