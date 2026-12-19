# ReforçosEscolares — Contexto para o Claude

## Idioma
**Sempre se comunicar com o usuário em português brasileiro.** Todas as respostas, perguntas, resumos e comentários devem ser em pt-BR.

## Visão geral
Monorepo pnpm com três apps: `backend` (NestJS), `frontend` (Next.js 15) e `mobile` (Expo). Plataforma SaaS **multi-tenant** para gestão de aulas de reforço — professores, alunos, responsáveis e administradores em um só lugar. Cada escola de reforço é um tenant isolado por subdomínio (`escola.app.com`).

**Stack:** NestJS · Next.js 15 App Router · Expo (React Native) · PostgreSQL + TypeORM · Redis (Upstash) · BullMQ · Resend (e-mail) · Cloudflare R2 (storage)

**Hospedagem recomendada:** Hetzner VPS CAX11 (€3/mês) com Docker Compose + Nginx + Certbot.

**Build mobile:** EAS Build (free tier) — gera APK para Android e IPA para iOS.

## Roles do sistema

| Role | Descrição |
|---|---|
| `super_admin` | Você — gerencia todos os tenants da plataforma |
| `tenant_admin` | Diretor ou dono da escola de reforço |
| `teacher` | Registra presença, notas de aula e tarefas |
| `student` | Visualiza calendário, tarefas e progresso |
| `guardian` | Acompanha frequência, desempenho e faturas do aluno |

## Estratégia de Multi-tenancy

**Row-level tenancy:** `tenant_id` em todas as tabelas. Uma instância única de banco, custo fixo e migrations rodam uma vez para todos os tenants.

- **`TenantGuard`** resolve o tenant pelo subdomínio da requisição
- **`TenantInterceptor`** injeta automaticamente o `tenant_id` em todas as queries — **nunca filtrar `tenant_id` manualmente** nos serviços quando o interceptor estiver ativo
- Rotas do `super_admin` ficam em domínio separado e **não passam** pelo `TenantGuard`

## Regras de processo

- **Plano de testes obrigatório após toda implementação**: ao concluir qualquer alteração ou adição de código, sempre perguntar: *"Quer que eu execute os testes? Se sim, unitários ou E2E?"* — nunca executar sem confirmação do usuário.
- **Ao concluir uma Spec**: atualizar `CLAUDE.md` (seção "Specs do produto") e `README.md` para refletir os novos módulos, endpoints e migrations adicionados.
- **Alterações de código**: toda mudança deve ser cirúrgica — alterar apenas o necessário para a tarefa, sem refatorações ou limpezas colaterais. Antes de editar um serviço, ler o arquivo inteiro para entender os contratos existentes. Preferir casts (`as any`) a alterar assinaturas de métodos que funcionam. Se a mudança pode quebrar algo adjacente, testar esse caminho antes de concluir.
- **Feedback visual obrigatório em toda ação assíncrona**: qualquer botão ou ação que dispara uma chamada ao backend **deve** mostrar spinner + texto de carregamento e ficar desabilitado enquanto aguarda resposta. Padrão: `disabled={loading}` + `className="... disabled:opacity-60"` + indicador de loading + texto condicional `{loading ? 'Salvando...' : 'Salvar'}`. Nunca implementar uma ação de backend sem este padrão.
- **Skeleton loading obrigatório no carregamento de páginas**: nunca usar `if (loading) return <PageSpinner />` — isso bloqueia a tela inteira e dá a sensação de sistema travado. Em vez disso, renderizar a estrutura da página imediatamente e usar skeletons por seção.
- **Largura de formulários e cards sempre full-width**: nunca aplicar `max-w-*` em formulários ou cards de páginas internas (dashboard, settings, etc.). O layout já é delimitado pelo AppShell — restringir a largura cria áreas mortas e desperdicia espaço. Usar `w-full` ou sem restrição de largura.
- **Swagger obrigatório em mudanças estruturais no backend**: toda vez que um endpoint for adicionado, removido ou tiver sua assinatura alterada (path, método HTTP, parâmetros, body ou resposta), o controller correspondente **deve** ser atualizado com `@ApiOperation`, `@ApiResponse`, `@ApiParam` e `@ApiQuery` conforme aplicável. O Swagger é gerado automaticamente pelo NestJS e fica disponível em `http://localhost:3000/docs` (somente em dev). Padrão mínimo por endpoint: `@ApiOperation({ summary: '...' })` + ao menos um `@ApiResponse`. Controllers novos devem sempre ter `@ApiTags('Nome do módulo')` + `@ApiBearerAuth()` no nível da classe.

## Comandos essenciais

```bash
# Infraestrutura (rodar primeiro)
docker compose up -d

# Backend (porta 3000)
cd apps/backend && pnpm dev

# Frontend (porta 3001)
cd apps/frontend && pnpm dev

# Build e lint
pnpm build
pnpm lint

# Migrations
cd apps/backend
pnpm migration:run     # rodar pendentes
pnpm migration:revert  # reverter última

# Testes
cd apps/backend && pnpm test
cd apps/backend && pnpm test:e2e
cd apps/backend && pnpm test:cov

# Mobile (Expo)
cd apps/mobile && npx expo start          # dev com Expo Go
cd apps/mobile && eas build --platform android  # gera APK
cd apps/mobile && eas build --platform ios      # gera IPA
```

## Arquitetura do backend

### Guards e decorators
- **Guards globais em cascata:** `JwtAuthGuard` → `TenantGuard` → `RolesGuard` → `ThrottlerGuard`
- **Rotas públicas:** usar `@Public()` — nunca remover o guard global
- **Roles:** usar `@Roles('tenant_admin')`, `@Roles('teacher')` etc. no controller
- **Ownership:** `@UseGuards(OwnershipGuard('nome_tabela'))` valida `resource.user_id === req.user.sub` sem acoplamento à entidade
- **`TenantGuard` dual:** resolve o tenant pelo subdomínio da requisição (web) **ou** pelo header `X-Tenant-Slug` (mobile). O mobile não tem subdomínio — o slug é resolvido automaticamente no login (por e-mail, via `POST /auth/login/mobile`) e o app envia esse header em todas as requisições seguintes

### Scoping automático por tenant
`TenantInterceptor` garante que todas as queries incluam o filtro `tenant_id` automaticamente. **Não** adicionar filtro `tenant_id` manual nos serviços — será duplicado. O `tenant_id` fica disponível em `req.tenant.id`.

### Migrations
- `synchronize: false` + `migrationsRun: true`
- Nunca alterar schema diretamente — sempre criar nova migration em `src/database/migrations/` com numeração sequencial (ex.: `0003_descricao.ts`)
- Migrations rodam automaticamente ao iniciar o backend
- Nome da classe **deve** terminar com timestamp numérico JavaScript: `NomeDaClasse1714900000000`
  - Sem o sufixo o TypeORM rejeita **todas** as migrations e o backend não inicia
  - Usar timestamps sequenciais para não colidir com migrations existentes
- **Toda nova tabela deve ter a coluna `tenant_id uuid NOT NULL` com FK para `tenants.id`**

### Entidades
- Sempre usar arquivos `*.entity.ts` separados do service — o glob do TypeORM busca `src/**/*.entity{.ts,.js}`; entidades definidas dentro de `.service.ts` **não são encontradas automaticamente**
- `autoLoadEntities: true` no `AppModule` carrega entidades registradas via `TypeOrmModule.forFeature([...])` mesmo que o glob não as encontre — **nunca remover**
- Toda entidade deve ter campo `tenantId: string` com `@Column()` e index composto `[tenant_id, id]`

