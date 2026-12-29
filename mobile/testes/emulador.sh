#!/usr/bin/env bash
# Prova no Android o que o navegador não prova: serviço em primeiro plano com a tela apagada.
set -x
S=saida; mkdir -p $S
foto(){ sleep 1; adb exec-out screencap -p > $S/$1.png; }
pontos(){ python3 -c "import sqlite3;print(sqlite3.connect('/tmp/ge.db').execute('select count(*) from location_points').fetchone()[0])"; }
estado(){ python3 -c "import sqlite3;print(sqlite3.connect('/tmp/ge.db').execute('select status,duress_at is not null,ended_at is not null,length(route_json) from emergency_events').fetchall())"; }
anda(){ for i in $(seq $1 $2); do adb emu geo fix $(python3 -c "print(-43.1786-$i*.0002,-22.9651-$i*.0004)"); sleep 4; done; }
adb emu geo fix -43.1786 -22.9651
adb shell settings put global hide_error_dialogs 1; sleep 20
adb install -r $1 || exit 1
~/.maestro/bin/maestro test testes/emulador.yaml || { foto falhou; adb logcat -d -t 400 > $S/log.txt; exit 1; }
# O ícone e o nome na tela do celular trocam junto com o disfarce, sem fechar o app.
icone(){ adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER | grep guardaela | tr -d ' \r'; }
P=$(adb shell pidof com.guardaela.app); icone
~/.maestro/bin/maestro test testes/disfarce_liga.yaml || { foto falhou; adb logcat -d -t 400 > $S/log.txt; exit 1; }
[ "$(icone)" = "com.guardaela.app/.Cara_restaurante" ] || { icone; echo "o ícone não trocou"; exit 1; }
[ "$(adb shell pidof com.guardaela.app)" = "$P" ] || { echo "o app fechou ao trocar o ícone"; exit 1; }
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 2; foto d3_recentes; adb shell input keyevent KEYCODE_HOME
adb shell input swipe 540 1900 540 500 300; sleep 2; foto d4_lista; adb shell input keyevent KEYCODE_HOME
~/.maestro/bin/maestro test testes/disfarce_tira.yaml || { foto falhou; adb logcat -d -t 400 > $S/log.txt; exit 1; }
[ "$(icone)" = "com.guardaela.app/.Cara_nenhum" ] || { icone; echo "o ícone não voltou"; exit 1; }
# Segurar por dois segundos, que o toque longo do Maestro não alcança.
foto 2_painel
read X Y <<< $(adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb shell cat /sdcard/u.xml | python3 -c "
import re,sys;m=re.search(r'content-desc=\"Pedir ajuda\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"',sys.stdin.read());a=list(map(int,m.groups()));print((a[0]+a[2])//2,(a[1]+a[3])//2)")
adb shell input swipe $X $Y $X $Y 2600
sleep 12; foto 3_pedido; estado; A=$(pontos)
anda 1 4; B=$(pontos); foto 4_andando
adb shell cmd statusbar expand-notifications; sleep 2; foto 5_notificacao; adb shell cmd statusbar collapse
adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell input keyevent KEYCODE_SLEEP; sleep 1
anda 5 14; C=$(pontos)
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 1
adb shell am kill com.guardaela.app; anda 15 18; D=$(pontos)
echo "pontos: inicio $A, tela acesa $B, tela apagada $C, depois $D" | tee $S/resultado.txt
estado | tee -a $S/resultado.txt
adb shell monkey -p com.guardaela.app 1; sleep 4; foto 6_reaberto
adb logcat -d | grep -iE "guardaela|ReactNativeJS|AndroidRuntime" | tail -200 > $S/log.txt
[ "$C" -gt $((B+3)) ] || { echo "a localização parou com a tela apagada"; exit 1; }
