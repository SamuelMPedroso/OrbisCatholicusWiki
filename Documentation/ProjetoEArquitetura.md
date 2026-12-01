# Orbis Catholicus Wiki — Projeto e Arquitetura

> Documento descritivo do estado **atual** do código (dezembro/2026).
> Para a visão planejada original, veja [ArquiteturaDotNet.md](ArquiteturaDotNet.md).

---

## 1. O que é o projeto

O **Orbis Catholicus Wiki** é uma enciclopédia católica colaborativa no estilo Wikipedia. Usuários
cadastrados escrevem artigos sobre a fé católica (doutrina, santos, liturgia, história, papado etc.), e
**revisores** aprovam cada versão antes de ela ser publicada, para garantir fidelidade doutrinária e
rigor histórico.

O sistema tem três partes:

| Parte | Tecnologia | Onde está |
|---|---|---|
| **Frontend** | HTML5 + CSS3 + JavaScript puro (sem framework) | `index.html`, `article.html`, `category.html`, `search.html`, `css/`, `js/` |
| **API REST** | ASP.NET Core (.NET 10), Clean Architecture | `src/` (solução `OrbisCatholicus.slnx`) |
| **Banco de dados** | PostgreSQL 16 | Schema em `scriptTabelas.sql` |

---

## 2. Stack tecnológica

| Área | Pacote / ferramenta | Versão |
|---|---|---|
| Runtime | .NET (`net10.0`) | SDK 10.0.4xx |
| Web API | ASP.NET Core + Controllers | 10.0 |
| ORM | Entity Framework Core + Npgsql | 10.0.5 / 10.0.1 |
| Autenticação | `Microsoft.AspNetCore.Authentication.JwtBearer` (JWT HS256) | 10.0.5 |
| Hash de senha | `PasswordHasher<User>` (ASP.NET Core Identity) | 10.0.5 |
| Validação | FluentValidation | 12.1.1 |
| Mapeamento | AutoMapper | 16.1.1 |
| Logs | Serilog (console + arquivo diário em `logs/`) | 10.0.0 |
| Documentação da API | Swashbuckle (Swagger UI) | 10.1.5 |
| Banco | PostgreSQL + extensões `uuid-ossp`, `pg_trgm`, `unaccent` | 16 |
| Ícones (frontend) | Font Awesome | 6.5.1 (CDN) |

---

## 3. Estrutura do repositório

```
OrbisCatholicusWiki/
├── index.html, article.html,          ← Frontend estático (páginas)
│   category.html, search.html
├── css/style.css                      ← Tema visual (≈1.300 linhas)
├── js/app.js                          ← Interatividade da interface
├── scriptTabelas.sql                  ← Schema + dados iniciais do PostgreSQL
├── Documentation/                     ← Documentação (este arquivo, regras de Git etc.)
└── src/
    ├── OrbisCatholicus.slnx           ← Solução .NET
    ├── OrbisCatholicus.Domain/        ← Entidades, enums, contratos de repositório
    ├── OrbisCatholicus.Application/   ← Serviços (regras de negócio), DTOs, validadores, AutoMapper
    ├── OrbisCatholicus.Infrastructure/← EF Core, repositórios, Unit of Work, geração de JWT
    └── OrbisCatholicus.API/           ← Controllers, middleware, Program.cs (composição)
```

---

## 4. Arquitetura geral

O backend segue **Clean Architecture**: o domínio fica no centro, as regras de negócio dependem apenas de
abstrações, e os detalhes técnicos (banco, JWT, HTTP) ficam nas bordas.

