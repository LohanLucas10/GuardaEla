import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { iniciar, useEstado } from '../lib/estado';
import { LINHA, SUAVE, type Prato } from '../lib/tema';
import { Barra } from '../ui/Barra';
import { Botao, Folha, Icone, reais, T, useTema } from '../ui/base';
import { Segura } from '../ui/Segura';

export default function Inicio() {
  const t = useTema();
  return t.loja ? <Loja /> : <Direto />;
}

function Loja() {
  const t = useTema();
  const { ajustes } = useEstado();
  const [grupo, setGrupo] = useState<string | null>(null);
  const [cesta, setCesta] = useState<Record<string, number>>({});
  const [visto, setVisto] = useState<Prato | null>(null);
  const [dica, setDica] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  const poe = (id: string, n: number) => setCesta((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + n) }));
  const itens = Object.values(cesta).reduce((a, b) => a + b, 0);
  const total = t.pratos.reduce((s, p) => s + p.preco * (cesta[p.id] ?? 0), 0);
  const avisa = () => {
    setDica(true);
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => setDica(false), 2600);
  };
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.corFundo }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 10 }}>
        <View>
          <T forte tam={25} style={{ color: t.corForte }} accessibilityRole="header">{t.marca}</T>
          <T suave tam={15}>{t.frase}</T>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/endereco')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: LINHA, padding: 12 }}>
          <Icone nome="pino" cor={t.cor} />
          <View style={{ flex: 1 }}>
            <T suave tam={13}>Entregar em</T>
            <T forte linhas={1}>{ajustes.destino?.label ?? 'Escolher endereço'}</T>
          </View>
          <Icone nome="frente" cor={SUAVE} tam={20} />
        </Pressable>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 12 }}>
          {[null, ...t.grupos].map((g) => {
            const on = g === grupo;
            return (
              <Pressable key={g ?? 'tudo'} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setGrupo(g)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 22, backgroundColor: on ? t.cor : '#fff', borderWidth: 1, borderColor: on ? t.cor : LINHA }}>
                <T forte={on} tam={15} style={{ color: on ? '#fff' : undefined }}>{g ?? 'Tudo'}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 }}>
        {t.pratos.filter((p) => !grupo || p.grupo === grupo).map((p) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.nome}, ${reais(p.preco)}`} onPress={() => setVisto(p)} style={{ width: '48%' }}>
            <View>
              <Image source={p.foto} style={{ width: '100%', aspectRatio: 1, borderRadius: 18 }} transition={120} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Adicionar ${p.nome}`} hitSlop={6} onPress={() => poe(p.id, 1)} style={{ position: 'absolute', right: 8, bottom: 8, minWidth: 44, height: 44, borderRadius: 22, backgroundColor: cesta[p.id] ? t.cor : '#fff', alignItems: 'center', justifyContent: 'center' }}>
                {cesta[p.id] ? <T forte style={{ color: '#fff' }}>{cesta[p.id]}</T> : <Icone nome="mais" cor={t.corForte} />}
              </Pressable>
            </View>
            <T forte tam={15} style={{ marginTop: 8 }} linhas={2}>{p.nome}</T>
            <T tam={15} suave>{reais(p.preco)}</T>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: LINHA, gap: 6 }}>
        {dica ? <T tam={14} suave style={{ textAlign: 'center' }}>Segure o botão para confirmar o pedido</T> : null}
        <Segura texto="Fazer pedido" segurando="Confirmando" detalhe={itens ? reais(total) : undefined} aoCompletar={() => void iniciar()} aoSoltar={avisa} />
      </View>
      <Barra />
      <Folha aberta={!!visto} fechar={() => setVisto(null)}>
        {visto ? (
          <>
            <Image source={visto.foto} style={{ width: '100%', height: 220, borderRadius: 18 }} />
            <T forte tam={22}>{visto.nome}</T>
            <T suave>{`${visto.detalhe}, ${reais(visto.preco)}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Tirar um" onPress={() => poe(visto.id, -1)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icone nome="menos" /></Pressable>
              <T forte tam={18}>{cesta[visto.id] ?? 0}</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Colocar um" onPress={() => poe(visto.id, 1)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Icone nome="mais" /></Pressable>
              <Botao style={{ flex: 1 }} texto="Adicionar" aoTocar={() => { if (!cesta[visto.id]) poe(visto.id, 1); setVisto(null); }} />
            </View>
          </>
        ) : null}
      </Folha>
    </SafeAreaView>
  );
}

function Direto() {
  const t = useTema();
  const { ajustes } = useEstado();
  const [dica, setDica] = useState(false);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.corFundo }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T forte tam={24} accessibilityRole="header">GuardaEla</T>
          <Botao tipo="texto" texto="Configurar" aoTocar={() => router.push('/perfil')} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/endereco')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: LINHA, padding: 14 }}>
          <Icone nome="pino" cor={t.cor} />
          <View style={{ flex: 1 }}>
            <T suave tam={13}>Indo para</T>
            <T forte linhas={1}>{ajustes.destino?.label ?? 'Sem destino'}</T>
          </View>
          <Icone nome="frente" cor={SUAVE} tam={20} />
        </Pressable>
        <View style={{ flex: 1, justifyContent: 'center', gap: 20, paddingVertical: 20 }}>
          <Segura redondo texto="Pedir ajuda" segurando="Continue segurando" aoCompletar={() => void iniciar()} aoSoltar={() => setDica(true)} />
          <T suave style={{ textAlign: 'center' }}>{dica ? 'Você soltou antes, nada foi enviado' : 'Segure por dois segundos para avisar seus contatos'}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Botao tipo="leve" style={{ flex: 1, paddingHorizontal: 8 }} texto="Como funciona" aoTocar={() => router.push('/tutorial')} />
          <Botao tipo="leve" style={{ flex: 1, paddingHorizontal: 8 }} texto="Disfarçar" aoTocar={() => router.push('/disfarcar')} />
        </View>
        <T suave tam={15} style={{ textAlign: 'center' }}>Em risco imediato, ligue 190 ou 180</T>
      </ScrollView>
    </SafeAreaView>
  );
}
