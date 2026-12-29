/**
 * O motor do app. Fica fora das telas porque precisa continuar com a tela
 * bloqueada: quem chama `tique` é tanto o relógio quanto a tarefa de localização.
 */
import * as Crypto from 'expo-crypto';
import { useSyncExternalStore } from 'react';

import { criarServidor, ErroApi, type Inicio, type Lugar, type Modo, type Pedido, type Ponto, type Servidor, type Usuaria } from './api';
import { criarDemo } from './demo';
import { comum, secreto } from './guardado';
import { vestir } from './icone';
import { agendarLembretes } from './lembretes';
import * as gps from './localizacao';
import { ROTA_DEMO } from './rotaDemo';
import { falas, TEMAS, type Disfarce } from './tema';

type Sessao = { base: string; token: string; usuaria: Usuaria; demo: boolean };
type Pins = { sal: string; pin: string; coacao: string; tamanho: number };
export type Ajustes = { disfarce: Disfarce; intervalo: 5 | 10 | 15; modo: Modo; destino: Lugar | null; salvos: Lugar[]; preparado: boolean; loja: 'doces' | 'restaurante' };
type EmCurso = {
  fase: 'enviando' | 'ativo';
  inicio: Inicio;
  dados: Pedido | null;
  /** Já parece encerrado para quem olha, mas o servidor ainda precisa saber. */
  fimPendente: 'ok' | 'coacao' | null;
};

export type Estado = {
  pronto: boolean;
  sessao: Sessao | null;
  ajustes: Ajustes;
  curso: EmCurso | null;
  silencioso: boolean;
  semRede: boolean;
  aqui: [number, number] | null;
  feito: [number, number][];
  destrancado: boolean;
};

const PADRAO: Ajustes = { disfarce: 'nenhum', intervalo: 10, modo: 'foot', destino: null, salvos: [], preparado: false, loja: 'doces' };
let estado: Estado = { pronto: false, sessao: null, ajustes: PADRAO, curso: null, silencioso: false, semRede: false, aqui: null, feito: [], destrancado: false };
const ouvintes = new Set<() => void>();
function muda(p: Partial<Estado>) {
  estado = { ...estado, ...p };
  ouvintes.forEach((f) => f());
}
export const agora = () => estado;
export function useEstado(): Estado {
  return useSyncExternalStore((f) => (ouvintes.add(f), () => void ouvintes.delete(f)), agora, agora);
}

let servidor: Servidor | null = null;
export function api(): Servidor {
  if (!servidor) throw new ErroApi(401, 'Entre na sua conta.');
  return servidor;
}
const liga = (s: Sessao) => {
  servidor = s.demo ? (servidor ?? criarDemo()) : criarServidor(s.base, () => estado.sessao?.token ?? null);
};

let carregando: Promise<void> | null = null;
export function carregar(): Promise<void> {
  return (carregando ??= (async () => {
    const [sessao, ajustes, curso, silencioso] = await Promise.all([
      secreto.ler<Sessao>('sessao'), comum.ler<Ajustes>('ajustes'), comum.ler<EmCurso>('curso'), comum.ler<boolean>('silencioso'),
    ]);
    // A demonstração vive na memória, então não sobrevive a fechar o app.
    const vale = sessao && !sessao.demo ? sessao : null;
    if (vale) liga(vale);
    muda({ pronto: true, sessao: vale, ajustes: { ...PADRAO, ...(vale ? ajustes : null) }, curso: vale ? curso : null, silencioso: !!(vale && silencioso) });
    void acertaIcone();
    if (!vale) return;
    anima();
    if (curso || silencioso) await ligaGps();
    void servidor!.renovar().then((r) => guardaSessao({ ...vale, token: r.access_token }), () => undefined);
    // Reinstalou ou trocou de aparelho no meio de uma emergência.
    if (!curso) void servidor!.ativo().then((p) => (p && !estado.curso ? guardaCurso({ fase: 'ativo', inicio: {} as Inicio, dados: p, fimPendente: null }).then(ligaGps) : undefined), () => undefined);
  })());
}

async function guardaSessao(sessao: Sessao) {
  liga(sessao);
  muda({ sessao });
  await secreto.gravar('sessao', sessao);
}
const acertaIcone = () => vestir(estado.ajustes.disfarce, !!(estado.curso || estado.silencioso));

async function guardaCurso(curso: EmCurso | null) {
  const mudou = !!curso !== !!estado.curso;
  muda({ curso });
  if (mudou) void acertaIcone();
  await (curso ? comum.gravar('curso', curso) : comum.apagar('curso'));
}
export async function ajustar(p: Partial<Ajustes>) {
  const ajustes = { ...estado.ajustes, ...p };
  // Lembra qual loja ela escolheu, para ligar o disfarce com um toque.
  if (p.disfarce && p.disfarce !== 'nenhum') ajustes.loja = p.disfarce;
  muda({ ajustes });
  await comum.gravar('ajustes', ajustes);
  if (p.disfarce) await acertaIcone();
}
export const trancar = () => estado.destrancado && muda({ destrancado: false });
export const destrancar = () => muda({ destrancado: true });

