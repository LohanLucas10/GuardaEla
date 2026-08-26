import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { confirmAction, notify } from '../../utils/notify';

import { Notice } from '../../components/Notice';
import { api, type EvidenceDTO } from '../../services/api';
import {
  attachAudioToEvidence,
  discardPendingRecording,
  getAudioForEvidence,
  listPendingAudioUploads,
  markAudioUploaded,
  markAudioUploadFailed,
  removeAudioForEvidence,
  saveDownloadedAudioForEvidence,
  stashRecording,
} from '../../services/audioStore';
import { useTheme } from '../../hooks/useTheme';
import { colors, radius, spacing, typography } from '../../theme';

function extensionFromMime(mime: string | null): string {
  switch ((mime ?? '').toLowerCase()) {
    case 'audio/mp4':
      return 'm4a';
    case 'audio/aac':
      return 'aac';
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/wav':
      return 'wav';
    case 'audio/x-caf':
      return 'caf';
    default:
      return 'm4a';
  }
}

export default function EvidenceScreen() {
  const [items, setItems] = useState<EvidenceDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const retryingPendingRef = useRef(false);
  const { colors } = useTheme();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await api.listEvidence());
    } finally {
      setLoading(false);
    }
  }, []);

  const flushPendingUploads = useCallback(async () => {
    if (retryingPendingRef.current) return;
    retryingPendingRef.current = true;
    let changed = false;
    try {
      const pending = await listPendingAudioUploads();
      for (const entry of pending) {
        try {
          await api.uploadEvidenceAudio(entry.evidenceId, entry.meta);
          await markAudioUploaded(entry.evidenceId);
          changed = true;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Falha ao enviar audio.';
          await markAudioUploadFailed(entry.evidenceId, message);
        }
      }
    } finally {
      retryingPendingRef.current = false;
    }
    if (changed) {
      await load();
    }
  }, [load]);

  useEffect(() => {
    void load();
    void flushPendingUploads();
  }, [load, flushPendingUploads]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void flushPendingUploads();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [flushPendingUploads]);

  const onDelete = async (record: EvidenceDTO) => {
    const ok = await confirmAction(
      'Remover registro',
      `Remover "${record.title}"?`,
      { confirmLabel: 'Remover', destructive: true },
    );
    if (!ok) return;
    await api.deleteEvidence(record.id);
    await removeAudioForEvidence(record.id).catch(() => undefined);
    await load();
  };

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.danger} size='large' />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <FlatList
        data={items}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Evidências</Text>
            <Text style={[styles.helper, { color: colors.textMuted }]}>
              Registre o que aconteceu com data, local e áudio. Só você tem acesso.
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>Nenhuma evidência registrada ainda.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {/* Top row: title + audio badge */}
            <View style={styles.rowBetween}>
              <Text style={[styles.itemTitle, { color: colors.text, flex: 1, marginRight: 8 }]} numberOfLines={2}>{item.title}</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }}>
                {item.has_audio ? (
                  <View style={[styles.audioBadge, { backgroundColor: colors.successSurface, borderColor: 'rgba(48,209,88,0.3)' }]}>
                    <Text style={[styles.audioBadgeLabel, { color: colors.success }]}>Audio</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Metadata row */}
            <View style={styles.metaRow}>
              <View style={[styles.metaChip, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[styles.metaChipText, { color: colors.textMuted }]}>
                  {new Date(item.occurred_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })}
                </Text>
              </View>
              <View style={[styles.metaChip, { backgroundColor: colors.surfaceAlt }]}>
                <Text style={[styles.metaChipText, { color: colors.textMuted }]} numberOfLines={1}>{item.location_description}</Text>
              </View>
            </View>

            {/* Description */}
            <Text style={[styles.desc, { color: colors.textMuted }]} numberOfLines={3}>{item.description}</Text>

            {/* Divider */}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Audio row */}
            <AudioRow
              evidenceId={item.id}
              serverHasAudio={item.has_audio}
              serverAudioMime={item.audio_mime}
              onServerStateChange={load}
            />

            {/* Actions */}
            <View style={styles.cardActions}>
              <Text style={[styles.createdAt, { color: colors.textDim }]}>
                {new Date(item.occurred_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </Text>
              <Pressable onPress={() => onDelete(item)}>
                <Text style={[styles.removeLabel, { color: colors.danger }]}>Remover</Text>
              </Pressable>
            </View>
          </View>
        )}
        ListFooterComponent={
          <View style={{ height: 120 }}>
            <Notice />
          </View>
        }
      />

      <Pressable style={[styles.fab, { backgroundColor: colors.danger }]} onPress={() => setCreating(true)}>
        <Text style={styles.fabLabel}>+ Novo registro</Text>
      </Pressable>

      <EvidenceForm
        visible={creating}
        onClose={() => setCreating(false)}
        onSaved={async () => {
          setCreating(false);
          await load();
        }}
      />
    </View>
  );
}

