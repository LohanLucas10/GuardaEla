#!/usr/bin/env bash
# O app inteiro no simulador do iPhone, com o servidor de verdade rodando ao lado.
set -x
S=saida; mkdir -p $S; ID=$1; APP=$2
pontos(){ sqlite3 /tmp/ge.db 'select count(*) from location_points'; }
anda(){ for i in $(seq $1 $2); do xcrun simctl location $ID set $(python3 -c "print(f'{-22.9651-$i*.0004:.5f},{-43.1786-$i*.0002:.5f}')"); sleep 5; done; }
foto(){ sleep 1; xcrun simctl io $ID screenshot $S/$1.png; }
xcrun simctl install $ID "$APP" || exit 1
xcrun simctl location $ID set -22.9651,-43.1786
xcrun simctl launch $ID com.guardaela.app
~/.maestro/bin/maestro --device $ID test testes/iphone.yaml || { foto falhou; sqlite3 /tmp/ge.db 'select status from emergency_events'; exit 1; }
sleep 10; foto 6_pedido; A=$(pontos)
anda 1 6; B=$(pontos); foto 7_andando
# Outro app na frente: a posição tem de continuar saindo.
xcrun simctl launch $ID com.apple.Preferences; anda 7 16; C=$(pontos); foto 8_fundo
xcrun simctl launch $ID com.guardaela.app; sleep 5; foto 9_voltou
echo "pontos: inicio $A, tela aberta $B, em segundo plano $C" | tee $S/resultado.txt
[ "$C" -gt $((B+2)) ] || { echo "a localização parou em segundo plano"; exit 1; }
