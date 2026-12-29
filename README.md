# GuardaEla

Ela segura um botão por dois segundos e até cinco pessoas de confiança recebem um aviso com um mapa ao vivo de onde ela está.

O app abre num painel de emergência comum. Se ela achar que alguém pode mexer no celular, liga o disfarce e ele passa a parecer uma doceria ou um restaurante, inclusive no ícone, onde "Fazer pedido" é o pedido de ajuda.

<img src="docs/telas.webp" width="100%" alt="Quatro telas: o painel normal, o app disfarçado de doceria, o pedido em andamento com mapa e a página que o contato vê quando ela usa o PIN de coação.">

> **Em teste.** Está no ar em [guardaela.lohanborges80.workers.dev](https://guardaela.lohanborges80.workers.dev) para teste, mas ainda não passou por uso de verdade, então não conte com ele para se proteger. Em risco imediato ligue **190**, e para orientação ligue **180**.

> **In English:** a personal safety app with an optional food delivery disguise. Holding a button alerts up to five trusted contacts with a live map. It has a duress PIN that fakes the end of the alert, real street routing to notice when she is being taken somewhere else, and an offline queue. FastAPI, SQLAlchemy and React Native (Expo), with tests on SQLite and PostgreSQL.

## O disfarce

O disfarce é opcional e só serve se ela souber ler a tela, então cada texto da loja tem um sentido certo. O app tem um tutorial de treino, em que ela segura o botão e digita os dois PINs sem avisar ninguém, e ele aparece com as palavras da loja quando o disfarce é ligado.

O ícone na tela do celular muda junto, sem instalar outra versão. No Android o nome também muda. No iPhone a Apple só deixa trocar o ícone, então o nome embaixo dele é sempre Nina, que serve para os dois casos. Isso fica em [`modules/disfarce`](mobile/modules/disfarce) e [`plugins/caras.js`](mobile/plugins/caras.js).

| Na tela | De verdade |
|---|---|
| A cozinha recebeu seu pedido | Os contatos foram avisados |
| A cozinha ainda não recebeu | Sem internet, o aviso não saiu e está tentando de novo |
| Está tudo certo com o seu pedido? | Confirme que está bem até a hora marcada |
| Recebi meu pedido | Encerrar, com o PIN |
| Falar com a loja | Abre o telefone com o 190 |
| Cupom de desconto, no Perfil | O PIN normal abre a parte escondida |

## O PIN de coação

São dois PINs. O normal encerra. O de coação mostra exatamente a mesma tela, mas os contatos recebem "ela foi obrigada a encerrar, não ligue para ela, ligue 190" e continuam vendo o mapa. A conferência acontece no aparelho, então os dois respondem no mesmo tempo, com ou sem internet.

## Como o desvio de rota decide

Sair do caminho não basta, porque gente corta caminho, o GPS pula e o motorista pega outra rua. O alerta só sai quando ela passa 45 segundos fora da rota e, mesmo recalculando o caminho dali, ficou mais de 400 metros mais longe do destino do que já esteve. Está em [`route_watch.py`](backend/services/route_watch.py), e se for ler um arquivo só, vai nesse.

## Rodar o servidor

Precisa de Python 3.11 ou mais novo.

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # no Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp ../.env.example .env
uvicorn main:app --reload --no-access-log
python -m pytest
```

Os avisos automáticos e gratuitos saem por um robô do Telegram. Fale com o [@BotFather](https://t.me/BotFather), mande `/newbot` e preencha `TELEGRAM_BOT_TOKEN` e `TELEGRAM_BOT_USERNAME` no `.env`. Cada contato abre o convite uma vez, porque robô não pode puxar conversa. O e-mail entra como reserva, com as variáveis `SMTP_`.

Quem usou uma versão anterior precisa apagar o `guardaela.db`, porque as tabelas mudaram e ainda não há migração.

## Colocar no ar de graça

O mesmo código roda no plano gratuito da Cloudflare, na pasta [`backend/nuvem`](backend/nuvem). O servidor inteiro mora num Durable Object, com o SQLite dentro dele, e enquanto existe um pedido de ajuda aberto um alarme acorda o objeto a cada 30 segundos para ver quem não confirmou. Era isso que uma hospedagem gratuita que dorme não faria.

Lá não existem threads, e uma conexão TLS feita pelo Python estourava o tempo de processamento. Por isso o [`entrada.py`](backend/nuvem/entrada.py) roda tudo no mesmo lugar e o [`rede.py`](backend/nuvem/rede.py) faz o httpx sair pelo `fetch` da plataforma.

```bash
cd mobile && npx expo export -p web && cd ../backend/nuvem
bash monta.sh
uv run pywrangler deploy
npx wrangler secret put JWT_SECRET            # um texto aleatório longo, só na primeira vez
npx wrangler deploy -c porta/wrangler.jsonc   # o app e a página do contato
```

Para ligar os avisos, ponha o `TELEGRAM_BOT_TOKEN` como segredo do `guardaela-servidor`. O nome do robô e a ligação com o Telegram ele resolve sozinho.

## Rodar o app

```bash
cd mobile
npm install
npx expo start --web    # a demonstração funciona sem servidor
```

O instalador Android sai pronto da aba **Actions**, em três versões: a normal, com o nome GuardaEla, e duas em que até o nome e o ícone na tela do celular são de doceria ou de cantina. A localização com a tela bloqueada só funciona no app instalado, não no Expo Go nem no navegador.

O do iPhone sai do mesmo lugar, no fluxo **iphone**, como um `.ipa` sem assinatura. Para instalar no seu aparelho sem pagar a conta de desenvolvedor, use o [Sideloadly](https://sideloadly.io) com o seu Apple ID. A Apple faz esse tipo de instalação valer por 7 dias, depois é só repetir.

## O que vai para fora

Ao encerrar com o PIN normal, o servidor apaga o trajeto, a rota e o destino. Durante o pedido, as coordenadas de saída e destino vão sem nome para o serviço de rotas do FOSSGIS, o texto da busca vai para o Photon ou, na falta dele, para o Nominatim, e o mapa vem do OpenFreeMap. São serviços gratuitos e comunitários, com limite de uso: o [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) pede no máximo uma busca por segundo e não permite completar enquanto digita, e o app respeita isso. Com muita gente usando, é preciso hospedar os seus.

## O que ainda falta

Migração de banco. Mensagem automática no WhatsApp, que é paga. iPhone na App Store, que precisa de conta de desenvolvedor paga. E um disfarce resiste a uma olhada, não a alguém que examine o aparelho a fundo.

Mapa © colaboradores do OpenStreetMap, OpenMapTiles e OpenFreeMap. MapLibre GL JS, licença BSD.
