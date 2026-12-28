import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Lugar, Modo } from '../lib/api';
import { ajustar, api, useEstado } from '../lib/estado';
import { ondeEstou } from '../lib/localizacao';
import { GRAVE, LINHA } from '../lib/tema';
import { Botao, Campo, e, Icone, T, Tela, useTema } from '../ui/base';
import { Mapa } from '../ui/Mapa';

export default function Endereco() {
  const t = useTema();
  const { ajustes, sessao } = useEstado();
  const [q, setQ] = useState('');
  const [lista, setLista] = useState<Lugar[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState(false);
  const [noMapa, setNoMapa] = useState(false);
  const [centro, setCentro] = useState<[number, number] | null>(null);
  const perto = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (!sessao?.demo) void ondeEstou(6000).then((p) => { if (p) { perto.current = [p.longitude, p.latitude]; setCentro((c) => c ?? perto.current); } });
  }, [sessao?.demo]);
  // Só busca quando ela pede: é a regra dos serviços gratuitos que usamos.
  const buscar = async () => {
    if (q.trim().length < 3) return setErro('Escreva pelo menos três letras.');
    setErro(null);
    setBusca(true);
    try {
      setLista(await api().buscar(q.trim(), perto.current));
    } catch (x) {
      setLista(null);
      setErro(x instanceof Error ? x.message : 'Não consegui buscar.');
    }
    setBusca(false);
  };
  const escolhe = async (l: Lugar | null) => {
    await ajustar({ destino: l, salvos: l ? [l, ...ajustes.salvos.filter((s) => s.label !== l.label)].slice(0, 5) : ajustes.salvos });
    router.back();
  };
  if (noMapa) {
    return (
      <Tela titulo="Marcar no mapa" aoVoltar={() => setNoMapa(false)} rolar={false}
        pe={<Botao texto="Usar este ponto" desligado={!centro} aoTocar={() => void escolhe({ label: 'Ponto no mapa', detail: '', latitude: centro![1], longitude: centro![0] })} />}>
        <Mapa dados={{ cor: t.cor, escolha: true, centro: centro ?? [-43.186, -22.9705], vai: perto.current }} aoMover={setCentro} />
      </Tela>
    );
  }
  const linha = (l: Lugar) => (
    <Pressable key={`${l.latitude},${l.longitude}`} accessibilityRole="button" onPress={() => void escolhe(l)} style={[e.linha, { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: LINHA }]}>
      <Icone nome="pino" cor={t.cor} />
      <View style={{ flex: 1 }}>
        <T forte linhas={1}>{l.label}</T>
        {l.detail ? <T suave tam={14} linhas={1}>{l.detail}</T> : null}
      </View>
    </Pressable>
  );
  const modos: [Modo, string][] = [['foot', 'A pé'], ['bike', 'Bicicleta'], ['car', 'Carro']];
  return (
    <Tela titulo={t.loja ? 'Endereço de entrega' : 'Para onde você vai'} aoVoltar={() => router.back()}>
      <Campo rotulo="Rua, bairro ou lugar" value={q} onChangeText={setQ} autoCorrect={false} returnKeyType="search" onSubmitEditing={() => void buscar()} />
      <Botao texto="Buscar" aoTocar={() => void buscar()} ocupado={busca} />
      {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
      {lista ? <View>{lista.length ? lista.map(linha) : <T suave>Nada com esse nome por aqui. Tente a rua com o bairro.</T>}</View> : ajustes.salvos.length ? <View><T suave tam={14}>Usados há pouco</T>{ajustes.salvos.map(linha)}</View> : null}
      <Botao tipo="leve" texto="Marcar no mapa" aoTocar={() => setNoMapa(true)} />
      <View style={{ gap: 8 }}>
        <T forte tam={15}>{t.loja ? 'Como o entregador vem' : 'Como você vai'}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {modos.map(([m, nome]) => {
            const on = ajustes.modo === m;
            return (
              <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => void ajustar({ modo: m })} style={{ flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.cor : '#fff', borderWidth: 1, borderColor: on ? t.cor : LINHA }}>
                <T forte={on} tam={15} style={{ color: on ? '#fff' : undefined }}>{nome}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      {ajustes.destino ? <Botao tipo="texto" texto={t.loja ? 'Retirar no local' : 'Ir sem destino'} aoTocar={() => void escolhe(null)} /> : null}
    </Tela>
  );
}
