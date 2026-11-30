@echo off
rem Sube Platinum a produccion desde cualquier lugar (A-155): sube la rama a GitHub y le dice al servidor que se actualice.
rem SIN USO desde 2026-11-30 (A-155): el servidor es A y se sube con git archive + scp (docs/DESPLIEGUE.md, "Actualizar a una versión nueva en A").
git push origin Alexis-Cambios
if errorlevel 1 exit /b 1
ssh platinum "bash ~/platinum/deploy/actualizar.sh"
