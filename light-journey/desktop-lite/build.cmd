@echo off
setlocal
set "LIGHT_VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq delims=" %%D in (`"%LIGHT_VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "LIGHT_VS_INSTALL=%%D"
if not defined LIGHT_VS_INSTALL exit /b 1
call "%LIGHT_VS_INSTALL%\VC\Auxiliary\Build\vcvars64.bat"
if errorlevel 1 exit /b 1
pushd "%~dp0"
if not exist build mkdir build
copy /y /b "..\dist\web\index.html" "build\index.html" >nul
if errorlevel 1 exit /b 1
rc /nologo /fo "build\game.res" game.rc
if errorlevel 1 exit /b 1
cl /nologo /W4 /WX /O1 /MT /utf-8 /DUNICODE /D_UNICODE /Fo"build\main.obj" /Fe"build\Light-Journey-HTML.exe" main.c build\game.res /link /SUBSYSTEM:WINDOWS shell32.lib user32.lib
set "LIGHT_BUILD_EXIT=%ERRORLEVEL%"
popd
exit /b %LIGHT_BUILD_EXIT%
