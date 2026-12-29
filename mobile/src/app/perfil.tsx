import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { conferirPin, destrancar, useEstado } from '../lib/estado';
import { GRAVE } from '../lib/tema';
import { Barra } from '../ui/Barra';
import { Botao, Campo, e, T, Tela, useTema } from '../ui/base';

/** O campo de cupom é a porta: só o PIN normal abre. */
export default function Perfil() {
  const t = useTema();
  const { sessao, ajustes } = useEstado();
  const [cupom, setCupom] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [vai, setVai] = useState(false);
  const usar = async () => {
    setVai(true);
    const r = await conferirPin(cupom.trim()).catch(() => 'errado' as const);
    setVai(false);
    if (r === 'ok') {
      setCupom('');
      setErro(null);
      destrancar();
      router.push('/area');
      return;
    }
    // O PIN de coação recebe a mesma resposta que um cupom qualquer.
    setErro(t.loja ? 'Cupom inválido ou vencido' : 'PIN incorreto');
  };
  return (
    <View style={{ flex: 1 }}>
      <Tela titulo={t.loja ? 'Perfil' : 'Configurar'} aoVoltar={t.loja ? undefined : () => router.back()}>
        {t.loja ? (
          <>
            <View style={e.caixa}>
              <T forte tam={18}>{sessao?.usuaria.name.split(' ')[0]}</T>
              <T suave tam={15}>{ajustes.destino ? `Entregas em ${ajustes.destino.label}` : 'Nenhum endereço salvo'}</T>
            </View>
            <View style={e.caixa}>
              <T forte tam={18}>Pontos</T>
              <T suave tam={15}>Você tem 140 pontos. Com 200 a sobremesa sai por nossa conta.</T>
            </View>
          </>
        ) : null}
        <View style={[e.caixa, { gap: 14 }]}>
          <Campo rotulo={t.loja ? 'Cupom de desconto' : 'Seu PIN'} value={cupom} onChangeText={(v) => { setCupom(v); setErro(null); }} autoCapitalize="characters" autoCorrect={false} autoComplete="one-time-code" secureTextEntry={!t.loja} onSubmitEditing={() => void usar()} />
          {erro ? <T accessibilityRole="alert" style={{ color: GRAVE }}>{erro}</T> : null}
          <Botao texto={t.loja ? 'Usar cupom' : 'Abrir'} aoTocar={() => void usar()} ocupado={vai} desligado={!cupom.trim()} />
        </View>
      </Tela>
      {t.loja ? <Barra /> : null}
    </View>
  );
}
