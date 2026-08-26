$root = "C:\Users\lotin\OneDrive\Projetos de Código\GuardaEla"

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; python -m uvicorn main:app --host 127.0.0.1 --port 8000"

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\mobile'; npx expo start --web --port 19006"

Start-Sleep 4
Start-Process "http://localhost:19006"