### Autenticação e tokens
- Access token: JWT 20min, aceito via `Authorization: Bearer` **ou** cookie `access_token`
- Refresh token: 7 dias, armazenado como hash SHA-256 no banco (nunca plain text)
- Token rotation: ao renovar, o token anterior é revogado
- Tokens sensíveis ficam em cookies `HttpOnly` setados pelo backend
- O payload do JWT inclui `tenantId` — usado pelo `TenantGuard` para validar o contexto

### Redis
- Provider global: `REDIS_CLIENT` (injetar com `@Inject(REDIS_CLIENT)`)
- Nunca usar `Map` em memória para cache compartilhado — usar Redis
- Chaves Redis sempre prefixadas com `{tenantId}:` para evitar colisão entre tenants

## Arquitetura do frontend (Next.js)

### Autenticação
- 100% via cookies `HttpOnly` setados pelo backend
- **Nunca usar `localStorage`** para tokens — vulnerável a XSS
- Renovação de token é automática: intercepta 401 e chama `POST /auth/refresh` com `credentials: 'include'`

### Subdomínios e tenant
- O frontend lê o subdomínio (`window.location.hostname`) para identificar o tenant
- Middleware Next.js verifica JWT via `jose.jwtVerify` lendo o cookie `access_token` e redireciona para login se não autenticado
- `JWT_SECRET` obrigatório em `apps/frontend/.env.local` (mesmo valor do backend)
- Rotas públicas definidas em `PUBLIC_PATHS` no `middleware.ts` — adicionar toda nova rota pública nessa lista

### AppShell e navegação
- Sidebar com seções colapsáveis: `section: true` em `NavItem` define um cabeçalho de grupo (ex.: "CADASTROS", "OPERACIONAL") com chevron de toggle
- Ícones via `lucide-react` — cada `NavItem` tem campo `icon?: LucideIcon`
- Scrollbar da nav oculta visualmente (`[&::-webkit-scrollbar]:hidden`) mas scroll funcional
- **Regra crítica:** todos os hooks (`useState`, `useMemo`, `useEffect`) devem ficar **antes** de qualquer `return` condicional — violação quebra o build (Rules of Hooks)
- Tela de Matrículas: `/admin/enrollments` — painel esquerdo (lista de alunos) + painel direito (checkboxes por disciplina); API em `/enrollments` (não `/subjects/enrollments`)

### Route groups Next.js — atenção
Os route groups são **organizacionais** e **não criam prefixo de URL**:

| Arquivo | URL resultante |
|---|---|
| `(admin)/admin/page.tsx` | `/admin` |
| `(admin)/admin/users/page.tsx` | `/admin/users` |
| `(teacher)/teacher/page.tsx` | `/teacher` |
| `(student)/student/page.tsx` | `/student` |

Nunca criar links com `/(admin)/...` — o prefixo do grupo não existe na URL.

### API client
Usar sempre o cliente centralizado em `src/lib/api.ts` com `api.get/post/patch/delete()` — ele já tem o interceptor de refresh automático e envia `credentials: 'include'`. Nunca usar `fetch` diretamente nas páginas.

## Arquitetura do mobile (Expo)

**Nome do app:** "Clube de Estudos" (`app.json` → `expo.name`, e textos do `AppLogo`/
`AppSplashScreen` em `components/ui.tsx`) — distinto do nome do projeto/plataforma
("ReforçosEscolares"). Renomeado nesta sessão; o ícone gráfico e o `AppLogo` (hoje
emoji 📚 + texto) ainda não foram atualizados — aguardando a logo nova do cliente.
`slug`, `scheme`, `bundleIdentifier`/`package` e `projectId` do EAS **não** foram
alterados (são identificadores de infraestrutura, risco de romper o vínculo com o
projeto EAS/lojas se mudados sem necessidade).

### Decisão de arquitetura
Expo com React Native — **um único app** que serve três contextos de uso distintos:

| Persona | Dispositivo | Onde usa |
|---|---|---|
| `student` | Celular pessoal | Em casa ou no reforço |
| `guardian` | Celular pessoal | Em casa |
| `teacher` / `tenant_admin` | Tablet do reforço | Na escola |

Após o login (só e-mail/senha — sem slug, ver "Identificação de tenant no mobile"), o app detecta o role do usuário pelo JWT e exibe a experiência correspondente (navigator diferente por role). O helper `isTablet()` em `lib/layout.ts` existe mas ainda não está integrado por tela — hoje as telas são responsivas de forma genérica, sem split de componentes phone/tablet.

Motivo da câmera nativa: upload de foto da atividade feita e corrigida (aluno) e eventuais registros do professor.

### Autenticação no mobile
- Cookies `HttpOnly` **não funcionam** em React Native — o app usa `Authorization: Bearer` no header
- Tokens armazenados em `expo-secure-store` (criptografado pelo keychain do dispositivo) — **nunca AsyncStorage simples**
- O backend já aceita Bearer token além de cookie — nenhuma mudança necessária no backend
- Login usa `POST /auth/login/mobile` (só `{ email, password }`, sem slug) — ver "Identificação de tenant no mobile"
- Refresh token enviado via body (`{ refreshToken }`) em `POST /auth/refresh/mobile`
- Ao receber 401, o interceptor do Axios renova o token automaticamente antes de retentar
- Erro de rede (sem `error.response` — sem internet, DNS, timeout) é tratado separado de 401 no mesmo interceptor: dispara alerta "Sem conexão" e volta para a tela de login **sem apagar o token salvo**; a sessão continua válida quando a conexão voltar (`setNetworkErrorHandler` em `lib/api.ts`)

### Identificação de tenant no mobile
- O tenant não vem do subdomínio (não há URL no app) e o usuário **não digita mais o slug** — login é só e-mail + senha
- `POST /auth/login/mobile` busca o e-mail em todos os tenants; havendo um único match, retorna tokens + `tenantSlug` direto
- E-mail cadastrado em mais de um tenant → resposta `{ requireTenantSelection: true, tenants: [...] }`; o app mostra uma tela de seleção de escola e então chama `POST /auth/login` normal com o `X-Tenant-Slug` da escola escolhida
- O slug resolvido é salvo no `expo-secure-store` e enviado no header `X-Tenant-Slug` em todas as requisições seguintes
- O `TenantGuard` resolve o tenant pelo header quando não há subdomínio

### Câmera e uploads
- `expo-camera` para captura de foto
- `expo-image-picker` para seleção da galeria
- Upload via `multipart/form-data` para `POST /activity-submissions` (não `/attendance/activity-submissions` — o `TasksController` não tem prefixo), `POST /tasks/school-captures/extract` e `POST /ai/activity-corrections`
- **Storage ainda é disco local (`MulterModule.register({ dest: './uploads' })`), não Cloudflare R2** — apesar do R2 estar na stack documentada e as variáveis `R2_*` existirem no `.env`, nenhum código do backend as lê hoje. Ao implementar R2 de verdade, atualizar esta seção

### Push notifications
- `expo-notifications` + Expo Push Notification Service (gratuito)
- Token de push registrado no backend em `POST /users/push-token` após login
- Backend envia via Expo HTTP API — sem Firebase/APNs direto, o Expo gerencia o roteamento
- Variável: `EXPO_ACCESS_TOKEN` no `.env` (necessário apenas para envio server-side com rate limit alto)

### Distribuição do app
- **Tablet do reforço:** APK instalado diretamente via EAS Build (sideload Android) ou MDM — não precisa de loja
- **Celular de aluno e responsável:** distribuído via link de download (EAS Update / Expo Go em dev) ou publicado na Play Store / App Store quando escalar

