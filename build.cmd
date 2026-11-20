@echo off
setlocal
cd /d "%~dp0"

python -m py_compile phil.py || goto :fail
echo [1/3] syntax ok

python -m unittest test_phil || goto :fail
echo [2/3] tests ok

python phil.py build examples\demo.phil || goto :fail
echo [3/3] demo compiled
exit /b 0

:fail
echo build failed
exit /b 1
