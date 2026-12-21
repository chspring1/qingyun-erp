@echo off
chcp 65001 >nul
cd /d "%~dp0"
set MSG=%~1
if "%MSG%"=="" set MSG=更新: %date% %time%

git add -A
git diff --cached --quiet
if %errorlevel% equ 0 (
  echo [push] 没有待提交的变更，直接推送...
) else (
  git commit -m "%MSG%"
)

echo [push] 推送到 origin/main ...
git push -u origin main
echo [push] 完成
pause
