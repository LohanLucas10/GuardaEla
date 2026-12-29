import { useCallback, useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';

import type { Contato } from '../lib/api';
import { api } from '../lib/estado';
import { ALERTA, GRAVE, OK } from '../lib/tema';
import { Botao, Campo, e, T } from './base';

export function Contatos({ aoMudar }: { aoMudar?: (n: number) => void }) {
  const [lista, setLista] = useState<Contato[] | null>(null);
  const [nome, setNome] = useState('');
  const [fone, setFone] = useState('');
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [vai, setVai] = useState(false);
  const [teste, setTeste] = useState<Record<number, string>>({});
  const ler = useCallback(async () => {
    try {
      const l = await api().contatos();
      setLista(l);
      aoMudar?.(l.length);
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Não consegui carregar.');
    }
  }, [aoMudar]);
  useEffect(() => void ler(), [ler]);
  const faz = async (f: () => Promise<unknown>) => {
    setErro(null);
    setVai(true);
    try {
      await f();
      await ler();
      return true;
    } catch (x) {
      setErro(x instanceof Error ? x.message : 'Algo deu errado.');
      return false;
    } finally {
      setVai(false);
    }
  };
  const incluir = async () => {
    if (!nome.trim() || fone.replace(/\D/g, '').length < 8) return setErro('Preencha o nome e o telefone com DDD.');
    if (await faz(() => api().criarContato({ name: nome.trim(), phone: fone.trim(), email: email.trim() || null }))) {
      setNome('');
      setFone('');
      setEmail('');
    }
  };
  const convidar = (c: Contato) => {
    const texto = `Oi, ${c.name}. Coloquei você como meu contato de confiança. Se um dia eu precisar de ajuda, o aviso chega no Telegram por aqui, é só abrir e tocar em Iniciar: ${c.telegram_invite_url}`;
    const n = c.phone.replace(/\D/g, '');
    const zap = `https://wa.me/${n.length <= 11 ? '55' + n : n}?text=${encodeURIComponent(texto)}`;
    Linking.openURL(zap).catch(() => Share.share({ message: texto }));
  };
  const testar = async (c: Contato) => {
    setTeste((t) => ({ ...t, [c.id]: 'Mandando' }));
    try {
      const r = await api().testarContato(c.id);
      const foi = [r.telegram && 'Telegram', r.email && 'e-mail'].filter(Boolean).join(' e ');
      setTeste((t) => ({ ...t, [c.id]: foi ? `Chegou por ${foi}` : 'Não chegou por nenhum caminho' }));
    } catch (x) {
      setTeste((t) => ({ ...t, [c.id]: x instanceof Error ? x.message : 'Não consegui testar' }));
    }
  };
  return (
    <View style={{ gap: 14 }}>
      {lista?.map((c) => {
        const sem = !c.telegram_linked && !c.email_ready;
        return (
          <View key={c.id} style={e.caixa}>
            <T forte tam={18}>{c.name}</T>
            <T tam={15} style={{ color: c.telegram_linked ? OK : ALERTA }}>
              {c.telegram_linked ? 'Recebe pelo Telegram' : sem ? 'Ainda não recebe avisos' : 'Por enquanto só recebe por e-mail'}
            </T>
            {!c.telegram_linked && c.telegram_invite_url ? <Botao texto="Mandar convite do Telegram" aoTocar={() => convidar(c)} /> : null}
            {sem && !c.telegram_invite_url ? <T suave tam={15}>Os avisos deste servidor ainda não foram ligados. Por enquanto, use o botão do WhatsApp na hora do pedido.</T> : null}
            {teste[c.id] ? <T suave tam={15}>{teste[c.id]}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {sem ? null : <Botao tipo="leve" style={{ flex: 1 }} texto="Testar" aoTocar={() => void testar(c)} />}
              <Botao tipo="leve" style={{ flex: 1 }} texto="Remover" aoTocar={() => void faz(() => api().apagarContato(c.id))} />
            </View>
          </View>
        );
      })}
      {lista && lista.length < 5 ? (
        <View style={[e.caixa, { gap: 14 }]}>
          <T forte tam={18}>{lista.length ? 'Mais uma pessoa' : 'Primeira pessoa'}</T>
          <Campo rotulo="Nome" value={nome} onChangeText={setNome} />
          <Campo rotulo="Telefone com DDD" value={fone} onChangeText={setFone} keyboardType="phone-pad" />
          <Campo rotulo="E-mail, se tiver" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" ajuda="Serve de reserva para o Telegram" />
          <Botao tipo={lista.length ? 'leve' : 'cheio'} texto="Guardar contato" aoTocar={() => void incluir()} ocupado={vai} />
        </View>
      ) : null}
      {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
    </View>
  );
}
