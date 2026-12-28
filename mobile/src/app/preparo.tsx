import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ajustar, useEstado } from '../lib/estado';
import { pedirNotificacoes } from '../lib/lembretes';
import { pedirLocalizacao } from '../lib/localizacao';
import { ALERTA, OK, TEMAS } from '../lib/tema';
import { Botao, e, T, Tela } from '../ui/base';
import { Contatos } from '../ui/Contatos';
import { EscolhaDisfarce } from '../ui/EscolhaDisfarce';
import { EscolhaPins } from '../ui/EscolhaPins';

export default function Preparo() {
  const { ajustes, sessao } = useEstado();
  const [passo, setPasso] = useState(0);
  const [n, setN] = useState(0);
  const [local, setLocal] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState<boolean | null>(null);
  const conta = useCallback((x: number) => setN(x), []);
  const loja = TEMAS[ajustes.disfarce].loja;
  const segue = <Botao texto="Continuar" aoTocar={() => setPasso(passo + 1)} />;
  const titulos = ['Quem vai te ajudar', 'Seus dois PINs', 'Permissões', 'O disfarce', 'Aprenda antes de precisar'];
  const linha = (a: string, b: string) => (
    <View key={a} style={{ gap: 2 }}>
      <T forte>{a}</T>
      <T suave tam={15}>{b}</T>
    </View>
  );
  return (
    <Tela titulo={titulos[passo]} aoVoltar={passo ? () => setPasso(passo - 1) : undefined}
      pe={passo === 0 ? <Botao texto="Continuar" desligado={!n} aoTocar={() => setPasso(1)} /> : passo === 2 || passo === 3 ? segue : passo === 4 ? <Botao texto="Entendi, abrir o app" aoTocar={() => void ajustar({ preparado: true })} /> : null}>
      <T suave tam={14}>{`Passo ${passo + 1} de 5`}</T>
      {passo === 0 ? (
        <>
          <T>Até cinco pessoas que largariam tudo para te ajudar. Cada uma abre o convite do Telegram uma vez, e aí os avisos chegam na hora, sem custo.</T>
          <Contatos aoMudar={conta} />
        </>
      ) : passo === 1 ? (
        <EscolhaPins aoSalvar={() => setPasso(2)} />
      ) : passo === 2 ? (
        <>
          <View style={e.caixa}>
            <T forte tam={18}>Localização</T>
            <T suave>Só é usada enquanto um pedido de ajuda estiver aberto, e continua com a tela bloqueada.</T>
            {sessao?.demo ? <T style={{ color: OK }}>Na demonstração usamos um trajeto pronto</T> : local === null ? <Botao texto="Permitir localização" aoTocar={() => void pedirLocalizacao().then(setLocal)} /> : <T style={{ color: local ? OK : ALERTA }}>{local ? 'Permitida' : 'Sem ela, seus contatos recebem o aviso mas não sabem onde você está. Dá para mudar nas configurações do celular'}</T>}
          </View>
          <View style={e.caixa}>
            <T forte tam={18}>Notificações</T>
            <T suave>{loja ? 'O lembrete para confirmar que você está bem aparece como se fosse da loja.' : 'Para lembrar você de confirmar que está bem.'}</T>
            {aviso === null ? <Botao tipo="leve" texto="Permitir notificações" aoTocar={() => void pedirNotificacoes().then(setAviso)} /> : <T style={{ color: aviso ? OK : ALERTA }}>{aviso ? 'Permitidas' : 'Sem lembretes, você precisa lembrar de abrir o app'}</T>}
          </View>
        </>
      ) : passo === 3 ? (
        <>
          <T>É isso que qualquer pessoa vai ver ao abrir o app no seu celular.</T>
          <EscolhaDisfarce />
        </>
      ) : loja ? (
        <View style={[e.caixa, { gap: 16 }]}>
          {linha('Pedir ajuda', 'Segure "Fazer pedido" por dois segundos. Não precisa escolher nada antes')}
          {linha('Saber se avisou', 'Quando aparecer "A cozinha recebeu seu pedido", seus contatos já foram avisados')}
          {linha('Dizer que está bem', 'Toque em "Está tudo certo". Se você não responder na hora marcada, eles recebem outro aviso')}
          {linha('Encerrar', 'Toque em "Recebi meu pedido" e digite o PIN. Sob pressão, digite o de coação')}
          {linha('Falar com a polícia', '"Falar com a loja" abre o telefone já com o 190')}
          {linha('Voltar aqui', 'Em Perfil, digite o seu PIN no campo de cupom')}
        </View>
      ) : (
        <View style={[e.caixa, { gap: 16 }]}>
          {linha('Pedir ajuda', 'Segure o botão por dois segundos')}
          {linha('Dizer que está bem', 'Toque em "Estou bem". Se você não responder na hora marcada, seus contatos recebem outro aviso')}
          {linha('Encerrar', 'Digite o PIN. Sob pressão, digite o de coação')}
        </View>
      )}
    </Tela>
  );
}
