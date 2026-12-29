export type Usuaria = { id: number; name: string; email: string };
export type Contato = {
  id: number; name: string; phone: string; email: string | null; priority_order: number;
  email_ready: boolean; telegram_linked: boolean; telegram_invite_url: string | null;
};
export type Lugar = { label: string; detail: string; latitude: number; longitude: number };
export type Modo = 'foot' | 'bike' | 'car';
export type Pedido = {
  id: number; started_at: string; ended_at: string | null; status: string;
  tracking_url: string; destination: Lugar | null; route: [number, number][];
  checkpoint_interval_minutes: number; missed_checkpoints: number;
  checkpoints: { id: number; expected_at: string; confirmed_at: string | null; escalated: boolean }[];
  alert_deliveries: { total: number; sent: number; failed: number };
  keep_sharing: boolean;
};
export type Inicio = {
  checkpoint_interval_minutes: number; travel_mode: Modo;
  initial_latitude?: number; initial_longitude?: number;
  destination_latitude?: number; destination_longitude?: number; destination_label?: string;
};
export type Ponto = { latitude: number; longitude: number; accuracy_m: number | null; recorded_at: string };
export type Registro = {
  id: number; title: string; description: string; occurred_at: string; location_description: string;
  has_audio: boolean; audio_mime: string | null;
};
export type Sessao = { access_token: string; user: Usuaria };

export interface Servidor {
  entrar(email: string, senha: string): Promise<Sessao>;
  cadastrar(nome: string, email: string, senha: string): Promise<Sessao>;
  renovar(): Promise<Sessao>;
  eu(): Promise<Usuaria & { pins_ready: boolean }>;
  salvarPins(senha: string, pin: string, coacao: string): Promise<unknown>;
  conferirPin(pin: string): Promise<'ok' | 'duress' | 'wrong'>;
  contatos(): Promise<Contato[]>;
  criarContato(c: { name: string; phone: string; email: string | null }): Promise<Contato>;
  apagarContato(id: number): Promise<unknown>;
  testarContato(id: number): Promise<{ telegram: boolean | null; email: boolean | null }>;
  iniciar(dados: Inicio): Promise<Pedido>;
  ativo(): Promise<Pedido | null>;
  silencioso(): Promise<boolean>;
  encerrar(pin: string): Promise<Pedido>;
  confirmar(): Promise<Pedido>;
  posicao(p: Ponto): Promise<unknown>;
  buscar(texto: string, perto: [number, number] | null): Promise<Lugar[]>;
  historico(): Promise<Pedido[]>;
  registros(): Promise<Registro[]>;
  criarRegistro(r: { title: string; description: string; location_description: string }): Promise<Registro>;
  enviarAudio(id: number, uri: string): Promise<unknown>;
  apagarRegistro(id: number): Promise<unknown>;
}

export class ErroApi extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
  /** Sem resposta do servidor: vale tentar de novo. */
  get semRede() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export function criarServidor(base: string, token: () => string | null): Servidor {
  const raiz = base.trim().replace(/\/+$/, '');
  async function pede<T>(metodo: string, caminho: string, corpo?: unknown, form?: BodyInit): Promise<T> {
    const corta = new AbortController();
    const relogio = setTimeout(() => corta.abort(), form ? 60_000 : 20_000);
    let resposta: Response;
    try {
      const t = token();
      resposta = await fetch(raiz + caminho, {
        method: metodo,
        signal: corta.signal,
        headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
        body: form ?? (corpo ? JSON.stringify(corpo) : undefined),
      });
    } catch {
      throw new ErroApi(0, 'Não consegui falar com o servidor.');
    } finally {
      clearTimeout(relogio);
    }
    if (resposta.status === 204) return undefined as T;
    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok) {
      const d = dados?.detail;
      const texto = typeof d === 'string' ? d : Array.isArray(d) ? String(d[0]?.msg ?? '').replace('Value error, ', '') : '';
      throw new ErroApi(resposta.status, resposta.status === 429 ? 'Muitas tentativas, espere um minuto.' : texto || 'Algo deu errado.');
    }
    return dados as T;
  }
  return {
    entrar: (email, senha) => {
      const f = new FormData();
      f.append('username', email.trim());
      f.append('password', senha);
      return pede('POST', '/auth/login', undefined, f);
    },
    cadastrar: (name, email, password) => pede('POST', '/auth/register', { name, email: email.trim(), password }),
    renovar: () => pede('POST', '/auth/refresh'),
    eu: () => pede('GET', '/me'),
    salvarPins: (password, pin, duress_pin) => pede('PUT', '/me/pins', { password, pin, duress_pin }),
    conferirPin: async (pin) => (await pede<{ result: 'ok' | 'duress' | 'wrong' }>('POST', '/me/pins/check', { pin })).result,
    contatos: () => pede('GET', '/contacts'),
    criarContato: (c) => pede('POST', '/contacts', c),
    apagarContato: (id) => pede('DELETE', `/contacts/${id}`),
    testarContato: (id) => pede('POST', `/contacts/${id}/test`),
    iniciar: (dados) => pede('POST', '/emergency/start', dados),
    ativo: () => pede('GET', '/emergency/active'),
    silencioso: async () => (await pede<{ active: boolean }>('GET', '/emergency/silent')).active,
    encerrar: (end_pin) => pede('POST', '/emergency/end', { end_pin }),
    confirmar: () => pede('POST', '/emergency/checkpoint/confirm'),
    posicao: (p) => pede('POST', '/location/update', p),
    buscar: (q, perto) => pede('GET', `/places/search?q=${encodeURIComponent(q)}${perto ? `&lon=${perto[0]}&lat=${perto[1]}` : ''}`),
    historico: () => pede('GET', '/emergency/history'),
    registros: () => pede('GET', '/evidence'),
    criarRegistro: (r) => pede('POST', '/evidence', { ...r, occurred_at: new Date().toISOString() }),
    enviarAudio: async (id, uri) => {
      const f = new FormData();
      if (uri.startsWith('blob:')) f.append('audio', await (await fetch(uri)).blob(), 'audio.webm');
      else f.append('audio', { uri, name: 'audio.m4a', type: 'audio/mp4' } as unknown as Blob);
      return pede('POST', `/evidence/${id}/audio`, undefined, f);
    },
    apagarRegistro: (id) => pede('DELETE', `/evidence/${id}`),
  };
}
