import { ErroApi, type Contato, type Inicio, type Lugar, type Pedido, type Registro, type Servidor } from './api';
import { ROTA_DEMO } from './rotaDemo';

/** Servidor de mentira, dentro do aparelho. Nada sai daqui e ninguém é avisado. */
export function criarDemo(): Servidor {
  let pins: { pin: string; coacao: string } | null = null;
  let contatos: Contato[] = [];
  let pedido: (Pedido & { coagido?: boolean }) | null = null;
  let registros: Registro[] = [];
  const antigos: Pedido[] = [];
  let id = 1;
  const eu = { id: 1, name: 'Ana', email: 'ana@exemplo.com' };
  const espera = <T,>(v: T) => new Promise<T>((ok) => setTimeout(() => ok(v), 350));
  const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
  const sessao = () => espera({ access_token: 'demo', user: eu });
  const lugares: Lugar[] = [
    ['Rua Francisco Sá', 'Copacabana, Rio de Janeiro', -22.9838, -43.1896],
    ['Avenida Atlântica', 'Copacabana, Rio de Janeiro', -22.9733, -43.1857],
    ['Metrô Siqueira Campos', 'Copacabana, Rio de Janeiro', -22.9671, -43.1866],
    ['Shopping Rio Sul', 'Botafogo, Rio de Janeiro', -22.9568, -43.1766],
  ].map(([label, detail, latitude, longitude]) => ({ label, detail, latitude, longitude }) as Lugar);
  const preciso = () => {
    if (!pedido || pedido.coagido) throw new ErroApi(404, 'Nada ativo.');
    return pedido;
  };
  return {
    entrar: sessao,
    cadastrar: sessao,
    renovar: sessao,
    eu: () => espera({ ...eu, pins_ready: !!pins }),
    salvarPins: (_s, pin, coacao) => espera((pins = { pin, coacao })),
    conferirPin: (p) => espera(p === pins?.pin ? 'ok' : p === pins?.coacao ? 'duress' : 'wrong'),
    contatos: () => espera([...contatos]),
    criarContato: (c) => {
      const novo: Contato = { ...c, id: id++, priority_order: contatos.length + 1, email_ready: !!c.email, telegram_linked: true, telegram_invite_url: null };
      contatos = [...contatos, novo];
      return espera(novo);
    },
    apagarContato: (i) => espera((contatos = contatos.filter((c) => c.id !== i))),
    testarContato: () => espera({ telegram: true, email: null }),
    iniciar: (d: Inicio) => {
      const n = contatos.length;
      pedido = {
        id: id++, started_at: new Date().toISOString(), ended_at: null, status: 'active', tracking_url: 'https://exemplo.com/demonstracao',
        destination: d.destination_latitude == null ? null : { label: d.destination_label ?? 'Destino', detail: '', latitude: d.destination_latitude, longitude: d.destination_longitude! },
        route: d.destination_latitude == null ? [] : ROTA_DEMO,
        checkpoint_interval_minutes: d.checkpoint_interval_minutes, missed_checkpoints: 0,
        checkpoints: [{ id: id++, expected_at: daqui(d.checkpoint_interval_minutes), confirmed_at: null, escalated: false }],
        alert_deliveries: { total: n, sent: n, failed: 0 }, keep_sharing: false,
      };
      return espera({ ...pedido });
    },
    ativo: () => espera(pedido && !pedido.coagido ? { ...pedido } : null),
    silencioso: () => espera(!!pedido?.coagido),
    encerrar: (p) => {
      if (!pedido) throw new ErroApi(404, 'Nada ativo.');
      if (p !== pins?.pin && p !== pins?.coacao) throw new ErroApi(401, 'PIN inválido.');
      const fim: Pedido = { ...pedido, status: 'resolved', ended_at: new Date().toISOString(), keep_sharing: p === pins.coacao };
      if (!pedido.coagido) antigos.unshift(fim);
      if (p === pins.coacao) pedido.coagido = true;
      else pedido = null;
      return espera(fim);
    },
    confirmar: () => {
      const p = preciso();
      p.checkpoints = [...p.checkpoints.map((c) => ({ ...c, confirmed_at: c.confirmed_at ?? new Date().toISOString() })), { id: id++, expected_at: daqui(p.checkpoint_interval_minutes), confirmed_at: null, escalated: false }];
      return espera({ ...p });
    },
    posicao: () => (pedido ? espera(null) : Promise.reject(new ErroApi(404, 'Nada ativo.'))),
    buscar: (q) => {
      const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const achou = lugares.filter((l) => chave(l.label + l.detail).includes(chave(q)));
      return espera(achou.length ? achou : lugares);
    },
    historico: () => espera(antigos),
    registros: () => espera([...registros]),
    criarRegistro: (r) => {
      const novo: Registro = { ...r, id: id++, occurred_at: new Date().toISOString(), has_audio: false, audio_mime: null };
      registros = [novo, ...registros];
      return espera(novo);
    },
    enviarAudio: (i) => espera((registros = registros.map((r) => (r.id === i ? { ...r, has_audio: true } : r)))),
    apagarRegistro: (i) => espera((registros = registros.filter((r) => r.id !== i))),
  };
}
