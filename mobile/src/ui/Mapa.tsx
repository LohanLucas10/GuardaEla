import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { MAPA_HTML } from '../lib/mapaHtml';

export type DadosMapa = {
  cor: string;
  moto?: boolean;
  eu?: [number, number] | null;
  destino?: [number, number] | null;
  rota?: [number, number][];
  feito?: [number, number][];
  escolha?: boolean;
  centro?: [number, number];
  vai?: [number, number] | null;
};

export function Mapa({ dados, aoMover }: { dados: DadosMapa; aoMover?: (c: [number, number]) => void }) {
  const ref = useRef<WebView<object>>(null);
  const carregou = useRef(false);
  const texto = JSON.stringify(dados);
  const manda = () => ref.current?.injectJavaScript(`window.atualiza&&window.atualiza(${texto});true;`);
  useEffect(() => {
    if (carregou.current) manda();
  });
  return (
    <View style={{ flex: 1 }}>
      <WebView<object>
        ref={ref}
        source={{ html: MAPA_HTML, baseUrl: 'https://localhost' }}
        originWhitelist={['*']}
        style={{ flex: 1, backgroundColor: '#EEF0F3' }}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        // Os créditos do mapa são links: não podem trocar esta tela.
        onShouldStartLoadWithRequest={(r) => r.url.startsWith('https://localhost') || r.url === 'about:blank' || r.url.startsWith('data:')}
        onMessage={(m) => {
          const d = JSON.parse(m.nativeEvent.data) as { carregou?: boolean; centro?: [number, number] };
          if (d.carregou) {
            carregou.current = true;
            manda();
          }
          if (d.centro) aoMover?.(d.centro);
        }}
      />
    </View>
  );
}
