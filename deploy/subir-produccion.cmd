@echo off
rem Sube Platinum a produccion desde cualquier lugar (A-149): sube la rama a GitHub y le dice al servidor que se actualice.
rem Requiere el acceso por el tunel de Cloudflare (docs/DESPLIEGUE.md, "Entrar desde fuera de la oficina").
git push origin Alexis-Cambios
if errorlevel 1 exit /b 1
ssh platinum "bash ~/platinum/deploy/actualizar.sh"
