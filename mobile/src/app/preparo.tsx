import { TROCA } from '../lib/icone';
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
import { Tutorial } from '../ui/Tutorial';

export default function Preparo() {
  const { ajustes, sessao } = useEstado();
  const [passo, setPasso] = useState(0);
  const [n, setN] = useState(0);
  const [local, setLocal] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState<boolean | null>(null);
  const conta = useCallback((x: number) => setN(x), []);
  const loja = TEMAS[ajustes.disfarce].loja;
  const segue = <Botao texto="Continuar" aoTocar={() => setPasso(passo + 1)} />;
  const titulos = ['Quem vai te ajudar', 'Seus dois PINs', 'Permissões', 'Como o app aparece'];
  if (passo === 4) return <Tutorial aoSair={() => setPasso(3)} aoTerminar={() => void ajustar({ preparado: true })} fim="Abrir o app" />;
  return (
    <Tela titulo={titulos[passo]} aoVoltar={passo ? () => setPasso(passo - 1) : undefined}
      pe={passo === 0 ? <Botao texto="Continuar" desligado={!n} aoTocar={() => setPasso(1)} /> : passo === 2 || passo === 3 ? segue : null}>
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
          {TROCA === 'nada' ? null : <T suave>Nas perguntas do celular ele se chama Nina. É de propósito, para não aparecer GuardaEla onde outra pessoa pode ler.</T>}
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
          <T>O painel normal serve para a maioria das pessoas. O disfarce é para quem tem medo de que alguém mexa no celular, e dá para ligar depois com um toque.</T>
          <EscolhaDisfarce />
        </>
      ) : null}
    </Tela>
  );
}