```mermaid
flowchart TB
    Browser["Navegador<br/>(HTML/CSS/JS)"]

    subgraph API["OrbisCatholicus.API"]
        Ctrl["Controllers"]
        MW["GlobalExceptionMiddleware"]
        Prog["Program.cs<br/>(injeção de dependência)"]
    end

    subgraph APP["OrbisCatholicus.Application"]
        Svc["Services"]
        DTO["DTOs"]
        Map["MappingProfile (AutoMapper)"]
        Val["Validators (FluentValidation)"]
        ITok["ITokenService"]
    end

    subgraph DOM["OrbisCatholicus.Domain"]
        Ent["Entidades"]
        Enum["Enums"]
        IRepo["IRepository / IUnitOfWork"]
    end

    subgraph INF["OrbisCatholicus.Infrastructure"]
        Ctx["AppDbContext + Configurations"]
        Repo["Repositórios + UnitOfWork"]
        Tok["TokenService (JWT)"]
    end

    DB[("PostgreSQL")]

    Browser -- "HTTP / JSON" --> Ctrl
    Ctrl --> Svc
    Svc --> IRepo
    Svc --> ITok
    Repo -. implementa .-> IRepo
    Tok -. implementa .-> ITok
    Repo --> Ctx --> DB
```

### Dependências entre projetos

```mermaid
flowchart LR
    API --> Application
    API --> Infrastructure
    Infrastructure --> Application
    Infrastructure --> Domain
    Application --> Domain
```

- **Domain** não depende de nenhum outro projeto nem de pacotes externos.
- **Application** depende só do Domain (e de pacotes utilitários).
- **Infrastructure** implementa as interfaces definidas em Domain (`IRepository`, `IUnitOfWork`) e em
  Application (`ITokenService`).
- **API** é a *composition root*: é o único lugar que conhece todas as camadas e registra as
  implementações concretas em `Program.cs`.

> **Observação:** o `.csproj` da Application referencia o pacote `Microsoft.EntityFrameworkCore`, mas
> nenhum arquivo da camada o utiliza. A referência pode ser removida para manter a Application
> independente de infraestrutura.

---

## 5. As camadas em detalhe

### 5.1 Domain — `OrbisCatholicus.Domain`

O núcleo do sistema, sem dependências.

**Classes base** (`Entities/BaseEntity.cs`):

```csharp
public abstract class BaseEntity          // Id, CreatedAt, UpdatedAt
public abstract class SoftDeletableEntity : BaseEntity
{
    public bool IsActive { get; set; } = true;
    public DateTime? DeactivatedAt { get; set; }
    public void Deactivate();  // IsActive = false, DeactivatedAt = agora
    public void Activate();
}
```

**Entidades** (14): `User`, `AccessLevel`, `Category`, `Article`, `ArticleVersion`, `ReviewStatus`,
`ArticleReviewHistory`, `ArticleTag`, `ArticleReference`, `RelatedArticle`, `Comment`, `CommentReaction`,
`UserFavorite`, `ActivityLog`.

**Enums** — os valores são iguais aos IDs inseridos pelo `scriptTabelas.sql`:

| `AccessLevelEnum` | | `ReviewStatusEnum` | |
|---|---|---|---|
| 1 | Leitor | 1 | Rascunho |
| 2 | Autor | 2 | Pendente |
| 3 | Revisor | 3 | EmRevisao |
| 4 | Administrador | 4 | Aprovado |
| | | 5 | Rejeitado |
| | | 6 | RevisaoSolicitada |

**Contratos de acesso a dados**: `IRepository<T>` (CRUD genérico), `IArticleRepository`,
`IArticleVersionRepository`, `ICategoryRepository`, `IUserRepository` e `IUnitOfWork`, que agrupa os
repositórios e expõe `SaveChangesAsync()`.

### 5.2 Application — `OrbisCatholicus.Application`

Onde ficam as **regras de negócio**. Nenhum serviço conhece HTTP nem SQL.

| Serviço | Responsabilidade |
|---|---|
| `ArticleService` | Destaques, recentes, populares, detalhe por slug (incrementa visualizações), busca, criar/editar/desativar artigo, geração de *slug* |
| `ArticleVersionService` | Histórico de versões, criar nova versão, **revisar** versão, fila de revisões pendentes |
| `CategoryService` | Listar categorias e detalhar uma categoria com seus artigos (paginado) |
| `AuthService` | Registro, login, *refresh token* e perfil |
| `PortalService` | Estatísticas da página inicial |

Componentes de apoio:

- **`Result` / `Result<T>`** (`Common/Result.cs`): os serviços **não lançam exceções** para erros de
  negócio. Eles retornam `Result.Ok(dados)` ou `Result.Fail("mensagem")`, e o controller traduz isso
  para `200`, `400` ou `404`.