// ---------- conta e PINs ----------

export async function abrirSessao(base: string, fazer: (s: Servidor) => Promise<{ access_token: string; user: Usuaria }>) {
  const r = await fazer(criarServidor(base, () => null));
  await guardaSessao({ base, token: r.access_token, usuaria: r.user, demo: false });
  const eu = await api().eu();
  const contatos = await api().contatos();
  await ajustar({ preparado: eu.pins_ready && contatos.length > 0 && !!(await secreto.ler<Pins>('pins')) });
  anima();
}
export async function abrirDemo() {
  servidor = criarDemo();
  await guardaSessao({ base: '', token: 'demo', usuaria: { id: 1, name: 'Ana', email: '' }, demo: true });
  await ajustar({ ...PADRAO });
  anima();
}
export async function sair() {
  await gps.desligar();
  await Promise.all([secreto.apagar('sessao'), secreto.apagar('pins'), secreto.apagar('pinFim'), comum.apagar('curso'), comum.apagar('fila'), comum.apagar('silencioso'), comum.apagar('ajustes')]);
  servidor = null;
  muda({ sessao: null, curso: null, silencioso: false, feito: [], ajustes: PADRAO, destrancado: false });
  await acertaIcone();
}

const resumo = (sal: string, pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, sal + pin);
export async function salvarPins(senha: string, pin: string, coacao: string) {
  await api().salvarPins(senha, pin, coacao);
  const sal = Crypto.randomUUID();
  await secreto.gravar('pins', { sal, pin: await resumo(sal, pin), coacao: await resumo(sal, coacao), tamanho: pin.length } satisfies Pins);
}
/** Confere no aparelho: funciona sem internet e responde igual para os dois PINs. */
export async function conferirPin(pin: string): Promise<'ok' | 'coacao' | 'errado'> {
  const p = await secreto.ler<Pins>('pins');
  if (p) {
    const r = await resumo(p.sal, pin);
    return r === p.pin ? 'ok' : r === p.coacao ? 'coacao' : 'errado';
  }
  const r = await api().conferirPin(pin);
  return r === 'ok' ? 'ok' : r === 'duress' ? 'coacao' : 'errado';
}
export const tamanhoPin = async () => (await secreto.ler<Pins>('pins'))?.tamanho ?? 8;

// ---------- emergência ----------

async function ligaGps() {
  if (estado.sessao?.demo) return;
  const t = TEMAS[estado.ajustes.disfarce];
  const f = falas(t.loja);
  await gps.ligar(t.marca, estado.silencioso ? f.servicoSilencioso : f.servico, t.cor).catch(() => undefined);
}

export async function iniciar() {
  if (estado.curso) return;
  const { ajustes } = estado;
  const d = ajustes.destino;
  const inicio: Inicio = {
    checkpoint_interval_minutes: ajustes.intervalo,
    travel_mode: ajustes.modo,
    ...(d ? { destination_latitude: d.latitude, destination_longitude: d.longitude, destination_label: d.label } : {}),
  };
  muda({ feito: [], semRede: false });
  await guardaCurso({ fase: 'enviando', inicio, dados: null, fimPendente: null });
  const p = estado.sessao?.demo ? null : await gps.ondeEstou();
  if (p && estado.curso) {
    muda({ aqui: [p.longitude, p.latitude] });
    await guardaCurso({ ...(estado.curso as EmCurso), inicio: { ...inicio, initial_latitude: p.latitude, initial_longitude: p.longitude } });
  }
  void ligaGps();
  await tique();
}

/** Devolve na hora o que a tela mostra. O resto acontece por trás. */
export async function encerrar(pin: string): Promise<'certo' | 'errado'> {
  const r = await conferirPin(pin);
  if (r === 'errado') return 'errado';
  if (!estado.curso) return 'certo';
  await secreto.gravar('pinFim', pin);
  await guardaCurso({ ...estado.curso, fimPendente: r });
  void tique();
  return 'certo';
}
/** Da área protegida, depois do PIN verdadeiro. */
export async function encerrarDeVerdade(pin: string) {
  await api().encerrar(pin);
  await tudoAcabou();
}
export async function confirmar() {
  const dados = await api().confirmar();
  if (estado.curso) await guardaCurso({ ...estado.curso, dados });
  lembra(dados);
}

