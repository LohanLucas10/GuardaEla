import { useState } from 'react';
import { View } from 'react-native';

import { salvarPins, useEstado } from '../lib/estado';
import { GRAVE } from '../lib/tema';
import { Botao, Campo, T } from './base';

// Campo de código, e não de senha: senão o iPhone oferece guardar o PIN de coação no chaveiro.
const CODIGO = 'one-time-code';

export function EscolhaPins({ aoSalvar }: { aoSalvar: () => void }) {
  const { sessao } = useEstado();
  const [senha, setSenha] = useState('');
  const [pin, setPin] = useState('');
  const [coacao, setCoacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [vai, setVai] = useState(false);
  const so = (v: string) => v.replace(/\D/g, '').slice(0, 8);
  const salvar = async () => {
    if (pin.length < 4) return setErro('O PIN precisa de pelo menos 4 números.');
    if (coacao.length !== pin.length) return setErro('Os dois precisam ter a mesma quantidade de números.');
    if (coacao === pin) return setErro('Os dois precisam ser diferentes.');
    setErro(null);
    setVai(true);
    try {
      await salvarPins(sessao?.demo ? 'demonstracao' : senha, pin, coacao);
      aoSalvar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Algo deu errado.');
    } finally {
      setVai(false);
    }
  };
  return (
    <View style={{ gap: 18 }}>
      <Campo rotulo="PIN normal" value={pin} onChangeText={(v) => setPin(so(v))} keyboardType="number-pad" secureTextEntry autoComplete={CODIGO} ajuda="Encerra de verdade e avisa que você está bem" />
      <Campo rotulo="PIN de coação" value={coacao} onChangeText={(v) => setCoacao(so(v))} keyboardType="number-pad" secureTextEntry autoComplete={CODIGO} ajuda="Se alguém te obrigar a encerrar, use este. A tela mostra que acabou, mas seus contatos recebem um aviso urgente e continuam vendo onde você está" />
      {sessao?.demo ? null : <Campo rotulo="Senha da sua conta" value={senha} onChangeText={setSenha} secureTextEntry autoCapitalize="none" autoComplete={CODIGO} />}
      {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
      <Botao texto="Guardar os PINs" aoTocar={() => void salvar()} ocupado={vai} />
    </View>
  );
}