function EvidenceForm({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const { colors: tc } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [pendingAudio, setPendingAudio] = useState<{ uri: string; ext: string; sizeBytes: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) {
      setTitle('');
      setDescription('');
      setLocation('');
      recording?.stopAndUnloadAsync().catch(() => undefined);
      setRecording(null);
      void discardPendingRecording(pendingAudio?.uri ?? null);
      setPendingAudio(null);
    }
  }, [visible, recording, pendingAudio]);

  const toggleRecording = async () => {
    if (recording) {
      await recording.stopAndUnloadAsync();
      const tempUri = recording.getURI();
      setRecording(null);
      if (!tempUri) {
        notify('Falha na gravacao', 'O audio nao pode ser salvo.');
        return;
      }
      try {
        const stashed = await stashRecording(tempUri);
        if (pendingAudio) {
          await discardPendingRecording(pendingAudio.uri);
        }
        setPendingAudio(stashed);
      } catch (err) {
        notify('Erro ao salvar audio', err instanceof Error ? err.message : 'Falha desconhecida.');
      }
      return;
    }

    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') {
      notify('Permissao negada', 'Sem acesso ao microfone, o audio nao pode ser gravado.');
      return;
    }

    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const rec = new Audio.Recording();
    await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await rec.startAsync();
    setRecording(rec);
  };

  const save = async () => {
    if (!title.trim() || !description.trim() || !location.trim()) {
      notify('Preencha tudo', 'Titulo, descricao e local sao obrigatorios.');
      return;
    }

    setBusy(true);
    try {
      const created = await api.createEvidence({
        title: title.trim(),
        description: description.trim(),
        occurred_at: new Date().toISOString(),
        location_description: location.trim(),
        has_audio: false,
      });

      if (pendingAudio) {
        const localAudio = await attachAudioToEvidence(created.id, pendingAudio);
        try {
          await api.uploadEvidenceAudio(created.id, localAudio);
          await markAudioUploaded(created.id);
        } catch (uploadErr) {
          const message =
            uploadErr instanceof Error ? uploadErr.message : 'Falha ao enviar audio. Tente novamente.';
          await markAudioUploadFailed(created.id, message);
          notify(
            'Registro salvo com envio pendente',
            'O texto foi salvo e o audio ficou neste dispositivo. O app tentara reenviar quando voltar.',
          );
        }
        setPendingAudio(null);
      }

      await onSaved();
    } catch (err) {
      notify('Erro', err instanceof Error ? err.message : 'Falha ao salvar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.modalWrap}>
        <ScrollView contentContainerStyle={styles.modalCard}>
          <Text style={styles.modalTitle}>Registrar evidencia</Text>
          <Text style={styles.helper}>
            O audio fica salvo neste dispositivo e o app tenta envia-lo ao servidor ao salvar.
            Se o envio falhar, o registro fica com pendencia para retry automatico.
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Titulo (o que)"
            placeholderTextColor={tc.textDim}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Descricao (como)"
            placeholderTextColor={tc.textDim}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={5}
            textAlignVertical="top"
          />
          <TextInput
            style={styles.input}
            placeholder="Local (onde)"
            placeholderTextColor={tc.textDim}
            value={location}
            onChangeText={setLocation}
          />

          <Pressable style={[styles.audioBtn, recording && styles.audioActive]} onPress={toggleRecording}>
            <Text style={styles.audioLabel}>
              {recording ? 'Parar gravacao' : pendingAudio ? 'Regravar audio' : 'Gravar audio (opcional)'}
            </Text>
          </Pressable>
          {pendingAudio ? (
            <Text style={[styles.helper, { color: colors.textMuted }]}>
              Audio pronto ({Math.round(pendingAudio.sizeBytes / 1024)} KB) e sera salvo junto com este registro.
            </Text>
          ) : null}

          <Pressable style={[styles.primary, busy && styles.disabled]} onPress={save} disabled={busy}>
            <Text style={styles.primaryLabel}>{busy ? 'Salvando...' : 'Salvar registro'}</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={onClose}>
            <Text style={styles.secondaryLabel}>Cancelar</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function AudioRow({
  evidenceId,
  serverHasAudio,
  serverAudioMime,
  onServerStateChange,
}: {
  evidenceId: number;
  serverHasAudio: boolean;
  serverAudioMime: string | null;
  onServerStateChange: () => Promise<void> | void;
}) {
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof getAudioForEvidence>>>(null);
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [playing, setPlaying] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadMeta = useCallback(async () => {
    setMeta(await getAudioForEvidence(evidenceId));
  }, [evidenceId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    return () => {
      sound?.unloadAsync().catch(() => undefined);
    };
  }, [sound]);

  const toggle = async () => {
    if (!meta?.uri) return;

    if (sound) {
      if (playing) {
        await sound.pauseAsync();
        setPlaying(false);
      } else {
        await sound.playAsync();
        setPlaying(true);
      }
      return;
    }

    try {
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      const { sound: createdSound } = await Audio.Sound.createAsync({ uri: meta.uri }, { shouldPlay: true });
      createdSound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          setPlaying(false);
          createdSound.setPositionAsync(0).catch(() => undefined);
        }
      });
      setSound(createdSound);
      setPlaying(true);
    } catch (err) {
      notify('Erro', err instanceof Error ? err.message : 'Falha ao reproduzir audio.');
    }
  };

  const retryUpload = async () => {
    if (!meta) return;

    setRetrying(true);
    try {
      await api.uploadEvidenceAudio(evidenceId, meta);
      await markAudioUploaded(evidenceId);
      await loadMeta();
      await onServerStateChange();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao enviar audio.';
      await markAudioUploadFailed(evidenceId, message);
      await loadMeta();
      notify('Falha no reenvio', message);
    } finally {
      setRetrying(false);
    }
  };

  const downloadAudio = async () => {
    const cacheBase = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (!cacheBase) {
      notify('Erro', 'Diretorio temporario indisponivel.');
      return;
    }

    setDownloading(true);
    try {
      const ext = extensionFromMime(serverAudioMime);
      const tempUri = `${cacheBase}evidence-download-${evidenceId}.${ext}`;
      const downloadedUri = await api.downloadEvidenceAudio(evidenceId, tempUri);
      await saveDownloadedAudioForEvidence(evidenceId, { uri: downloadedUri, ext });
      await loadMeta();
    } catch (err) {
      notify('Falha no download', err instanceof Error ? err.message : 'Nao foi possivel baixar o audio.');
    } finally {
      setDownloading(false);
    }
  };

  if (!meta && !serverHasAudio) return null;
  if (!meta) {
    return (
      <View style={styles.audioRow}>
        <Text style={styles.audioMissing}>Audio enviado ao servidor. Baixe para ouvir neste dispositivo.</Text>
        <Pressable
          style={[styles.audioPlayer, downloading && styles.disabled]}
          onPress={downloadAudio}
          disabled={downloading}
        >
          <Text style={styles.audioPlayerLabel}>{downloading ? 'Baixando...' : 'Baixar audio'}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.audioRow}>
      {meta.uploadStatus === 'pending_upload' ? (
        <>
          <Text style={styles.audioPending}>
            Audio salvo no dispositivo. Upload pendente.
            {meta.lastUploadError ? ` ${meta.lastUploadError}` : ''}
          </Text>
          <Pressable
            style={[styles.audioPlayer, retrying && styles.disabled]}
            onPress={retryUpload}
            disabled={retrying}
          >
            <Text style={styles.audioPlayerLabel}>{retrying ? 'Enviando...' : 'Reenviar audio'}</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.audioUploaded}>Audio enviado ao servidor.</Text>
      )}
      <Pressable style={styles.audioPlayer} onPress={toggle}>
        <Text style={styles.audioPlayerLabel}>{playing ? 'Pausar' : 'Reproduzir audio'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  list: { padding: spacing.xl, gap: spacing.md },
  header: { marginBottom: spacing.md },
  title: { ...typography.title, color: colors.text },
  helper: { ...typography.caption, color: colors.textMuted, marginTop: spacing.xs },
  empty: { paddingVertical: spacing.xl, alignItems: 'center' },
  emptyText: { color: colors.textMuted },
  card: {
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemTitle: { ...typography.subtitle, color: colors.text },
  audioTag: {
    ...typography.caption,
    color: colors.accent,
    borderWidth: 1,
    borderColor: colors.accent,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  meta: { ...typography.caption, color: colors.textMuted },
  desc: { ...typography.body, color: colors.text, marginTop: spacing.sm },
  audioBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, borderWidth: 1 },
  audioBadgeLabel: { fontSize: 11, fontWeight: '700' },
  metaRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  metaChip: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  metaChipText: { fontSize: 12, fontWeight: '500' },
  divider: { height: 1, marginVertical: 4 },
  cardActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  createdAt: { fontSize: 12 },
  removeBtn: { alignSelf: 'flex-start', marginTop: spacing.sm },
  removeLabel: { color: colors.danger, fontWeight: '600' },
  fab: {
    position: 'absolute',
    bottom: spacing.xl,
    left: spacing.xl,
    right: spacing.xl,
    backgroundColor: colors.danger,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  fabLabel: { ...typography.subtitle, color: colors.text },
  modalWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.bgElevated,
    padding: spacing.xl,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  modalTitle: { ...typography.title, color: colors.text },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    fontSize: 16,
  },
  textArea: { minHeight: 120 },
  audioBtn: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  audioActive: { borderColor: colors.danger },
  audioLabel: { ...typography.subtitle, color: colors.text },
  audioRow: { marginTop: spacing.sm },
  audioPlayer: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.border,
  },
  audioPlayerLabel: { ...typography.body, color: colors.text },
  audioPending: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm },
  audioUploaded: { ...typography.caption, color: colors.accent, marginTop: spacing.sm },
  audioMissing: { ...typography.caption, color: colors.textMuted, marginTop: spacing.sm, fontStyle: 'italic' },
  primary: {
    backgroundColor: colors.danger,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  primaryLabel: { ...typography.subtitle, color: colors.text },
  secondary: { paddingVertical: spacing.md, alignItems: 'center' },
  secondaryLabel: { ...typography.body, color: colors.textMuted },
  disabled: { opacity: 0.6 },
});
