# GuardaEla

Ferramenta digital gratuita de segurança para mulheres em situações de risco
durante deslocamentos. GuardaEla não substitui as autoridades competentes —
é um recurso complementar que reduz o tempo entre o "algo está errado" e o
"alguém sabe onde eu estou".

> Em risco imediato, ligue **190** (Polícia) ou **180** (Central da Mulher).
> Este app é um recurso complementar.

> **Em reforma.** O backend está completo e testado. O app do celular ainda não
> abre a partir deste repositório, porque parte das telas e dos serviços está
> sendo refeita. Não use para se proteger de verdade por enquanto.

---

## Visão do produto

Uma usuária com o celular na mão, possivelmente andando rápido e olhando em
volta, precisa de:

1. **Um toque que funciona no primeiro impulso.** Botão grande, toque longo
   de 2s (evita acidente), sem modais no fluxo crítico.
2. **Contatos avisados imediatamente.** Até 5 pessoas de confiança recebem
   e-mail do GuardaEla com link de rastreamento em tempo real.
3. **Checkpoints de segurança.** A cada 5, 10 ou 15 minutos, a usuária
   confirma que está bem. Se não confirmar, o sistema escalona automaticamente.
4. **Registro de evidências.** Um diário estruturado — o quê, quando, onde,
   como — com opção de áudio gravado localmente.
5. **Detecção de padrões anômalos.** Parada prolongada no mesmo ponto ou
   desvio significativo de rota dispara alerta secundário aos contatos.

---

## Arquitetura

```
guardaela/
├── backend/                 FastAPI + SQLAlchemy + SQLite
│   ├── main.py              entrada da API + worker de checkpoint
│   ├── database.py
│   ├── models.py
│   ├── schemas.py           Pydantic v2
│   ├── security.py          JWT + bcrypt + dependência de usuária
│   ├── config.py
│   ├── routers/             auth, contacts, emergency, location, alerts, evidence
│   └── services/            notify (SMTP), escalation (checkpoints), location_analysis (Haversine)
│
└── mobile/                  React Native + Expo SDK 50 + TypeScript estrito
    ├── app/                 expo-router
    │   ├── _layout.tsx
    │   ├── (tabs)/          index, contacts, evidence, history, settings
    │   ├── emergency/       active, checkpoints
    │   └── auth/            login, register
    ├── components/          EmergencyButton, LocationShare, CheckpointTimer, Notice
    ├── hooks/               useAuth, useEmergency, useLocation
    ├── services/            api, storage
    └── theme.ts
```

Decisões centrais:
- **SQLite no MVP**, modelado com cuidado para migrar para Postgres sem
  reescrita: tipos nativos SQL, índices explícitos, `ondelete` definido.
- **Worker de checkpoint in-process** (asyncio) para simplificar o MVP. Em
  produção, trocar para um agendador externo (RQ, Celery, APScheduler ou
  um cron do provedor de hosting).
- **SMTP sem dependência externa.** Quando `SMTP_HOST` está vazio, os alertas
  são logados em vez de enviados — simplifica o desenvolvimento sem
  mock data espalhado no código.
- **Expo Router file-based**, TypeScript estrito com `exactOptionalPropertyTypes`.

---

## Endpoints da API

Todos protegidos por JWT, exceto `/auth/*`, `/location/track/{token}`,
`/`, `/health`.

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/auth/register` | Cria conta e retorna token |
| POST | `/auth/login` | Login via form (OAuth2 password flow) |
| GET/POST/PUT/DELETE | `/contacts` | CRUD de contatos de confiança (máx 5) |
| POST | `/emergency/start` | Inicia emergência, dispara alertas, agenda 1º checkpoint |
| GET  | `/emergency/active` | Retorna emergência ativa, se houver |
| POST | `/emergency/end` | Encerra com PIN, apaga `LocationPoint`s |
| POST | `/emergency/checkpoint/confirm` | Confirma o próximo checkpoint |
| GET  | `/emergency/history` | Histórico de emergências (só metadados) |
| POST | `/location/update` | Envia ponto GPS para emergência ativa |
| GET  | `/location/track/{token}` | **Público.** Última localização conhecida |
| POST | `/alerts/resend` | Reenvia alerta inicial aos contatos |
| GET/POST/DELETE | `/evidence` | Registro de evidências da usuária |

Swagger interativo: `http://localhost:8000/docs`.

---

## Requisitos

- Python 3.11+
- Node.js 18+ (recomendado 20)
- Expo CLI: `npm install -g expo-cli` (opcional — `npx expo` funciona)
- Um celular com o app **Expo Go** instalado para testar no dispositivo,
  ou Android Studio / Xcode para emulador.

---

