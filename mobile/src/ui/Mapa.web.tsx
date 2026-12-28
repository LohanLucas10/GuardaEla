import { useEffect, useRef } from 'react';

import { MAPA_HTML } from '../lib/mapaHtml';
import type { DadosMapa } from './Mapa';

export function Mapa({ dados, aoMover }: { dados: DadosMapa; aoMover?: (c: [number, number]) => void }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const carregou = useRef(false);
  const atual = useRef({ dados, aoMover });
  atual.current = { dados, aoMover };
  const manda = () => ref.current?.contentWindow?.postMessage({ atualiza: atual.current.dados }, '*');
  useEffect(() => {
    if (carregou.current) manda();
  });
  useEffect(() => {
    const ouve = (m: MessageEvent) => {
      if (m.source !== ref.current?.contentWindow || typeof m.data?.mapa !== 'string') return;
      const d = JSON.parse(m.data.mapa) as { carregou?: boolean; centro?: [number, number] };
      if (d.carregou) {
        carregou.current = true;
        manda();
      }
      if (d.centro) atual.current.aoMover?.(d.centro);
    };
    window.addEventListener('message', ouve);
    return () => window.removeEventListener('message', ouve);
  }, []);
  return <iframe ref={ref} title="Mapa" srcDoc={MAPA_HTML} style={{ border: 0, width: '100%', height: '100%', display: 'block' }} />;
}
