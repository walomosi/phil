@echo off
setlocal
cd /d "%~dp0"

python -m py_compile phil.py || goto :fail
echo [1/4] syntax ok

python -m unittest test_phil || goto :fail
echo [2/4] tests ok

python phil.py build examples\demo.phil || goto :fail
echo [3/4] demo json compiled

python phil.py pec examples\demo.phil || goto :fail
echo [4/4] demo pec compiled
exit /b 0

:fail
echo build failed
exit /b 1