async function tudoAcabou() {
  muda({ silencioso: false, feito: [], semRede: false });
  void acertaIcone();
  await Promise.all([gps.desligar(), guardaCurso(null), comum.apagar('silencioso'), comum.apagar('fila'), secreto.apagar('pinFim')]);
  await agendarLembretes(null, '', '');
}
export const proximo = (p: Pedido | null) => p?.checkpoints.find((c) => !c.confirmed_at && !c.escalated)?.expected_at ?? null;
function lembra(p: Pedido) {
  const f = falas(TEMAS[estado.ajustes.disfarce].loja);
  void agendarLembretes(proximo(p), f.lembreteTitulo, f.lembrete);
}

let ocupado = false;
let ultimaConsulta = 0;
export async function tique() {
  await carregar();
  if (ocupado || !servidor) return;
  ocupado = true;
  try {
    let c = estado.curso;
    if (c?.fase === 'enviando') {
      let dados: Pedido | null;
      try {
        dados = await api().iniciar(c.inicio);
      } catch (e) {
        // 409: a resposta anterior se perdeu, mas o servidor já tinha começado.
        if (!(e instanceof ErroApi && e.status === 409)) throw e;
        dados = await api().ativo();
        if (!dados) throw e;
      }
      ultimaConsulta = Date.now();
      await guardaCurso({ ...(estado.curso ?? c), fase: 'ativo', dados });
      lembra(dados);
    }
    c = estado.curso;
    if (c?.fimPendente) {
      const pin = await secreto.ler<string>('pinFim');
      try {
        const r = await api().encerrar(pin ?? '');
        if (r.keep_sharing) {
          await comum.gravar('silencioso', true);
          muda({ silencioso: true, feito: [] });
          await Promise.all([guardaCurso(null), secreto.apagar('pinFim'), agendarLembretes(null, '', '')]);
          await ligaGps();
        } else await tudoAcabou();
      } catch (e) {
        if (e instanceof ErroApi && e.status === 404) await tudoAcabou();
        else throw e;
      }
    } else if (c?.fase === 'ativo' && Date.now() - ultimaConsulta > 14_000) {
      const dados = await api().ativo();
      ultimaConsulta = Date.now();
      if (!dados) await tudoAcabou();
      else if (estado.curso && !estado.curso.fimPendente) {
        await guardaCurso({ ...estado.curso, dados });
        lembra(dados);
      }
    }
    await mandaFila();
    if (estado.semRede) muda({ semRede: false });
  } catch (e) {
    if (e instanceof ErroApi && e.semRede) muda({ semRede: true });
    else muda({ semRede: estado.curso?.fase === 'enviando' });
  } finally {
    ocupado = false;
  }
}

// Fila das posições: sem internet elas esperam aqui e saem depois, com a hora certa.
let fila: Ponto[] | null = null;
let ultimoPonto = 0;
async function mandaFila() {
  fila ??= (await comum.ler<Ponto[]>('fila')) ?? [];
  if (!estado.curso?.dados && !estado.silencioso) return;
  while (fila.length) {
    try {
      await api().posicao(fila[0]!);
    } catch (e) {
      if (e instanceof ErroApi && e.status === 404) {
        fila = [];
        if (estado.silencioso) await tudoAcabou();
        break;
      }
      if (e instanceof ErroApi && e.semRede) {
        await comum.gravar('fila', fila);
        throw e;
      }
    }
    fila.shift();
  }
  await comum.gravar('fila', fila);
}
gps.aoReceber(async (pontos) => {
  await carregar();
  if (estado.sessao?.demo || (!estado.curso && !estado.silencioso)) return;
  fila ??= (await comum.ler<Ponto[]>('fila')) ?? [];
  const p = pontos[pontos.length - 1]!;
  // O iPhone ignora o intervalo pedido e manda uma posição por segundo.
  if (Date.now() - ultimoPonto < 8000) return;
  ultimoPonto = Date.now();
  fila.push(p);
  // Muito tempo sem rede: guarda o começo e o fim e ralia o meio.
  if (fila.length > 400) fila = fila.filter((_, i) => i % 2 === 0 || i > 350);
  if (estado.curso) anda([p.longitude, p.latitude]);
  await tique();
});
function anda(aqui: [number, number]) {
  muda({ aqui, feito: [...estado.feito, aqui].slice(-600) });
}

let relogio: ReturnType<typeof setInterval> | null = null;
let passo = 0;
function anima() {
  relogio ??= setInterval(() => {
    if (!estado.curso && !estado.silencioso) return void (passo = 0);
    if (estado.sessao?.demo && estado.curso?.dados) {
      const total = ROTA_DEMO.length - 1;
      passo = Math.min(total, passo + 0.7);
      const i = Math.min(total - 1, Math.floor(passo));
      const [a, b, t] = [ROTA_DEMO[i]!, ROTA_DEMO[i + 1]!, passo - i];
      anda([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    void tique();
  }, 2500);
}
