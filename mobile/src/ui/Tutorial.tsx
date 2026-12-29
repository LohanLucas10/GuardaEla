import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { conferirPin, tamanhoPin } from '../lib/estado';
import { ALERTA, falas, GRAVE, OK } from '../lib/tema';
import { Botao, Campo, e, Icone, T, Tela, useTema } from './base';
import { Pin } from './Pin';
import { Segura } from './Segura';

/** Ensina fazendo. Nada aqui fala com o servidor: é treino do começo ao fim. */
export function Tutorial({ aoTerminar, aoSair, fim = 'Terminar' }: { aoTerminar: () => void; aoSair?: () => void; fim?: string }) {
  const t = useTema();
  const f = falas(t.loja);
  const [i, setI] = useState(0);
  const [feito, setFeito] = useState<Record<string, boolean>>({});
  const [solto, setSolto] = useState(false);
  const [tam, setTam] = useState(4);
  const [erro, setErro] = useState<string | null>(null);
  const [limpa, setLimpa] = useState(0);
  const [cupom, setCupom] = useState('');
  useEffect(() => void tamanhoPin().then(setTam), []);
  const marca = (k: string) => setFeito((x) => ({ ...x, [k]: true }));

  const digitou = async (pin: string, quero: 'ok' | 'coacao') => {
    const r = await conferirPin(pin).catch(() => 'errado' as const);
    setLimpa((n) => n + 1);
    if (r === quero) {
      setErro(null);
      marca(quero);
    } else setErro(r === 'errado' ? 'Não é nenhum dos seus dois PINs' : quero === 'ok' ? 'Esse é o de coação, agora use o normal' : 'Esse é o normal, agora use o de coação');
  };
  const situacao = (bom: boolean, texto: string, sentido: string) => (
    <View style={{ gap: 8 }}>
      <View style={[e.caixa, { flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bom ? '#E3F4EB' : '#FCEFE0', alignItems: 'center', justifyContent: 'center' }}>
          <Icone nome={bom ? 'certo' : t.loja ? 'sacola' : 'relogio'} cor={bom ? OK : ALERTA} tam={22} />
        </View>
        <T forte style={{ flex: 1 }}>{texto}</T>
      </View>
      <T suave>{sentido}</T>
    </View>
  );
  const certo = (texto: string) => (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#E3F4EB', borderRadius: 14, padding: 14 }}>
      <T style={{ color: OK }}>{texto}</T>
    </View>
  );
  const dois = (tela: string, contatos: string, grave?: boolean) => (
    <View style={[e.caixa, { gap: 12 }]}>
      <View><T suave tam={14}>Na sua tela</T><T forte>{tela}</T></View>
      <View><T suave tam={14}>Para os seus contatos</T><T forte style={{ color: grave ? GRAVE : OK }}>{contatos}</T></View>
    </View>
  );

  const passos: { chave: string; titulo: string; corpo: ReactNode; treino?: boolean }[] = [
    {
      chave: 'pedir', titulo: 'Pedir ajuda', treino: true,
      corpo: (
        <>
          <T>{t.loja ? 'O botão "Fazer pedido" é o seu pedido de ajuda. Não precisa escolher nenhum prato antes.' : 'O botão grande avisa todos os seus contatos de uma vez.'} Segure por dois segundos, até encher.</T>
          <Segura redondo={!t.loja} texto={t.loja ? 'Fazer pedido' : 'Pedir ajuda'} segurando={t.loja ? 'Confirmando' : 'Continue segurando'} aoCompletar={() => { setSolto(false); marca('pedir'); }} aoSoltar={() => setSolto(true)} />
          {feito.pedir ? certo('Foi isso. Valendo, seus contatos já estariam vendo onde você está. Aqui era só treino.') : solto ? <T style={{ color: ALERTA }}>Soltou antes. É assim que um toque sem querer não avisa ninguém. Tente de novo.</T> : null}
        </>
      ),
    },
    {
      chave: 'saiu', titulo: 'Saber se o aviso saiu',
      corpo: (
        <>
          <T>Depois de pedir, olhe esta linha embaixo do mapa. Ela só fica verde quando alguém recebeu de verdade.</T>
          {situacao(true, f.recebido(2, 2), 'Seus contatos foram avisados e têm o link do mapa.')}
          {situacao(false, f.semRede, 'Você está sem internet. Não precisa fazer nada, o aviso sai sozinho quando a rede voltar.')}
          <T>{`Na dúvida, "${f.ligar}" ${t.loja ? 'abre o telefone já com o 190 digitado' : 'abre o telefone com o número pronto'}.`}</T>
        </>
      ),
    },
    {
      chave: 'bem', titulo: 'Dizer que está bem', treino: true,
      corpo: (
        <>
          <T>De tempos em tempos o app pergunta se está tudo bem. Se você não responder até a hora marcada, seus contatos recebem outro aviso.</T>
          <View style={e.caixa}>
            <T forte>{f.conferir}</T>
            <T suave tam={15}>{f.ate('21:40')}</T>
            <Botao texto={f.conferirBotao} aoTocar={() => marca('bem')} />
          </View>
          {feito.bem ? certo('Pronto, o relógio recomeça. Responder não encerra o pedido, seus contatos continuam acompanhando.') : null}
        </>
      ),
    },
    {
      chave: 'ok', titulo: 'Encerrar quando estiver segura', treino: true,
      corpo: (
        <>
          <T>{`Toque em "${f.encerrar}" e digite o seu PIN normal. Pratique agora.`}</T>
          {feito.ok ? dois(t.loja ? 'Volta para a loja' : 'Volta para o painel', 'Ela encerrou, está tudo bem') : <Pin tamanho={tam} aoCompletar={(p) => void digitou(p, 'ok')} erro={erro} limpar={limpa} />}
        </>
      ),
    },
    {
      chave: 'coacao', titulo: 'Se alguém te obrigar a encerrar', treino: true,
      corpo: (
        <>
          <T>Digite o outro PIN, o de coação. Quem estiver olhando vê a mesma coisa que veria com o normal.</T>
          {feito.coacao ? (
            <>
              {dois(t.loja ? 'Volta para a loja' : 'Volta para o painel', 'Foi obrigada a encerrar. Não ligue para ela, ligue 190', true)}
              <T>{`Eles continuam vendo o mapa até você encerrar de verdade: ${t.loja ? 'entre na parte escondida' : 'toque em Configurar'} com o PIN normal e confirme que está segura.`}</T>
            </>
          ) : <Pin tamanho={tam} aoCompletar={(p) => void digitou(p, 'coacao')} erro={erro} limpar={limpa} />}
        </>
      ),
    },
    ...(t.loja
      ? [{
          chave: 'cupom', titulo: 'Achar a parte escondida', treino: true,
          corpo: (
            <>
              <T>Contatos, PINs, este tutorial e a opção de tirar o disfarce ficam atrás do campo de cupom, na aba Perfil. O cupom é o seu PIN normal.</T>
              <View style={[e.caixa, { gap: 14 }]}>
                <Campo rotulo="Cupom de desconto" value={cupom} onChangeText={setCupom} autoCorrect={false} autoComplete="off" keyboardType="number-pad" />
                <Botao texto="Usar cupom" aoTocar={() => void conferirPin(cupom.trim()).then((r) => (r === 'ok' ? (setErro(null), marca('cupom')) : setErro('Cupom inválido ou vencido')), () => setErro('Não consegui conferir agora'))} />
                {erro && !feito.cupom ? <T style={{ color: GRAVE }}>{`${erro}. É isso que qualquer outra pessoa veria`}</T> : null}
              </View>
              {feito.cupom ? certo('É por aqui que você entra. Para qualquer outra pessoa, é só um cupom que não funciona.') : null}
            </>
          ),
        }]
      : [{
          chave: 'disfarce', titulo: 'O disfarce, se um dia precisar',
          corpo: (
            <>
              <T>Este é o painel normal. Se você achar que alguém pode olhar o seu celular, toque em "Disfarçar" e o app passa a parecer uma doceria ou um restaurante, por dentro e no ícone.</T>
              <T>Os botões continuam fazendo a mesma coisa, só mudam de nome. Quando você ligar pela primeira vez, este tutorial aparece de novo com as palavras da loja.</T>
            </>
          ),
        }]),
    {
      chave: 'limites', titulo: 'O que ele não faz',
      corpo: (
        <>
          <T>Sem internet, o aviso espera. Sem bateria, seus contatos ficam com a última posição e são avisados quando você não responder.</T>
          <T>{t.loja ? 'O disfarce aguenta uma olhada rápida, não alguém que examine o aparelho com calma. Nas configurações do celular ele aparece como Nina.' : 'Ele não chama a polícia sozinho. Quem liga para o 190 é você ou os seus contatos.'}</T>
          <T forte>Combine com cada contato o que fazer quando o aviso chegar, e mande um teste para todos.</T>
          <T suave>Emergência, 190. Central de Atendimento à Mulher, 180.</T>
        </>
      ),
    },
  ];
  const p = passos[Math.min(i, passos.length - 1)]!;
  const ultimo = i === passos.length - 1;
  const vai = (n: number) => { setErro(null); setSolto(false); setLimpa((x) => x + 1); setI(n); };
  const espera = p.treino && !feito[p.chave];
  return (
    <Tela titulo={p.titulo} aoVoltar={i ? () => vai(i - 1) : aoSair}
      pe={<Botao tipo={espera ? 'leve' : 'cheio'} texto={ultimo ? fim : espera ? 'Pular este treino' : 'Continuar'} aoTocar={() => (ultimo ? aoTerminar() : vai(i + 1))} />}>
      <T suave tam={14}>{`Treino, ${i + 1} de ${passos.length}`}</T>
      <View key={p.chave} style={{ gap: 18 }}>{p.corpo}</View>
    </Tela>
  );
}