### Estrutura de pastas do app mobile
Navegação via **React Navigation** (`@react-navigation/native` + `bottom-tabs` + `native-stack`) — **não** é Expo Router / file-based routing.
```
apps/mobile/
  App.tsx                       ← entry point, renderiza RootNavigator
  components/
    ui.tsx                      ← kit compartilhado: Card, Button, Badge, EmptyState,
                                   SkeletonCard, AppLogo, AppSplashScreen, colors
  lib/
    api.ts                      ← Axios com interceptor de refresh (401) e de erro de rede
    auth.ts                     ← expo-secure-store: tokens, tenantSlug, user
    layout.ts                   ← isTablet() (width >= 768) — ainda não usado nas telas
    tabColors.ts                ← cor de destaque por aba da bottom tab bar
  src/
    navigation/
      RootNavigator.tsx         ← splash screen → checa sessão salva → switch por role
      AuthNavigator.tsx
      AdminNavigator.tsx        ← tabs: Dashboard · Salas · Horários · Avisos · Mais (Cadastros e Perfil
                                   ficam dentro de "Mais", um hub de cards — 5 abas fixas é o limite; toda
                                   capacidade nova do admin deve entrar como card em Mais, não como aba)
      TeacherNavigator.tsx      ← tabs: Presença · Notas · Tarefas · Salas · Avisos · Perfil
      StudentNavigator.tsx      ← tabs: Início · Salas · Tarefas · Estudo · Atividade · Evolução · Avisos · Perfil
      GuardianNavigator.tsx     ← tabs: Início · Frequência · Tarefas · Evolução · Financeiro · Chat · Avisos · Perfil
    screens/
      auth/LoginScreen.tsx       ← e-mail + senha (sem slug); tela de seleção de escola se necessário
      shared/ProfileScreen.tsx   ← reaproveitada pelos 4 navigators (dados do usuário + Sair da conta);
                                   seção extra só pra tenant_admin (editar perfil, senha, chave OpenAI do tenant)
      admin/                     ← DashboardScreen, RoomsScreen (+ painel "alunos no reforço agora" com
                                   reassign/encerrar check-in), RoomSchedulesScreen, MoreScreen (hub de
                                   cards → Cadastros e Perfil, renderizados com prop `embedded` pra não
                                   duplicar o SafeAreaView top), RegistrationsScreen (Disciplinas/Turmas/
                                   Matrículas/Usuários, 4 segmentos — Usuários replica a web /admin/users:
                                   cadastro direto, convite por e-mail, vínculo professor×disciplina),
                                   NotificationsScreen, shared/StudentPicker.tsx (busca+lista de aluno,
                                   usado pelo segmento Matrículas)
      teacher/                   ← AttendanceScreen, NotesScreen, TasksScreen, RoomScreen, NotificationsScreen
      student/                   ← HomeScreen, TasksScreen, StudyLogScreen, ActivityScreen, ProgressScreen, RoomCheckinScreen, NotificationsScreen
      guardian/                  ← HomeScreen, AttendanceScreen, TasksScreen, ProgressScreen, FinanceScreen, ChatScreen, NotificationsScreen
```

**Atenção:** telas devem importar `SafeAreaView` de `react-native-safe-area-context`, nunca de `react-native` puro — a versão do RN não respeita corretamente notch/status bar/câmera no Android e corta cabeçalhos e abas (já causou bug em produção).

## Variáveis de ambiente

O `.env` fica na **raiz do monorepo**. O frontend usa `apps/frontend/.env.local`.

| Variável | Onde | Obrigatória em prod |
|---|---|---|
| `JWT_SECRET` | `.env` | Sim — throw se ausente no backend |
| `TENANT_SECRETS_KEY` | `.env` | Sim — throw se ausente no backend (hex de 32 bytes/64 caracteres; cifra a chave OpenAI própria de cada tenant) |
| `DATABASE_URL` | `.env` | Sim |
| `REDIS_URL` | `.env` | Sim (Upstash URL) |
| `RESEND_API_KEY` | `.env` | Sim (e-mail transacional) |
| `R2_ACCOUNT_ID` | `.env` | Sim (Cloudflare R2) |
| `R2_ACCESS_KEY_ID` | `.env` | Sim |
| `R2_SECRET_ACCESS_KEY` | `.env` | Sim |
| `R2_BUCKET_NAME` | `.env` | Sim |
| `NEXT_PUBLIC_API_URL` | `.env.local` | Sim |
| `EXPO_PUBLIC_API_URL` | `apps/mobile/.env` | Sim |
| `ASAAS_API_KEY` | `.env` | Não (stub sem chave — Spec 6) |
| `EVOLUTION_API_URL` | `.env` | Não (stub sem chave — Spec 5) |
| `EVOLUTION_API_KEY` | `.env` | Não (stub sem chave — Spec 5) |
| `OPENAI_API_KEY` | `.env` | Não (stub sem chave — Spec 9) |
| `EXPO_ACCESS_TOKEN` | `.env` | Não (só necessário para envio push em escala) |
| `GOOGLE_CLIENT_ID` | `.env` | Não (stub sem chave — Spec 3, geração automática de Meet) |
| `GOOGLE_CLIENT_SECRET` | `.env` | Não (idem) |
| `GOOGLE_REDIRECT_URI` | `.env` | Não (idem — deve bater exatamente com a registrada no Google Cloud Console) |
| `GOOGLE_REFRESH_TOKEN` | `.env` | Não (idem — obtido uma única vez via `GET /super-admin/google/callback`, ver Spec 3) |

⚠️ **EAS Build (mobile) não lê `apps/mobile/.env`** — o arquivo é gitignored e o build na nuvem arquiva o projeto via `git`, então toda variável `EXPO_PUBLIC_*` fica `undefined` no app compilado (cai no fallback `localhost:3000`, que não funciona em dispositivo físico). Registrar cada variável também no EAS antes de buildar:
```bash
cd apps/mobile
eas env:create --scope project --name EXPO_PUBLIC_API_URL --value https://sua-api.com --environment preview --visibility plaintext
# repetir para --environment production e --environment development
```
O `eas.json` já resolve o ambiente pelo nome do profile (`preview`/`production`/`development`) automaticamente — não precisa de `"environment"` explícito se os nomes coincidirem. Da mesma forma, **o `pnpm-lock.yaml` commitado precisa estar em sincronia com os `package.json`** (rodar `pnpm install` localmente antes de buildar) — o EAS Build instala com `--frozen-lockfile` e falha com um erro genérico ("Unknown error" na fase "Install dependencies") se houver divergência.

## Segurança

### Isolamento de tenant
- `TenantInterceptor` garante que nenhuma query retorna dados de outro tenant
- Todo teste de integração deve verificar o isolamento: uma requisição com `tenant_id: A` **não pode** retornar dados do `tenant_id: B`

### Headers HTTP
- `helmet()` está ativo em `main.ts` — nunca remover.

### Rate limiting
- `ThrottlerGuard` global: `short` (10 req/s), `medium` (100 req/min)
- Endpoints sensíveis têm `@Throttle` específico — **não remover**:
  - `POST /auth/login` → 5 req/min
  - `POST /auth/signup` → 5 req/min
  - `POST /auth/forgot-password` → 3 req/min
  - `POST /auth/reset-password` → 5 req/hora
  - `POST /auth/verify-email` → 10 req/hora
- Ao criar novos endpoints de autenticação ou operação sensível, sempre adicionar `@Throttle` com limite conservador.

### Criptografia
- Usar **AES-256-GCM** para todos os dados sensíveis novos — nunca CBC.
  - GCM inclui auth tag (16 B) que detecta adulteração do ciphertext.
  - Layout padrão GCM: `[IV 12B][authTag 16B][ciphertext]`
  - Helper reutilizável em `src/common/crypto/aes-gcm.util.ts` (`encryptAesGcm`/`decryptAesGcm`) — usar esse em vez de reimplementar