- **`PagedResult<T>`**: envelope de paginação (`Items`, `TotalCount`, `Page`, `PageSize`, `TotalPages`,
  `HasNext`, `HasPrevious`).
- **DTOs** (`DTOs/`): `record`s imutáveis agrupados por assunto (Articles, Auth, Categories, Portal,
  Search, Versions). As entidades nunca saem pela API; só DTOs.
- **`MappingProfile`**: configuração do AutoMapper entidade → DTO.
- **Validators**: `CreateArticleValidator`, `CreateVersionValidator`, `LoginValidator`,
  `RegisterValidator`, `ReviewVersionValidator`. Eles são executados automaticamente pelo
  `ValidationFilter` da API (seção 5.4).

### 5.3 Infrastructure — `OrbisCatholicus.Infrastructure`

Implementações técnicas.

- **`AppDbContext`**: `DbSet` de cada entidade. Aplica automaticamente todas as classes de
  `Data/Configurations/` (`ApplyConfigurationsFromAssembly`) e define **filtros globais de soft delete**
  para `Article`, `User`, `Category` e `Comment`: registros com `is_active = false` somem de todas as
  consultas, a menos que se use `IgnoreQueryFilters()`.
- **Configurations** (Fluent API): uma classe por entidade, mapeando cada propriedade para o nome da
  coluna em *snake_case* (`CreatedAt` → `created_at`), tamanhos, defaults e relacionamentos.
- **Repositórios**: `Repository<T>` genérico mais repositórios específicos com as consultas ricas
  (`Include`/`ThenInclude`, paginação, busca com `ILIKE`, incremento de views com `ExecuteUpdateAsync`).
- **`UnitOfWork`**: expõe os repositórios específicos e cria repositórios genéricos sob demanda
  (`Repository<ArticleTag>()`), todos compartilhando o mesmo `DbContext`, de modo que um único
  `SaveChangesAsync()` grava tudo.
- **`TokenService`**: gera o JWT de acesso, gera *refresh tokens* aleatórios e extrai o usuário de um
  token expirado (usado no refresh).

### 5.4 API — `OrbisCatholicus.API`

- **Controllers** finos: recebem a requisição, pegam o ID do usuário das *claims* do JWT quando
  necessário, chamam o serviço e convertem o `Result`.
- **`ValidationFilter`** (`Filters/`): filtro global de MVC. Antes de cada action, procura um
  `IValidator<T>` para cada argumento (ex.: `RegisterDto` → `RegisterValidator`) e, se houver erros,
  responde `400` no formato `ValidationProblemDetails`, sem chegar ao controller:

  ```json
  { "title": "Um ou mais campos são inválidos.", "status": 400,
    "errors": { "password": ["Senha deve ter no mínimo 8 caracteres."] } }
  ```

  Para validar um novo DTO, basta criar um `AbstractValidator<NovoDto>` na Application; o registro
  (`AddValidatorsFromAssemblyContaining`) e a execução são automáticos.
- **`GlobalExceptionMiddleware`**: captura qualquer exceção não tratada e devolve `500` em JSON
  (`statusCode`, `message`, `traceId`). A mensagem da exceção (`detail`) só aparece em
  **Development**; nos demais ambientes ela fica apenas no log, junto com o mesmo `traceId`, para
  localizar o erro.
- **`Program.cs`**: configura Serilog, `DbContext` (Npgsql), repositórios, serviços, AutoMapper,
  validadores, autenticação JWT, CORS, Controllers e Swagger (apenas em `Development`).

Pipeline de middlewares, na ordem:

```
GlobalExceptionMiddleware → (Swagger, só em Development) → HttpsRedirection
  → CORS → Authentication → Authorization → Controllers
```

---

## 6. Fluxo de uma requisição

Exemplo: `GET /api/articles/concilio-de-trento`.

