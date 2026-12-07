@echo off
setlocal
cd /d "%~dp0"
echo [%date% %time%] ==== start ==== >> sign_log.txt
node scripts\run-local.js >> sign_log.txt 2>&1
set RC=%errorlevel%
echo [%date% %time%] ==== end exit=%RC% ==== >> sign_log.txt
endlocal & exit /b %RC%