- `TENANT_SECRETS_KEY` é a master key que cifra segredos por tenant (hoje: chave OpenAI própria, coluna `tenants.openai_api_key_encrypted`) — lida uma vez por `TenantSecretsCipherService` (`src/common/crypto/`), `@Global()`. Se essa var mudar/for perdida, segredos já cifrados ficam permanentemente indecifráveis (sem script de rotação hoje)

### Cookies de autenticação
- Sempre `httpOnly: true` — nunca expor tokens via JavaScript.
- `secure: true` apenas em `NODE_ENV=production`.
- `sameSite: 'lax'`. Não alterar para `none` sem adicionar CSRF token.

### Validação de entrada
- **`@Body() body: any` é proibido** em novos endpoints — sempre criar DTO com `class-validator`.
- Sem DTO, o `ValidationPipe` com `whitelist: true` não filtra campos extras → risco de mass assignment.

### Audit logs
- Todas as ações de `tenant_admin` e `super_admin` devem ser gravadas em `audit_logs` com `timestamp`, `userId` e `tenantId`.

### Backup do banco
- Serviço `backup` em `docker-compose.prod.yml` (`infra/backup/Dockerfile` + `infra/backup/backup.sh`) — container próprio, roda em loop e dispara `pg_dump` **diariamente às 3h UTC**, compacta (`.sql.gz`) e envia para o Cloudflare R2 (mesma conta/bucket já usado para storage, variáveis `R2_*` do `.env`), em `backups/` dentro do bucket
- Retenção: **30 dias** (`BACKUP_RETENTION_DAYS`, opcional, default `30`) — backups mais antigos são apagados do R2 automaticamente após cada envio
- Restauração é **manual**: baixar o `.sql.gz` mais recente do R2 e rodar `gunzip -c arquivo.sql.gz | psql -h <host> -U <user> -d <db>` — sem rota/script de restore automatizado hoje
- Como todo serviço novo do `docker-compose.prod.yml`, só entra em produção depois do deploy manual na VPS (`docker compose -f docker-compose.prod.yml up -d --build backup`)

---

## Convenções de código