```mermaid
sequenceDiagram
    participant C as Cliente
    participant Ctl as ArticlesController
    participant S as ArticleService
    participant U as UnitOfWork / ArticleRepository
    participant DB as PostgreSQL

    C->>Ctl: GET /api/articles/{slug}
    Ctl->>S: GetBySlugAsync(slug)
    S->>U: Articles.GetBySlugAsync(slug)
    U->>DB: SELECT ... (Category, Author, CurrentVersion, Tags, References, Related)
    DB-->>U: linhas
    U-->>S: Article
    S->>U: Articles.IncrementViewsAsync(id)
    U->>DB: UPDATE articles SET views = views + 1
    S-->>Ctl: Result<ArticleDetailDto>.Ok (via AutoMapper)
    Ctl-->>C: 200 OK + JSON
    Note over Ctl,C: Result.Fail("Artigo não encontrado.") → 404
```

---

## 7. Modelo de dados

```mermaid
erDiagram
    ACCESS_LEVELS ||--o{ USERS : "define o papel"
    USERS ||--o{ ARTICLES : "cria"
    CATEGORIES ||--o{ ARTICLES : "classifica"
    CATEGORIES ||--o{ CATEGORIES : "subcategoria"
    ARTICLES ||--o{ ARTICLE_VERSIONS : "tem versões"
    ARTICLES |o--|| ARTICLE_VERSIONS : "versão atual"
    REVIEW_STATUS ||--o{ ARTICLE_VERSIONS : "status"
    ARTICLE_VERSIONS ||--o{ ARTICLE_REVIEW_HISTORY : "histórico"
    USERS ||--o{ ARTICLE_REVIEW_HISTORY : "revisa"
    ARTICLES ||--o{ ARTICLE_TAGS : ""
    ARTICLES ||--o{ ARTICLE_REFERENCES : ""
    ARTICLES ||--o{ RELATED_ARTICLES : "relaciona"
    ARTICLES ||--o{ COMMENTS : ""
    USERS ||--o{ COMMENTS : "escreve"
    COMMENTS ||--o{ COMMENTS : "resposta"
    COMMENTS ||--o{ COMMENT_REACTIONS : ""
    USERS ||--o{ USER_FAVORITES : ""
    ARTICLES ||--o{ USER_FAVORITES : ""
    USERS ||--o{ ACTIVITY_LOG : ""
```

| Tabela | Função |
|---|---|
| `access_levels` | Papéis: Leitor, Autor, Revisor, Administrador |
| `users` | Usuários (senha com hash, *refresh token* e validade, nível de acesso) |
| `categories` | 12 categorias iniciais, com hierarquia via `parent_category_id` |
| `articles` | Metadados do artigo: título, *slug*, resumo, categoria, destaque, views, `current_version_id` |
| `article_versions` | **Conteúdo** do artigo (`content` + `content_html`), numerado por versão, com status de revisão |
| `review_status` | Status do fluxo editorial (com cor para exibição) |
| `article_review_history` | Auditoria de cada decisão de revisão (status anterior → novo) |
| `article_tags`, `article_references`, `related_articles` | Tags, bibliografia e "veja também" |
| `comments`, `comment_reactions` | Comentários em *threads* e curtidas/descurtidas |
| `user_favorites` | Artigos favoritos |
| `activity_log` | Log de auditoria em JSONB (entidade criada, ainda não alimentada pelos serviços) |

**Decisões de modelagem importantes**

- **Conteúdo separado dos metadados**: o texto vive em `article_versions`; `articles.current_version_id`
  aponta qual versão está publicada. Editar um artigo cria uma nova versão em vez de sobrescrever.
- **Soft delete**: as entidades desativáveis têm `is_active` + `deactivated_at`, e nada é apagado
  fisicamente.
- **Busca**: o script cria um índice `gin_trgm_ops` em `articles.title` e as extensões `pg_trgm` e
  `unaccent`, preparando uma busca textual mais rica.
- **Views SQL**: `vw_articles_full` e `vw_portal_stats` existem no banco, mas a API não as usa hoje.
- **Schema**: o banco é criado pelo `scriptTabelas.sql`; **não há migrations do EF Core**. O script e as
  classes de `Configurations/` precisam ser mantidos em sincronia manualmente.

---

