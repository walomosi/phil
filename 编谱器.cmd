@echo off
chcp 65001 >nul
cd /d "%~dp0"

if "%~1"=="" (
  echo 用法: 编谱器.cmd examples\fun.phil
  pause
  exit /b 1
)
if not exist "%~1" (
  echo 找不到 %~1
  pause
  exit /b 1
)

python phil.py editor "%~1"
if errorlevel 1 pause