- **DTOs obrigatórios** com `class-validator` em todos os `@Body()` dos controllers
- `ValidationPipe` global: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`
- **Criptografia:** usar AES-256-GCM (não CBC) para novos dados sensíveis
- **Sem comentários** explicando o que o código faz — só comentar o "porquê" não óbvio
- Sem `synchronize: true` no TypeORM — sempre migration
- Entidades novas: arquivo `nome.entity.ts` separado do service

## Módulos e suas localizações

| Spec | Módulo | Pasta |
|---|---|---|
| 1 | Tenancy + Auth | `src/modules/auth/`, `src/modules/tenants/` |
| 2 | Disciplinas, Turmas e Vínculos | `src/modules/subjects/`, `src/modules/groups/` |
| 3 | Agendamento de Aulas + Salas | `src/modules/scheduling/`, `src/modules/rooms/` |
| 4 | Presença e Acompanhamento Pedagógico | `src/modules/attendance/`, `src/modules/progress/`, `src/modules/tasks/` |
| 5 | Comunicação | `src/modules/communication/` (messages, notifications, announcements, cron) |
| 6 | Financeiro | `src/modules/finance/` (plans, student-plans, payments) |
| 7 | Relatórios e Dashboards | `src/modules/reports/` (materialized view tenant_kpis, cron de refresh) |
| 8 | Super Admin — Plataforma | `src/modules/super-admin/` |
| 9 | IA Pedagógica | `src/modules/ai/` (panoramas, suggestions, correções de atividade por foto, cron, agrupamentos) |
| — | Auto-cadastro de responsável | `src/modules/guardian-requests/` (solicitação pendente até aprovação do admin) |
| — | Vídeos de onboarding | `src/modules/onboarding/` (lista global, gerenciada pelo super_admin) |
| — | Professores parceiros | `src/modules/partner-teachers/` (diretório + repasse por aula) |

### Migrations existentes

| Arquivo | Conteúdo |
|---|---|
| `0001_tenants_and_auth` | tenants, users, refresh_tokens |
| `0002_subjects_groups` | subjects, groups, teacher_subjects, student_enrollments, guardian_students |
| `0003_scheduling_rooms` | sessions, rooms, availability_slots |
| `0004_attendance_progress` | attendances, session_notes, student_progress, tasks, study_logs, activity_submissions |
| `0005_communication` | messages, notifications, announcements |
| `0006_finance` | plans, student_plans, payments |
| `0007_reports` | materialized view tenant_kpis |
| `0008_super_admin` | super_admins, audit_logs |
| `0009_ai_pedagogica` | ai_student_panoramas, ai_activity_suggestions |
| `0010_invites` | invites |
| `0011_room_checkins` | room_checkins |
| `0012_room_teacher_subject` | índice único em teacher_subjects |
| `0013_session_student_nullable` | student_id nullable em sessions (walk-in) |
| `0014_room_assignments` | room_assignments (N:M professor ↔ sala) |
| `0015_room_schedules` | room_schedules, room_schedule_teachers (grade semanal por sala) |
| `0016_school_task_captures` | school_task_captures; corrige colunas ausentes em activity_submissions (file_type, comment) |
| `0017_student_grades` | student_grades (notas da escola regular) |
| `0018_student_grades_unidade` | adiciona coluna `unidade` (bimestre/etapa) em student_grades |
| `0019_activity_corrections` | activity_corrections (corretor de atividade por foto via IA, com histórico por aluno) |
| `0020_tenant_openai_key` | adiciona `openai_api_key_encrypted` (nullable) em `tenants` |
| `0021_user_profile_fields` | adiciona `birth_date`, `address`, `notes`, `payment_day` em `users` |
| `0022_user_soft_delete` | adiciona `deleted_at` (nullable) em `users` — soft delete |
| `0023_student_grades_subject_id` | adiciona `subject_id` (nullable, FK `subjects.id`) em `student_grades` — disciplina da nota passa a ser vinculada, não só texto livre |
| `0024_onboarding_videos` | onboarding_videos (lista global, sem tenant_id — único caso assim no schema) |
| `0025_partner_teachers` | partner_teachers, partner_teacher_subjects, partner_teacher_sessions (diretório + repasse por aula) |
| `0026_guardian_requests` | guardian_requests, guardian_request_students (auto-cadastro de responsável, pendente até aprovação) |
| `0027_session_recurring_group_id` | adiciona `recurring_group_id` (nullable, sem FK) em `sessions` — agrupa sessões geradas de uma vez por "repetir até" |
| `0028_student_annual_reports` | student_annual_reports — relatório anual de desempenho do aluno (texto livre, histórico por ano) |
| `0029_session_subject_nullable` | `sessions.subject_id` passa a aceitar `NULL` (corrige falha silenciosa de check-in quando o professor da sala não tem disciplina definida) |
| `0030_room_groups` | room_groups — N:N sala↔turma (substitui `rooms.fixed_group_id`, mantida como legado); migra o valor único existente |

## Specs do produto

### Spec 1 — Tenancy + Auth (MVP)
**Tabelas:** `tenants`, `users`, `refresh_tokens`, `invites`

**Funcionalidades:**
- Cadastro self-service de tenant (escola) com slug único → subdomínio automático
- Login / logout / refresh token para todos os roles
- **Login mobile sem slug:** `POST /auth/login/mobile` identifica o tenant pelo e-mail automaticamente; se o e-mail existir em mais de uma escola, o app pede para escolher antes de autenticar
- **Detecção de falta de conexão (mobile):** erro de rede é diferenciado de sessão expirada — mostra alerta e volta para o login sem invalidar o token salvo
- Forgot / reset password via e-mail (Resend)
- Convites por e-mail com token para professor, aluno e responsável
- `TenantGuard` + `TenantInterceptor` globais
- Perfil básico por role (foto, dados pessoais)
- Rate limiting em todos os endpoints de auth
- **Chave OpenAI própria por tenant:** `tenant_admin` configura a própria chave da OpenAI em `/admin/settings` (`GET/PUT/DELETE /tenants/me/openai-key`), armazenada criptografada (AES-256-GCM) em `tenants.openai_api_key_encrypted`. A chave nunca é retornada em texto claro — só `{hasKey, keyPreview}` (últimos 4 caracteres). **Se o tenant não configurar a própria chave, todas as features de IA (Spec 9) caem de volta pra `OPENAI_API_KEY` global do `.env`** — retrocompatível. Resolução centralizada em `OpenAiClientResolver` (`src/common/openai/`, `@Global()`), injetado por `AiService`/`TasksService` em vez de cada um instanciar o client OpenAI no próprio construtor
- **Exclusão de usuário (soft delete):** `DELETE /auth/users/:id` (`tenant_admin`) marca `users.deleted_at` em vez de apagar a linha — preserva matrículas, pagamentos, mensagens e progresso pedagógico já vinculados ao usuário. Usuários com `deleted_at` preenchido somem de `listUsers` e não conseguem mais logar (`login`/`loginMobile` filtram `deletedAt: IsNull()`); refresh tokens ativos são revogados no momento da exclusão. Admin não pode excluir a própria conta (`400`). Sem rota de restauração hoje — reverter exige update manual no banco
- **Cadastro de aluno sem e-mail:** `POST /auth/users` (`CreateUserDirectDto`) aceita `email` ausente **somente** quando `role: 'student'` — para qualquer outro role continua obrigatório (`400` se faltar). Sem e-mail informado, o backend gera um login interno único (`aluno-<hex>@sememail.<slug-do-tenant>.local`) e devolve na resposta; a tela `/admin/users` exibe um aviso com esse login pro admin anotar. Como login/esqueci-senha continuam baseados em e-mail, esse e-mail gerado **é** o identificador de login do aluno — não é cosmético
- **Redefinir senha pelo admin:** `PATCH /auth/users/:id/password` (`tenant_admin`, body `{newPassword}`) troca a senha de qualquer usuário do tenant sem exigir a senha atual (diferente do self-service em `PATCH /auth/profile`) e revoga os refresh tokens ativos dele. Existe principalmente para alunos com e-mail gerado (acima), que não recebem e-mail de "esqueci minha senha"

---

### Spec 2 — Disciplinas, Turmas e Vínculos (MVP)
**Tabelas:** `subjects`, `groups`, `teacher_subjects`, `student_enrollments`, `guardian_students`

**Funcionalidades:**
- CRUD de disciplinas com cor e ícone
- Criação de turmas / níveis
- Vínculo professor ↔ disciplina
- Matrícula de aluno em disciplinas
- Vínculo responsável ↔ aluno (N:N) — já era N:N no schema desde o início (`guardian_students`, chave única `tenant+guardian+student`); um aluno sempre pôde ter mais de um responsável. **Visibilidade reversa para o admin:** `GET /guardian-students/by-student/:studentId` (`tenant_admin`) lista os responsáveis vinculados a um aluno — complementa a visão já existente que só ia de responsável → alunos dele. Exibido em `/admin/users`, no modal de editar um aluno (seção "Responsáveis vinculados", somente leitura)
- Dashboard por role com KPIs básicos

---

### Spec 3 — Agendamento de Aulas (MVP)
**Tabelas:** `availability_slots`, `sessions`, `rooms`, `room_assignments`, `room_checkins`, `room_schedules`, `room_schedule_teachers`

**Funcionalidades:**
- Professor cadastra horários disponíveis (recorrentes via `rrule` ou avulsos)
- Agendamento pelo admin ou responsável; campo `student_id` é opcional ("A definir" — modelo walk-in)
- Status da sessão: `agendada` → `confirmada` → `realizada` / `cancelada`
- **Canal: presencial ou online.** Para online, o `meetLink` pode ser colado manualmente ou, se a conta única do Google estiver configurada (ver abaixo), é **gerado automaticamente** via Google Calendar API ao criar a sessão (`SchedulingService.createSession`) — se a geração falhar ou não estiver configurada, a sessão é salva normalmente com `meetLink: null` (nunca bloqueia o agendamento)
- Vista de calendário semanal e mensal
- **Aula recorrente:** `POST /sessions` aceita `repeatUntil` (data) opcional — gera de uma vez uma `Session` por semana (mesmo dia/horário da primeira) até essa data (cap de 60 semanas), todas marcadas com um `recurringGroupId` compartilhado (`sessions.recurring_group_id`, sem FK — só uma tag de agrupamento). Sem `repeatUntil`, o comportamento é o de sempre (uma sessão só). Canal online: o link do Meet é gerado **uma única vez** e reaproveitado em toda a série (mesma reunião recorrente, não uma sala nova por semana). **De propósito, sem cron** — a grade é gerada antecipadamente na criação, não materializada aos poucos; `DELETE /sessions/series/:recurringGroupId` cancela a partir de agora todas as sessões futuras da série (preserva as que já aconteceram). Tela `/admin/schedule`: campo opcional "Repetir toda semana até" no formulário de nova sessão; botão "Cancelar esta e as próximas da série" no modal de status quando a sessão pertence a um grupo
- Cancelamento com motivo + notificação automática
- CRUD de salas com capacidade máxima por tenant
- **Múltiplos professores por sala:** tabela `room_assignments` (N:M) — cada sala pode ter vários professores, cada um com uma disciplina opcional. **No web, `room_assignments` só é populada via grade de horários** (`room_schedules`) — não existe mais UI de adicionar professor direto na sala
- **Balanceamento automático de check-in:** ao aluno entrar na sala, o sistema distribui para o professor com menos alunos ativos; se houver sessão pré-agendada "A definir" (sem aluno) compatível (±90 min / +30 min), ela é reaproveitada em vez de criar uma nova. `sessions.subject_id` é nullable — vínculo professor↔sala sem disciplina definida (disciplina é opcional em `room_assignments`) não impede mais a criação da sessão/presença; falha nesse fluxo assíncrono é logada (`RoomsService`), nunca mais engolida em silêncio
- **Troca de professor (só admin):** `PATCH /rooms/checkins/:id/reassign` permite ao admin realocar um aluno para outro professor da mesma sala como exceção
- **Encerrar check-in manualmente (só admin):** `DELETE /rooms/checkins/:checkinId` força o checkout de um aluno (botão "Encerrar" na lista de ocupação) — corrige check-in que ficou "presente" indevidamente
- **Checkout automático ao fim do turno:** cron às 12h, 18h e 00h encerra todos os check-ins ainda abertos (`checkoutAt IS NULL`), evitando aluno marcado como presente depois que o turno já terminou
- Turmas fixas (ex.: 5º ano, infantil) têm `room_id` fixo e não participam da alocação automática
- **Mais de uma turma por sala:** `room_groups` (N:N sala↔turma) substitui o antigo `rooms.fixed_group_id` (coluna mantida como legado, migrada automaticamente, não lida mais pelo código novo). `POST/PATCH /rooms` aceitam `groupIds: string[]`. Quando uma sala tem turma(s) vinculada(s), o check-in (`RoomsService.checkin`, usado por aluno/kiosk/admin) só aceita alunos matriculados (`student_enrollments.group_id`) numa dessas turmas — `400` caso contrário. Sala sem turma vinculada continua sem restrição
- **Grade de horários semanal por sala:** tabela `room_schedules` (dia da semana × turno → disciplina + professores); configurada via `GET/POST/DELETE /rooms/:id/schedules`; professores exibidos no formulário são filtrados pela disciplina selecionada (`GET /teacher-subjects?subjectId=`). `POST` aceita `daysOfWeek: number[]` (não só um dia) — mesma disciplina/professores aplicados a vários dias de uma vez; tela `/admin/rooms` mostra checkboxes de dia dentro da edição da célula
- **Kiosk com filtro por turno:** exibe somente salas com horário cadastrado para o turno atual (Manhã 06-12h, Tarde 12-18h, Noite 18-24h); sem horário configurado para o turno, kiosk exibe "Nenhuma sala disponível"; resolve tenant via `?tenant=slug` ou localStorage
- Admin visualiza ocupação em tempo real por sala ("Alunos no reforço agora"); kiosk permite check-in pelo aluno sem autenticação via busca por nome
- **Saída pelo kiosk (self-service):** botão "Sair do reforço" no kiosk (`KioskController`, `@Public()`) busca alunos com check-in ativo por nome (`GET /kiosk/checked-in?q=`, mostra nome + sala) e confirma a saída (`POST /kiosk/checkout`, reaproveita `RoomsService.checkout`). Distinto do botão "Encerrar" do admin em `/admin/rooms` (`DELETE /rooms/checkins/:checkinId`, autenticado) — o kiosk é o fluxo do próprio aluno na escola, sem login. Por decisão de privacidade, o kiosk **não** expõe a lista nominal de quem está em cada sala (isso continua restrito ao admin/professor autenticado) — só contadores agregados de ocupação
- **Adicionar aluno manualmente pelo admin:** `POST /rooms/:id/admin-checkin` (`tenant_admin`, autenticado) — botão "+ Adicionar aluno" em cada sala na tela `/admin/rooms`, com busca por nome entre todos os alunos do tenant. Reaproveita o mesmo `RoomsService.checkin` usado pelo aluno (self-checkin) e pelo kiosk — respeita capacidade da sala, tira automaticamente de outra sala se já estiver em uma, e tenta vincular professor/criar sessão do mesmo jeito. Complementa o botão "Encerrar" que já existia em "Alunos no reforço agora", que remove — assim admin adiciona e remove pela mesma tela, sem precisar do kiosk
- **Minha sala (professor):** `GET /rooms/mine` (`teacher`) devolve só as salas em que o professor autenticado tem `room_assignment`. Tela web `/teacher/rooms` e tela mobile `RoomScreen` (reescrita — consumia campos que não existem na resposta real de `/rooms/occupancy`, como `room.students`/`room.teacher`/`currentCount`; o shape real é `currentOccupancy` + `assignments: {teacher, subject}[]`, sem lista nominal de alunos — a tela mobile reconstrói isso cruzando com `/rooms/checkins/active`)

**Geração automática de link do Google Meet (conta única da plataforma):**
- `GoogleCalendarService` (`src/common/google-calendar/`, `@Global()`) cria, via Google Calendar API, um evento com `conferenceData` (Meet) numa única conta Google da plataforma — não é por tenant (diferente da chave OpenAI do Spec 1). Nenhum e-mail de convite é enviado a professor/aluno (evento criado sem `attendees`), só o link é reaproveitado
- Configuração via env vars `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_REFRESH_TOKEN` — sem as 4 preenchidas, a feature fica inativa e `meetLink` permanece `null`/manual, sem quebrar o agendamento
- **Bootstrap único** (feito uma vez pelo operador da plataforma, não por tenant): `GET /super-admin/google/auth-url` (autenticado como super admin) devolve a URL de consentimento do Google → abrir no navegador e autorizar com a conta Google que vai hospedar as aulas → Google redireciona para `GET /super-admin/google/callback`, que devolve `{ refreshToken, accessToken }` → copiar o `refreshToken` para `GOOGLE_REFRESH_TOKEN` no `.env` e reiniciar o backend
- Requer um projeto no Google Cloud Console com a **Google Calendar API** ativada e credenciais OAuth 2.0 (tipo "Web application") com `GOOGLE_REDIRECT_URI` cadastrada como URI de redirecionamento autorizada

---

### Spec 4 — Presença e Acompanhamento Pedagógico (MVP)
**Tabelas:** `attendances`, `session_notes`, `student_progress`, `tasks`, `study_logs`, `activity_submissions`, `school_task_captures`, `student_grades`

**Funcionalidades:**
- Registro de presença: `presente` / `ausente` / `justificado`
- Notas de aula pelo professor ao finalizar sessão
- Tarefas criadas pelo professor; aluno marca como feita
- Linha do tempo de evolução por disciplina
- Nível do aluno: `iniciante` → `básico` → `intermediário` → `avançado`
- Alerta automático para responsável em 2 faltas seguidas
- **Diário de estudo:** aluno registra assunto estudado + quantidade de páginas lidas por sessão (`study_logs`)
- **Envio de atividade:** aluno escolhe uma tarefa pendente e faz upload (foto) da atividade após concluída e corrigida (`activity_submissions`, vinculado por `taskId`); hoje em disco local (`./uploads`), não R2 real (ver seção de Storage)
- **Tarefas com prazo:** campo `due_date` em `tasks`; sistema monitora e dispara lembretes antes do vencimento para aluno e professor
- Tarefas do tipo `trabalho`, `eureka` e `trilha` além do tipo padrão
- **Captura de tarefa da escola regular (IA):** aluno fotografa o print da tela do app/portal da escola regular; `POST /tasks/school-captures/extract` salva a imagem e, se `OPENAI_API_KEY` estiver configurada, usa visão multimodal (`gpt-4o-mini` + `image_url`) para sugerir disciplina/título/descrição/prazo — sem a chave, retorna só a imagem sem sugestão. **O aluno revisa e edita os campos em tela antes de confirmar** (`POST /tasks/school-captures/confirm`); só aí o registro é salvo em `school_task_captures` (tabela própria, não em `tasks` — sem vínculo obrigatório de professor). Visível para o professor de reforço numa seção dedicada (`GET /tasks/school-captures`, tenant-wide)
- **Notas da escola regular:** professor ou `tenant_admin` registra manualmente (sem foto/IA) a nota que o aluno tirou na escola regular — **disciplina restrita às matérias em que o aluno está matriculado no reforço** (`subjectId`, validado contra `student_enrollments`; sem matrícula na disciplina, `400`) + **unidade fixa em 4 opções** (`'1'|'2'|'3'|'4'`, exatamente 4 bimestres) + valor numérico `0-10` (`student_grades`, módulo `progress`; migration `0023` adiciona `subject_id` como FK — o campo `subject` (texto) é mantido como snapshot do nome no momento do lançamento, mesmo que a disciplina seja renomeada depois). Média 6 é só indicador visual (badge verde/vermelho), não bloqueia o lançamento de nota diferente. Distinto de qualquer avaliação de atividade do próprio reforço (que hoje não tem nota numérica, só o nível qualitativo de `student_progress`). Telas web em `/teacher/school-grades` e `/admin/school-grades` (disciplina via `<select>`, não mais texto livre). **Aluno e responsável também podem lançar** (`POST /progress/grades` aceita `teacher`/`tenant_admin`/`student`/`guardian`) — entra direto, sem confirmação do professor; aluno só lança a própria nota (`studentId` do body é ignorado e forçado para o próprio usuário); responsável só lança nota de aluno vinculado a ele (`guardian_students`), senão `403`. Seção "Notas da escola" embutida em `/student/progress` (Minha Evolução) e em `/guardian/progress` (Evolução) — sem tela própria nova, reaproveita a mesma UI de adicionar/listar das telas de professor/admin
- **Relatório de presença:** `GET /attendances/report` (`tenant_admin`) filtra por período (`from`/`to`) e sala (`roomId` opcional), retornando presença com sessão/sala/disciplina/professor já populados. Tela `/admin/attendance-report`, com KPIs de presentes/ausentes/justificados do período
- **Agenda do aluno:** registro diário do que foi trabalhado com o aluno, de todos os professores — reaproveita `session_notes` (cada sessão já é uma ocorrência datada) em vez de criar entidade nova. `GET /session-notes/student/:studentId` agrega o histórico por aluno (mais recente primeiro, com disciplina e professor de cada entrada); lançar uma entrada nova ainda exige escolher a sessão via `POST /session-notes` existente. Visível e editável por professor e admin, telas em `/teacher/student-agenda` e `/admin/student-agenda`
- **Relatório anual de desempenho:** texto livre sobre o aluno como um todo (não por disciplina), escrito por `tenant_admin` **ou** `teacher` (`student_annual_reports`, módulo `progress`). Cada envio é um registro novo e imutável, marcado com o ano (`year`) e o autor — não edita um texto existente, é um histórico (pode haver mais de um registro no mesmo ano). Telas de lançamento em `/admin/annual-reports` e `/teacher/annual-reports` (mesmo padrão de duas telas idênticas usado em "Notas da escola"), com exclusão disponível para correção (`DELETE /progress/annual-reports/:id`). Visível ao responsável **dentro da tela de Evolução já existente** (`/guardian/progress`, acima do nível por disciplina) — não é uma tela nova para o responsável

---

### Spec 5 — Comunicação
**Tabelas:** `messages`, `notifications`, `announcements`

**Funcionalidades:**
- Chat 1:1 responsável ↔ professor
- Notificações in-app: aula agendada, falta, tarefa nova
- Avisos gerais do admin para roles selecionados
- E-mail transacional via Resend: convites, reset, resumo semanal
- Push notification via Web Push
- **Lembretes de prazo de tarefas:** notificação automática para aluno e professor quando `due_date` se aproxima (D-2 e D-1); cron `0 8 * * *` verifica tarefas pendentes
- **Alerta de faltas ao final do dia:** relatório diário de ausências gerado às 18h para o `tenant_admin` entrar em contato com os responsáveis
- **WhatsApp para responsáveis (opcional):** integração via Evolution API — `EVOLUTION_API_URL` + `EVOLUTION_API_KEY` vazios → modo stub (só notificação in-app). Disparado em: falta do aluno, tarefa próxima do vencimento não entregue

---

### Spec 6 — Financeiro
**Tabelas:** `plans`, `student_plans`, `payments`

**Funcionalidades:**
- Admin cadastra pacotes (ex: 10 aulas Matemática — R$ 300)
- Matrícula do aluno em pacote; saldo decrementado por sessão realizada
- Registro de pagamento manual (ou integração Asaas/Pix opcional)
- Alerta quando aluno tem ≤ 2 aulas restantes
- Relatório financeiro mensal por tenant
- Histórico de pagamentos por aluno

**Regras:**
- `ASAAS_API_KEY` vazio → operação em modo manual sem gateway de pagamento
- Pagamentos armazenados sem dados de cartão — apenas status e referência externa

---

### Spec 7 — Relatórios e Dashboards
**Funcionalidades:**
- **Admin:** alunos ativos, presença %, receita, aulas realizadas
- **Professor:** carga horária, alunos por disciplina, tarefas pendentes
- **Responsável:** frequência, progresso, próximas aulas, saldo
- **Aluno:** próprio progresso, tarefas, calendário
- Export PDF de desempenho por aluno (BullMQ + `pdf-lib`)
- Materialized view para KPIs pesados (refresh agendado via `@nestjs/schedule`)

---

### Spec 8 — Super Admin — Plataforma
**Funcionalidades:**
- Dashboard global: tenants ativos, receita plataforma, uso de storage
- Ativar / suspender / excluir tenant
- Gestão de planos SaaS (free / pro / enterprise)
- Impersonation: entrar no tenant como admin para suporte
- Logs de auditoria globais
- Auth separado com TOTP obrigatório (2FA via `otplib`)

**Importante:** `super_admin` autentica em domínio separado — não passa pelo `TenantGuard`. É uma entidade de usuário completamente independente dos `users` dos tenants.

### Spec 9 — IA Pedagógica
**Tabelas:** `ai_student_panoramas`, `ai_activity_suggestions`, `activity_corrections`

**Funcionalidades:**
- **Panorama do aluno:** a partir do histórico de `study_logs`, `session_notes` e `student_progress`, gera um resumo automático indicando pontos fortes, assuntos que precisam de reforço e assuntos nunca estudados. Atualizado após cada sessão finalizada
- **Agrupamento por assunto comum:** identifica alunos (mesmo de turmas diferentes) que têm assuntos em comum para estudo ou atividades compartilhadas. Resultado exibido no dashboard do professor e do admin
- **Geração de atividades e quizzes:** cria exercícios personalizados baseados no que o aluno está estudando (assunto + nível atual); professor revisa antes de liberar para o aluno
- **Corretor de atividades por foto:** professor (tablet) fotografa uma atividade de livro didático já respondida à mão, sem gabarito; `POST /ai/activity-corrections` usa visão multimodal para julgar cada questão (certo/parcial/errado) com base no conteúdo esperado para a série informada, avaliando também qualidade da escrita (letra, ortografia, gramática), e gera nota estimada, resumo e uma orientação em texto pensada para leitura em voz alta ao aluno (`expo-speech` no app). Resultado salvo com `studentId` real (não texto livre) para consulta de histórico depois (`GET /ai/activity-corrections/student/:id`)

**Regras:**
- Resolução da chave OpenAI: chave própria do tenant (Spec 1) → senão `OPENAI_API_KEY` global do `.env` → senão nenhum client. Sem client → retorna sugestões de fallback predefinidas; panorama ainda é gerado com base em dados do banco (sem análise semântica)
- **Exceção — corretor de atividades não tem fallback:** sem chave (própria ou global), `POST /ai/activity-corrections` retorna 400 em vez de um resultado vazio, porque não existe correção sem IA
- **Corretor de atividades sempre usa `gpt-4o`** (não `gpt-4o-mini`, usado nas demais features do módulo) — leitura de letra manuscrita exige mais precisão que os prints de tela usados no restante do Spec 9
- Panorama recalculado via cron `0 20 * * *` para todos os alunos com atividade no dia

---

### Auto-cadastro de responsável, vídeos de onboarding e professores parceiros

**Auto-cadastro de responsável (módulo `guardian-requests`):** página pública `/register-guardian` — responsável busca o(s) aluno(s) por nome (`GET /guardian-requests/students?q=`, `@Public()`, mesmo padrão de busca por nome já usado no kiosk) e envia nome/e-mail/senha + alunos reivindicados (`POST /guardian-requests`, também `@Public()`). Isso cria só um registro `pending` em `guardian_requests` — **não cria `User` nem o vínculo `guardian_students` ainda**. O(s) `tenant_admin` são notificados in-app (`NotificationsService`). Aba "Solicitações" em `/admin/users` lista pendentes com os alunos reivindicados; `POST /guardian-requests/:id/approve` cria o `User` (`role: guardian`, `emailVerified: true`) + os vínculos `guardian_students` numa transação (`update` condicionado a `status='pending'` evita duas aprovações simultâneas da mesma solicitação); `POST /guardian-requests/:id/reject` marca como rejeitada com motivo opcional. Índice único parcial garante no máximo 1 solicitação pendente por e-mail/tenant, mas permite reenvio após rejeição. **Limitação conhecida:** nem aprovação nem rejeição notificam o responsável por e-mail (só a notificação in-app ao admin, na criação) — ele só sabe o resultado tentando logar.

**Vídeos de onboarding (módulo `onboarding`):** lista única e global (sem `tenant_id` — única exceção ao row-level tenancy do resto do schema), gerenciada pelo `super_admin` em `/super-admin/onboarding-videos` (CRUD, `SuperAdminAuthGuard`). Tenant vê em `/admin/onboarding` ("Primeiros passos"), sem nenhum gate — é só um recurso disponível, não bloqueia nada. URLs de YouTube/Vimeo são normalizadas automaticamente para formato de embed ao salvar (`OnboardingService`), aceitando o link comum colado pelo super_admin.

**Professores parceiros (módulo `partner-teachers`):** cadastro de diretório para professor externo dar aula remota — **sem `User`, sem login** (`tenant_admin` gerencia tudo em `/admin/partner-teachers`). Inclui repasse financeiro básico: `value_per_class` no cadastro do parceiro, lançamento manual de aula dada (`POST /partner-teachers/:id/sessions`, snapshot do valor no momento do lançamento — reajustar o valor do parceiro depois não muda lançamentos passados) e relatório mensal agregado (`GET /partner-teachers/report?year=&month=`). Deliberadamente **não** integrado a `sessions`/agenda/kiosk (professor parceiro não aparece na agenda real) — é só registro retroativo para saber quanto pagar no fim do mês. Link cruzado em `/admin/finance` para descoberta.

**Fora de escopo (roadmap):** videoconferência embutida dentro da própria plataforma para as aulas remotas (hoje depende de ferramenta externa, como o link do Google Meet já gerado para sessões online).

---

## Testes

### Unitário vs E2E

- **Unitário** (`.spec.ts` ao lado do arquivo): lógica pura — cálculos, transformações, regras de negócio. **Mocka tudo externo** (DB, Redis, HTTP, crons).
- **E2E** (`.e2e-spec.ts` em `test/`): fluxos completos com banco PostgreSQL real (via Docker). **Nunca mockar banco em e2e** — divergência entre mock e produção já causou bugs silenciosos em migrações.
- **Testes de isolamento de tenant obrigatórios**: todo módulo E2E deve verificar que dados de `tenant_A` não vazam para `tenant_B`.

### Padrão de mock para repositórios TypeORM

```typescript
import { getRepositoryToken } from '@nestjs/typeorm';