## Instalação

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
```

Ajuste `backend/.env`:
- `JWT_SECRET` — valor longo e aleatório
- `PUBLIC_BASE_URL` — URL onde o backend é acessível publicamente (necessário
  para que o link de rastreamento chegue aos contatos abrindo nesse host)
- `SMTP_*` — opcional em desenvolvimento. Quando vazios, os e-mails são
  logados. Para usar SendGrid, defina `SMTP_HOST=smtp.sendgrid.net`,
  `SMTP_PORT=587`, `SMTP_USER=apikey`, `SMTP_PASSWORD=<sua-chave>`.

Rodar:

```bash
uvicorn main:app --reload
```

### 2. Mobile

```bash
cd mobile
npm install
```

Edite `mobile/app.json` → `expo.extra.apiBaseUrl` para apontar para o seu
backend. Para testar no dispositivo físico com Expo Go, use o IP da sua
máquina na rede local (ex.: `http://192.168.0.10:8000`), pois `localhost`
dentro do celular aponta para o próprio celular.

Rodar:

```bash
npm start
# Pressione i para iOS, a para Android, ou escaneie o QR Code com o Expo Go
```

---

## Fluxo end-to-end

1. **Cadastro**: app mobile → `POST /auth/register` → token JWT.
2. **Contatos**: cadastrar pelo menos 1 contato de confiança.
3. **Emergência**: usuária pressiona o botão por 2s, define PIN de
   encerramento e intervalo de checkpoint.
4. **Alerta inicial**: `/emergency/start` cria o evento, agenda o primeiro
   checkpoint e dispara e-mails aos contatos com link público de rastreamento.
5. **Localização**: a cada 15s o app envia `/location/update`. O backend roda
   detecção de parada prolongada e desvio de rota.
6. **Checkpoints**: usuária confirma dentro do intervalo. Um worker interno
   varre checkpoints vencidos a cada 30s. Falha → alerta aos contatos.
7. **Escalonamento**: 3 checkpoints perdidos → status `escalated`, alerta
   urgente aos contatos.
8. **Encerramento**: com PIN. Os `LocationPoint`s são apagados, evento
   mantido como metadado no histórico.

---

## Limitações do MVP

- SMS, WhatsApp e push via FCM **não estão implementados** — apenas e-mail.
  Em produção, o serviço `notify` deve ganhar provedores adicionais com
  fallback.
- Áudio de evidências é salvo **localmente no dispositivo**. Apenas metadados
  vão ao servidor. Upload seguro (criptografado em repouso, escopo por
  usuária) é próximo passo.
- Worker de checkpoint roda no processo do FastAPI. Falhas no processo
  atrasam detecções. Em produção, mover para agendador externo.
- Sem recuperação de senha por e-mail ainda.
- Sem autenticação multi-fator.
- Sem modo offline para emergência. O app precisa de conectividade.

---

## Limites éticos — escolhas conscientes do projeto

1. **Sem modo dissuasão simulando autoridades.** Nenhum áudio que imite
   polícia, SAMU ou Bombeiros.
2. **Alertas sempre identificados como GuardaEla.** Nunca simulam uma
   mensagem pessoal da usuária — isso preserva a credibilidade do aviso e a
   integridade da relação com os contatos.
3. **Avisos legais em toda tela relevante**: "Em risco imediato, ligue 190
   ou 180. Este app é um recurso complementar."
4. **Privacidade de localização**: coordenadas GPS são apagadas ao encerrar
   a emergência. Só metadados permanecem no histórico.
5. **Nenhuma promessa de proteção garantida.** A linguagem do app reflete o
   que ele realmente faz: alertar, registrar, rastrear — não proteger.

---

## Próximos passos

- Canais adicionais: SMS via Twilio, WhatsApp via Cloud API, push via FCM/APNS.
- Upload de áudio criptografado para evidências.
- Migração para Postgres + Alembic + deploy em Render/Fly.io.
- Worker de checkpoint externo (Celery ou cron gerenciado).
- Recuperação de conta via e-mail.
- Tela pública de rastreamento com mapa (HTML servido pelo backend).
- Hardening de rate limit em `/auth/*` e `/location/update`.
- Testes de integração para fluxo completo da emergência.
- Modo baixo consumo de bateria para deslocamentos longos.

---

## Aviso de responsabilidade

GuardaEla é um projeto em desenvolvimento oferecido como ferramenta
complementar de segurança. O uso é por conta e risco da usuária. Os
mantenedores não se responsabilizam por falhas de rede, de dispositivo ou
de terceiros que impeçam o funcionamento do sistema. **Em qualquer situação
de risco imediato, o primeiro recurso deve sempre ser o contato com
autoridades públicas pelos canais oficiais (190, 180, 193).**