## 8. Autenticação e autorização

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as AuthController / AuthService
    participant T as TokenService
    participant DB as PostgreSQL

    C->>A: POST /api/auth/register  (ou /login)
    A->>DB: grava/busca usuário (senha via PasswordHasher)
    A->>T: GenerateAccessToken(id, email, username, papel)
    A->>T: GenerateRefreshToken()
    A->>DB: salva refresh_token (+7 dias)
    A-->>C: { accessToken (2h), refreshToken, expiration, user }

    C->>A: GET /api/auth/profile  (Authorization: Bearer ...)
    A-->>C: perfil

    C->>A: POST /api/auth/refresh { accessToken expirado, refreshToken }
    A->>T: GetUserIdFromExpiredToken()
    A->>DB: confere refresh_token e validade
    A-->>C: novo par de tokens
```

- **Access token**: JWT assinado com **HS256**, válido por **2 horas**. *Claims*: `NameIdentifier`
  (ID), `Email`, `Name`, `Role` e `access_level`, os dois últimos com o nome do nível de acesso.
- **Refresh token**: 64 bytes aleatórios (`RandomNumberGenerator`), guardado em `users.refresh_token`,
  válido por **7 dias** e trocado a cada uso.
- **Papéis**: o `Role` do token é o **nome** em `access_levels` (`"Leitor"`, `"Autor"`, `"Revisor"`,
  `"Administrador"`), e é isso que os atributos `[Authorize(Roles = "...")]` comparam.
- **Novo usuário** sempre começa como **Leitor**. Ainda não há endpoint para promover usuários; hoje
  isso é feito direto no banco.

| Ação | Quem pode |
|---|---|
| Ler artigos, categorias, busca, estatísticas, histórico de versões | Qualquer um (anônimo) |
| Ver o próprio perfil | Qualquer usuário autenticado |
| Criar/editar artigo, criar nova versão | Autor, Revisor, Administrador |
| Revisar versão, ver fila de pendentes | Revisor, Administrador |
| Desativar artigo | Administrador |

---

## 9. Fluxo editorial (revisão de versões)

```mermaid
stateDiagram-v2
    [*] --> Rascunho: POST /api/articles<br/>(versão 1)
    [*] --> Pendente: POST /api/articles/{id}/versions<br/>(versões seguintes)
    Rascunho --> EmRevisao: revisor
    Pendente --> EmRevisao: revisor
    Rascunho --> Aprovado: revisor
    Pendente --> Aprovado: revisor
    EmRevisao --> Aprovado: revisor
    Pendente --> Rejeitado: revisor
    EmRevisao --> Rejeitado: revisor
    Aprovado --> [*]: vira a versão atual do artigo