const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  create: jest.fn((dto) => dto),
  count: jest.fn(),
  createQueryBuilder: jest.fn().mockReturnValue({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
  }),
};

// No providers do TestingModule:
{ provide: getRepositoryToken(MinhaEntidade), useValue: mockRepo }
```

### Padrão de mock para REDIS_CLIENT

Qualquer serviço que injeta `REDIS_CLIENT` precisa deste mock no teste unitário:

```typescript
import { REDIS_CLIENT } from '../../common/redis/redis.module';

const mockRedis = {
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  setex: jest.fn().mockResolvedValue('OK'),
};

// No providers do TestingModule:
{ provide: REDIS_CLIENT, useValue: mockRedis }
```

### `jest.useFakeTimers()` para lógica temporal

Testes com `Date.now()`, `new Date()` ou crons **devem** fixar o tempo para ser determinísticos:

```typescript
beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2025-01-15T09:30:00'));
});

afterEach(() => {
  jest.useRealTimers();
});
```

Não usar `jest.useFakeTimers()` sem `jest.useRealTimers()` no teardown — vaza entre testes.

### Configuração E2E

Para rodar e2e:

1. Infra deve estar rodando: `docker compose up -d`
2. Usar banco separado (variável `DATABASE_URL_TEST` ou schema isolado)
3. Cada suite deve rodar migrations no `beforeAll` e truncar tabelas no `afterEach`
4. **Limpar o `ThrottlerStorage` no `afterEach`** — sem isso, o rate limiting acumulado de um teste vaza para o próximo e causa falsos 429

```typescript
beforeAll(async () => {
  app = await createTestApp();
  await dataSource.runMigrations();
});
afterEach(async () => {
  // limpa rate limit acumulado entre testes
  const throttler = app.get(ThrottlerStorage);
  await throttler.reset?.();

  await dataSource.query('TRUNCATE tenants CASCADE');
});
afterAll(async () => {
  await app.close();
});
```

---

## Checklist de verificação de UX

Usar este checklist ao revisar telas ou implementar novas features de interface.

### 1. Entendimento do usuário
- [ ] Existem personas documentadas?
- [ ] Estão claros os principais objetivos/tarefas dos usuários?
- [ ] O fluxo principal do sistema está alinhado com essas tarefas?

### 2. Clareza das telas
- [ ] Cada tela tem 1 objetivo principal evidente?
- [ ] Títulos e rótulos são claros e específicos?
- [ ] Há excesso de texto ou opções que podem ser removidos/simplificados?

### 3. Navegação e arquitetura
- [ ] O usuário entende onde está e como voltar (breadcrumb, título, menu)?
- [ ] Itens de menu estão agrupados por tarefa/objetivo (não por área interna da empresa)?
- [ ] A navegação é consistente em todas as telas?

### 4. Consistência visual
- [ ] Botões principais sempre com a mesma cor/estilo?
- [ ] Tipografia (tamanhos, pesos) segue um padrão?
- [ ] Espaçamentos, ícones e componentes seguem um design system (mesmo que simples)?

### 5. Fluxos de tarefas
- [ ] Tarefas mais frequentes exigem o menor número possível de passos?
- [ ] Informações e campos necessários estão na ordem lógica de preenchimento?
- [ ] Há atalhos para usuários experientes (teclado, ações rápidas)?

### 6. Formulários e erros
- [ ] Campos possuem rótulos claros e exemplos quando necessário?
- [ ] Validações acontecem em tempo real (antes de enviar)?
- [ ] Mensagens de erro explicam o problema e como resolver?
- [ ] Ações críticas permitem desfazer ou têm confirmação bem clara?

### 7. Feedback e estados
- [ ] Ao clicar em um botão, o usuário recebe feedback imediato (loading, mudança visual)?
- [ ] Tarefas longas mostram progresso (barra, etapas, percentual)?
- [ ] Estados vazios (sem dados) explicam o que é e o que fazer em seguida?

### 8. Acessibilidade básica
- [ ] Contraste de cores suficiente para leitura?
- [ ] Tamanho de fonte confortável (sem zoom) e espaçamento adequado?
- [ ] Sistema navegável por teclado nas principais tarefas?
- [ ] Ícones importantes têm texto ou tooltip de apoio?

### 9. Responsividade / mobile
- [ ] Layout se adapta bem em diferentes tamanhos de tela?
- [ ] Botões e áreas clicáveis têm tamanho adequado ao toque?
- [ ] Sem scroll horizontal indevido em telas menores?

### 10. Performance percebida
- [ ] Telas carregam rápido o suficiente para não causar frustração?
- [ ] Há indicadores visuais durante carregamentos (spinners, skeletons)?
- [ ] Operações pesadas foram divididas ou otimizadas (paginação, filtros)?

### 11. Onboarding e ajuda
- [ ] Usuário novo consegue realizar a tarefa principal sem ajuda externa?
- [ ] Existem dicas contextuais ou ajuda rápida em pontos complexos?
- [ ] Documentação/FAQ está acessível a partir do próprio sistema?

### 12. Medição e melhoria contínua
- [ ] Estão sendo medidas métricas básicas (ex: tempo de tarefa, erros, abandono)?
- [ ] Existe um canal simples para feedback do usuário dentro do produto?
- [ ] Existe rotina (mensal/trimestral) de revisão de UX com base em dados?
