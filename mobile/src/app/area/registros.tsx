import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import type { Registro } from '../../lib/api';
import { api } from '../../lib/estado';
import { GRAVE } from '../../lib/tema';
import { Botao, Campo, dia, e, hora, T, Tela } from '../../ui/base';

export default function Registros() {
  const [lista, setLista] = useState<Registro[] | null>(null);
  const [novo, setNovo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [certeza, setCerteza] = useState<number | null>(null);
  const ler = useCallback(() => api().registros().then(setLista, (x: Error) => setErro(x.message)), []);
  useEffect(() => void ler(), [ler]);
  if (novo) return <Novo fechar={() => { setNovo(false); void ler(); }} />;
  return (
    <Tela titulo="Registros" aoVoltar={() => router.back()} pe={<Botao texto="Novo registro" aoTocar={() => setNovo(true)} />}>
      <T suave>Anote enquanto a memória está fresca. Data, lugar e detalhes ajudam muito numa denúncia.</T>
      {erro ? <T style={{ color: GRAVE }}>{erro}</T> : lista === null ? <ActivityIndicator /> : lista.length === 0 ? <T>Nenhum registro ainda.</T> : null}
      {lista?.map((r) => (
        <View key={r.id} style={e.caixa}>
          <T forte tam={18}>{r.title}</T>
          <T suave tam={15}>{`${dia(r.occurred_at)} às ${hora(r.occurred_at)}, ${r.location_description}`}</T>
          <T>{r.description}</T>
          {r.has_audio ? <T suave tam={15}>Tem áudio guardado no servidor</T> : null}
          <Botao tipo="texto" cor={GRAVE} texto={certeza === r.id ? 'Toque de novo para apagar' : 'Apagar'} aoTocar={() => (certeza === r.id ? void api().apagarRegistro(r.id).then(ler, (x: Error) => setErro(x.message)) : setCerteza(r.id))} />
        </View>
      ))}
    </Tela>
  );
}

function Novo({ fechar }: { fechar: () => void }) {
  const [oque, setOque] = useState('');
  const [onde, setOnde] = useState('');
  const [como, setComo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [vai, setVai] = useState(false);
  const [audio, setAudio] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<Registro | null>(null);
  const grava = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const g = useAudioRecorderState(grava, 500);
  const gravar = async () => {
    try {
      if (g.isRecording) {
        await grava.stop();
        setAudio(grava.uri);
        return;
      }
      if (!(await requestRecordingPermissionsAsync()).granted) return setErro('Sem permissão para usar o microfone.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await grava.prepareToRecordAsync();
      grava.record();
    } catch {
      setErro('Não consegui gravar neste aparelho.');
    }
  };
  const salvar = async () => {
    if (!oque.trim() || !onde.trim() || !como.trim()) return setErro('Preencha o que aconteceu, onde e como.');
    setErro(null);
    setVai(true);
    try {
      const r = salvo ?? (await api().criarRegistro({ title: oque.trim(), description: como.trim(), location_description: onde.trim() }));
      setSalvo(r);
      if (audio) await api().enviarAudio(r.id, audio);
      fechar();
    } catch (x) {
      setErro((x instanceof Error ? x.message : 'Algo deu errado.') + ' Nada foi perdido, tente guardar de novo.');
      setVai(false);
    }
  };
  const s = Math.floor(g.durationMillis / 1000);
  return (
    <Tela titulo="Novo registro" aoVoltar={fechar} pe={<Botao texto="Guardar" aoTocar={() => void salvar()} ocupado={vai} desligado={g.isRecording} />}>
      <Campo rotulo="O que aconteceu" value={oque} onChangeText={setOque} maxLength={200} />
      <Campo rotulo="Onde" value={onde} onChangeText={setOnde} maxLength={500} />
      <Campo rotulo="Como foi" value={como} onChangeText={setComo} multiline />
      <Botao tipo="leve" texto={g.isRecording ? `Parar, ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : audio ? 'Gravar de novo' : 'Gravar um áudio'} aoTocar={() => void gravar()} />
      {audio && !g.isRecording ? <T suave tam={15}>Áudio pronto para guardar junto</T> : null}
      {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
    </Tela>
  );
}
