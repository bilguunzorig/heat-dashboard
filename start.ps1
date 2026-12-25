$root = $PSScriptRoot

Start-Process powershell -ArgumentList "-NoExit","-Command","`$Host.UI.RawUI.WindowTitle='BACKEND'; cd '$root\backend'; .\.venv\Scripts\Activate.ps1; python manage.py runserver"
Start-Process powershell -ArgumentList "-NoExit","-Command","`$Host.UI.RawUI.WindowTitle='FRONTEND'; cd '$root\frontend'; npm run dev"

Write-Host "Server-үүд асаж байна... 10 секунд хүлээнэ үү"
Start-Sleep -Seconds 10
Start-Process "http://localhost:3000/login"