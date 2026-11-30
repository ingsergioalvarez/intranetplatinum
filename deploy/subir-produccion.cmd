@echo off
rem Sube Platinum a produccion desde cualquier lugar (A-155): sube la rama a GitHub y le dice al servidor que se actualice.
rem Desde 2026-11-30 (A-155) el servidor es A: el atajo `ssh platinum` de la PC apunta a platinum@72.60.175.105 con la llave platinum_a (docs/DESPLIEGUE.md).
git push origin Alexis-Cambios
if errorlevel 1 exit /b 1
ssh platinum "bash ~/platinum/deploy/actualizar.sh"
