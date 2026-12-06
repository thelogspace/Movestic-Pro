@echo off
rem ilmek - gelistirme sunucusunu baslatir (cift tikla).
rem Node.js PATH'te yoksa Pinokio icindeki Node kullanilir.
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\pinokio\bin\miniconda\node.exe" (
    set "PATH=C:\pinokio\bin\miniconda;%PATH%"
  ) else (
    echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kur ve tekrar dene.
    pause
    exit /b 1
  )
)

if not exist "node_modules\.bin\vite.cmd" (
  echo Bagimliliklar kuruluyor, ilk seferde biraz surer...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo Kurulum basarisiz oldu.
    pause
    exit /b 1
  )
)

echo.
echo ilmek aciliyor: http://localhost:5180
echo Kapatmak icin bu pencereyi kapat ya da Ctrl+C.
echo.
call npx vite --open
pause
