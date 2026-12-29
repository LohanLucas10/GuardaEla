#!/usr/bin/env bash
# O app inteiro no simulador do iPhone, com o servidor de verdade rodando ao lado.
set -x
S=saida; mkdir -p $S; ID=$1; APP=$2
pontos(){ sqlite3 /tmp/ge.db 'select count(*) from location_points'; }
foto(){ sleep 1; xcrun simctl io $ID screenshot $S/$1.png; }
xcrun simctl install $ID "$APP" || exit 1
xcrun simctl location $ID set -22.9651,-43.1786
xcrun simctl spawn $ID log stream --level error --predicate 'process == "GuardaEla"' > $S/log.txt 2>&1 &
xcrun simctl launch $ID com.guardaela.app
~/.maestro/bin/maestro --device $ID test testes/iphone.yaml || { foto falhou; sqlite3 /tmp/ge.db 'select status from emergency_events'; exit 1; }
sleep 10; foto 6_pedido; A=$(pontos)
xcrun simctl location $ID start --speed=2 -22.9651,-43.1786 -22.9668,-43.1794 -22.9720,-43.1850
sleep 30; B=$(pontos); foto 7_andando
# Outro app na frente: a posição tem de continuar saindo.
xcrun simctl launch $ID com.apple.Preferences; sleep 45; C=$(pontos); foto 8_fundo
xcrun simctl launch $ID com.guardaela.app; sleep 5; foto 9_voltou
echo "pontos: inicio $A, tela aberta $B, em segundo plano $C" | tee $S/resultado.txt
[ "$C" -gt $((B+2)) ] || { echo "a localização parou em segundo plano"; exit 1; }