```

1. **Criar artigo** gera o registro em `articles`, a **versão 1** com status **Rascunho**, aponta
   `current_version_id` para ela e grava as tags.
2. **Nova edição** (`POST /api/articles/{id}/versions`) cria a próxima versão numerada com status
   **Pendente**.
3. **Revisão** (`PUT /api/versions/{id}/review`) aceita apenas **Aprovado (4)**, **Rejeitado (5)** ou
   **Em Revisão (3)**. Cada decisão grava uma linha em `article_review_history`, com status anterior,
   novo status, revisor e notas.
4. Quando uma versão é **aprovada**, ela vira a `current_version_id` do artigo, ou seja, passa a ser o
   conteúdo publicado.
5. **Recentes** e **Populares** mostram apenas artigos cuja versão atual está **Aprovada**. Por isso um
   artigo recém-criado (em Rascunho) não aparece nessas listas.

A fila de revisão (`GET /api/versions/pending`) lista as versões **Pendente** e **Revisão Solicitada**.
O status *Revisão Solicitada* existe no banco e no enum, mas nenhum endpoint coloca uma versão nele hoje.

> O serviço hoje não valida a **origem** da transição (por exemplo, aprovar diretamente um Rejeitado),
> apenas o status de destino.

---

## 10. Endpoints da API

Base local: `http://localhost:5288`. Swagger: `http://localhost:5288/swagger`.

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| GET | `/api/articles/featured?count=5` | público | Artigos marcados como destaque |
| GET | `/api/articles/recent?count=10` | público | Recentes (versão atual aprovada) |
| GET | `/api/articles/popular?count=10` | público | Mais vistos (versão atual aprovada) |
| GET | `/api/articles/{slug}` | público | Detalhe completo; incrementa `views` |
| POST | `/api/articles` | Autor+ | Cria artigo + versão 1 + tags |
| PUT | `/api/articles/{id}` | Autor+ | Edita metadados (título, resumo, categoria, imagem) |
| DELETE | `/api/articles/{id}` | Administrador | Desativa (soft delete) |
| GET | `/api/articles/{articleId}/versions` | público | Histórico de versões |
| POST | `/api/articles/{articleId}/versions` | Autor+ | Nova versão (Pendente) |
| PUT | `/api/versions/{versionId}/review` | Revisor+ | Aprova, rejeita ou coloca em revisão |
| GET | `/api/versions/pending?page=1&pageSize=20` | Revisor+ | Fila de revisão (status Pendente ou Revisão Solicitada) |
| GET | `/api/categories` | público | Lista categorias (com contagem de artigos) |
| GET | `/api/categories/{slug}?page=1&pageSize=20` | público | Categoria + artigos paginados |
| GET | `/api/search?q=termo&page=1&pageSize=10` | público | Busca em título e resumo (`ILIKE`) |
| GET | `/api/portal/stats` | público | Totais de artigos, usuários, categorias, views e pendências |
| POST | `/api/auth/register` | público | Cadastro (sempre como Leitor) |
| POST | `/api/auth/login` | público | Login |
| POST | `/api/auth/refresh` | público | Renova tokens |
| GET | `/api/auth/profile` | autenticado | Perfil do usuário logado |

Convenção de respostas: `200`/`201` em sucesso; `400` com os erros por campo (validação) ou com a
mensagem do `Result.Fail` (regra de negócio); `404` quando o
recurso não existe; `401`/`403` para falta de autenticação ou de papel; `500` (JSON do middleware) para
erros inesperados.

---

## 11. Frontend

Site estático em estilo Wikipedia, com tema católico: vinho litúrgico (`#5A1824`), ouro antigo
(`#C69214`) e fundo marfim (`#FAF8F5`), com **Lora** nos títulos e **Inter** na interface e no texto
(Google Fonts). As cores ficam como variáveis no `:root` de `css/style.css`. O ouro claro só é usado
sobre o vinho ou como decoração; texto dourado sobre fundo claro usa `--gold-dark`, por contraste.
Os links de CSS/JS levam um número de versão (`style.css?v=3`), que deve ser incrementado a cada
mudança para o navegador não usar a versão em cache.

| Página | Conteúdo |
|---|---|
| `index.html` | Portal: boas-vindas, contadores, santo do dia, artigo em destaque, grade de categorias, recentes e populares |
| `article.html` | Modelo de artigo (exemplo: Concílio de Trento) com *infobox*, sumário, referências e barra de progresso de leitura |
| `category.html` | Listagem de categorias e artigos |
| `search.html` | Resultados de pesquisa |

`js/app.js` cuida apenas da **interface**: menu lateral no celular (aberto logo abaixo do cabeçalho),
recolher seções do menu, botão "voltar ao topo", rolagem suave, realce do sumário conforme a leitura,
barra de progresso e **imagem reserva**: qualquer `<img>` que falhe é trocada por
`img/placeholder-sacra.svg`.

> **Importante:** o frontend **ainda não consome a API**. Todo o conteúdo das páginas está escrito
> direto no HTML. A integração está prevista na Fase 2 do README.

---

## 12. Como executar localmente

### Banco de dados

O ambiente local usa um container PostgreSQL dedicado no WSL:

| Item | Valor |
|---|---|
| Container | `orbis_postgres` (imagem `postgres:16-alpine`, volume `orbis_pgdata`) |
| Porta | `127.0.0.1:5433` |
| Banco / usuário | `orbis_catholicus` / `orbis` |

Recriar o schema do zero (execute pelo WSL para preservar a codificação UTF-8 dos acentos):

