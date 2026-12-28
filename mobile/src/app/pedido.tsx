import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErroApi } from '../lib/api';
import { confirmar, encerrar, proximo, tamanhoPin, useEstado } from '../lib/estado';
import { ALERTA, falas, LINHA, OK } from '../lib/tema';
import { Botao, Folha, hora, Icone, T, useTema } from '../ui/base';
import { Mapa } from '../ui/Mapa';
import { Pin } from '../ui/Pin';

export default function Andamento() {
  const t = useTema();
  const f = falas(t.loja);
  const { curso, semRede, aqui, feito, sessao } = useEstado();
  const [pedePin, setPedePin] = useState(false);
  const [tam, setTam] = useState(4);
  const [erro, setErro] = useState<string | null>(null);
  const [limpa, setLimpa] = useState(0);
  const [vai, setVai] = useState(false);
  useEffect(() => void tamanhoPin().then(setTam), []);
  const p = curso?.dados ?? null;
  const ate = proximo(p);
  const a = p?.alert_deliveries;
  const situacao = !p ? (semRede ? f.semRede : f.enviando) : a && a.sent ? f.recebido(a.sent, a.total) : f.ninguem;
  const bom = !!a?.sent;
  const ini = curso?.inicio;
  const eu = aqui ?? (ini?.initial_longitude != null && ini.initial_latitude != null ? ([ini.initial_longitude, ini.initial_latitude] as [number, number]) : null);
  const destino = p?.destination ? ([p.destination.longitude, p.destination.latitude] as [number, number]) : null;
  const digitou = async (pin: string) => {
    try {
      if ((await encerrar(pin)) === 'errado') {
        setErro(f.pinErrado);
        setLimpa((n) => n + 1);
      }
    } catch (e) {
      setErro(e instanceof ErroApi && !e.semRede ? e.message : 'Sem conexão agora, tente de novo');
      setLimpa((n) => n + 1);
    }
  };
  const bem = async () => {
    setVai(true);
    await confirmar().catch(() => undefined);
    setVai(false);
  };
  const espalha = () => {
    const texto = `Preciso de ajuda. Dá para ver onde estou agora por aqui: ${p?.tracking_url}`;
    void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(texto)}`).catch(() => undefined);
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flex: 1, minHeight: 200, paddingBottom: 22, backgroundColor: '#EEF0F3' }}>
        {eu ? (
          <Mapa dados={{ cor: t.cor, moto: t.loja, eu, destino, rota: p?.route ?? [], feito }} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}><T suave>{f.semMapa}</T></View>
        )}
      </View>
      <SafeAreaView edges={['bottom']} style={{ borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -22, backgroundColor: '#fff', paddingHorizontal: 20, paddingTop: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }} accessibilityLiveRegion="polite">
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bom ? '#E3F4EB' : '#FCEFE0', alignItems: 'center', justifyContent: 'center' }}>
            <Icone nome={bom ? 'certo' : t.loja ? 'sacola' : 'relogio'} cor={bom ? OK : ALERTA} tam={22} />
          </View>
          <View style={{ flex: 1 }}>
            <T forte tam={18}>{situacao}</T>
            <T suave tam={15} linhas={2}>{semRede && p ? 'Sem conexão agora, tentando de novo' : f.caminho(p?.destination?.label ?? null)}</T>
          </View>
        </View>
        {p ? (
          <View style={{ borderWidth: 1, borderColor: LINHA, borderRadius: 16, padding: 14, gap: 10 }}>
            <View>
              <T forte>{f.conferir}</T>
              <T suave tam={15}>{p.missed_checkpoints > 0 ? f.passou : ate ? f.ate(hora(ate)) : ''}</T>
            </View>
            <Botao texto={f.conferirBotao} aoTocar={() => void bem()} ocupado={vai} />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Botao tipo="leve" style={{ flex: 1, paddingHorizontal: 8 }} texto={f.compartilhar} desligado={!p || sessao?.demo} aoTocar={espalha} />
          <Botao tipo="leve" style={{ flex: 1, paddingHorizontal: 8 }} texto={f.ligar} aoTocar={() => void Linking.openURL('tel:190').catch(() => undefined)} />
        </View>
        <Botao tipo="texto" texto={f.encerrar} aoTocar={() => { setErro(null); setPedePin(true); }} />
      </SafeAreaView>
      <Folha aberta={pedePin} fechar={() => setPedePin(false)}>
        <T forte tam={20} style={{ textAlign: 'center' }}>{f.pinTitulo}</T>
        <T suave style={{ textAlign: 'center' }}>{f.pinAjuda}</T>
        <Pin tamanho={tam} aoCompletar={(v) => void digitou(v)} erro={erro} limpar={limpa} />
      </Folha>
    </View>
  );
}
