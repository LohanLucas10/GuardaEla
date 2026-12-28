import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { api, encerrarDeVerdade, sair, tamanhoPin, trancar, useEstado } from '../../lib/estado';
import { GRAVE, LINHA } from '../../lib/tema';
import { Botao, e, Folha, Icone, T, Tela } from '../../ui/base';
import { Pin } from '../../ui/Pin';

const ITENS: [Href, string, string][] = [
  ['/area/contatos', 'Contatos de confiança', 'Quem recebe o aviso, convite e teste'],
  ['/area/registros', 'Registros', 'O que aconteceu, com data, lugar e áudio'],
  ['/area/historico', 'Histórico', 'Os pedidos de ajuda que você já fez'],
  ['/area/pins', 'Trocar os PINs', 'O normal e o de coação'],
  ['/tutorial', 'Treinar de novo', 'O tutorial, sem avisar ninguém'],
  ['/area/ajustes', 'Disfarce e tempo', 'O que aparece e de quanto em quanto tempo confirmar'],
];
export default function Central() {
  const { silencioso, sessao } = useEstado();
  const [aberto, setAberto] = useState(silencioso);
  const [pede, setPede] = useState(false);
  const [tam, setTam] = useState(4);
  const [erro, setErro] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const [certeza, setCerteza] = useState(false);
  useEffect(() => {
    void tamanhoPin().then(setTam);
    void api().silencioso().then(setAberto, () => undefined);
  }, []);
  const fim = async (pin: string) => {
    try {
      await encerrarDeVerdade(pin);
      setPede(false);
      setAberto(false);
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Não consegui encerrar.');
      setN(n + 1);
    }
  };
  return (
    <Tela titulo="GuardaEla" aoVoltar={() => { router.dismissTo('/'); trancar(); }}>
      {aberto ? (
        <View style={{ backgroundColor: '#FBE4E8', borderRadius: 16, padding: 16, gap: 12 }}>
          <T forte tam={18} style={{ color: GRAVE }}>Seus contatos ainda estão te acompanhando</T>
          <T>Você usou o PIN de coação. Eles continuam vendo onde você está até você encerrar por aqui.</T>
          <Botao cor={GRAVE} texto="Estou segura, encerrar" aoTocar={() => { setErro(null); setPede(true); }} />
        </View>
      ) : null}
      {sessao?.demo ? <T suave>Isto é a demonstração, nada foi enviado para ninguém.</T> : null}
      <View>
        {ITENS.map(([rota, nome, detalhe]) => (
          <Pressable key={nome} accessibilityRole="button" onPress={() => router.push(rota)} style={[e.linha, { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: LINHA }]}>
            <View style={{ flex: 1 }}>
              <T forte tam={17}>{nome}</T>
              <T suave tam={15}>{detalhe}</T>
            </View>
            <Icone nome="frente" tam={20} />
          </Pressable>
        ))}
      </View>
      <Botao tipo="texto" cor={GRAVE} texto={certeza ? 'Toque de novo para sair da conta' : 'Sair da conta'} aoTocar={() => (certeza ? void sair() : setCerteza(true))} />
      <T suave tam={14}>Em risco imediato, ligue 190. Para orientação, ligue 180.</T>
      <Folha aberta={pede} fechar={() => setPede(false)}>
        <T forte tam={20} style={{ textAlign: 'center' }}>Digite o seu PIN normal</T>
        <Pin tamanho={tam} aoCompletar={(p) => void fim(p)} erro={erro} limpar={n} />
      </Folha>
    </Tela>
  );
}