```powershell
wsl -- bash -c "docker exec orbis_postgres psql -U orbis -d orbis_catholicus -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;' && docker exec -i orbis_postgres psql -U orbis -d orbis_catholicus -v ON_ERROR_STOP=1 < /mnt/c/ProjetosPessoal/OrbisCatholicusWiki/scriptTabelas.sql"
```

### Configuração da API

A connection string e a chave JWT ficam nos **user-secrets** do .NET, fora do código.
O `appsettings.json` guarda apenas valores de exemplo.

```powershell
dotnet user-secrets list --project src/OrbisCatholicus.API
```

### Subir a aplicação

```powershell
dotnet run --project src/OrbisCatholicus.API --launch-profile http
```

```powershell
python -m http.server 8080
```

- API: `http://localhost:5288` (Swagger em `/swagger`)
- Site: `http://localhost:8080`

As duas configurações também estão em `.claude/launch.json` (`api` e `frontend`).

---

## 13. Estado atual e pontos de atenção

**Funcionando** (verificado em 01/12/2026): todos os endpoints públicos, cadastro, login, perfil,
criação de artigo e busca, contra o banco local.

**Pontos de atenção encontrados na leitura do código:**

| # | Ponto | Onde | Impacto |
|---|---|---|---|
| 1 | ~~Validadores FluentValidation registrados, mas nunca executados~~ — **resolvido** com o `ValidationFilter` global | `Filters/ValidationFilter.cs` | — |
| 2 | ~~Middleware de erro expunha `exception.Message` em qualquer ambiente~~ — **resolvido**: `detail` só em Development | `GlobalExceptionMiddleware.cs` | — |
| 3 | Não há migrations do EF; schema mantido à mão em `scriptTabelas.sql` | `scriptTabelas.sql`, `Configurations/` | Risco de divergência entre script e modelo (já ocorreu e foi corrigido) |
| 4 | Frontend não integrado à API | `*.html`, `js/app.js` | Site mostra conteúdo fixo |
| 5 | CORS libera apenas `localhost:5173` e `localhost:3000` | `appsettings.json` | O site servido em `:8080` será bloqueado ao chamar a API |
| 6 | `featured` não filtra por versão aprovada (`recent`/`popular` filtram) | `ArticleRepository.GetFeaturedAsync` | Um rascunho marcado como destaque apareceria no portal |
| 7 | Editar o título regenera o *slug* sem checar duplicidade | `ArticleService.UpdateAsync` | Possível erro de unicidade ou colisão de URLs |
| 8 | `PortalService` carrega **todos** os artigos na memória para somar as views | `PortalService.GetStatsAsync` | Fica lento conforme a base cresce (trocar por `SumAsync`) |
| 9 | Busca usa `ILIKE` simples; `pg_trgm`/`unaccent` ainda não são usados | `ArticleRepository.SearchAsync` | Busca sensível a acentos e sem ranking por relevância |
| 10 | Revisão valida só o status de destino, não a transição | `ArticleVersionService.ReviewAsync` | Transições incoerentes são possíveis |
| 11 | Sem endpoint para promover usuários (Leitor → Autor etc.) | `AuthService` | Promoção só direto no banco |
| 12 | `activity_log`, comentários, reações e favoritos têm entidade/tabela, mas nenhum endpoint | Domain / Infrastructure | Funcionalidades ainda não expostas |
| 13 | Pacotes com vulnerabilidade conhecida de severidade alta: `AutoMapper` 16.1.1 e `Microsoft.OpenApi` 2.4.1 | `.csproj` | Atualizar versões |

**Diferenças entre o README e o código atual** (o README está desatualizado):

- O README fala em **.NET 8 / EF Core 8**; o projeto usa **.NET 10 / EF Core 10**.
- O README indica a API em `https://localhost:7289`; o `launchSettings.json` usa `http://localhost:5288`
  e `https://localhost:7273`.
- A rota `GET /api/categories/{slug}/articles` citada no README não existe; os artigos vêm em
  `GET /api/categories/{slug}`. Já `GET /api/versions/pending` existe e não está no README.
- O exemplo de *seed* do README usa a tabela `review_statuses`; o nome real é `review_status`, e o
  `scriptTabelas.sql` já insere todos os dados iniciais.
