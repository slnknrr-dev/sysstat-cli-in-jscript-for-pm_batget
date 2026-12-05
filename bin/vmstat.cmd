@setlocal
@set "JSLIB_OUT=%TEMP%\sysstat.%RANDOM%%RANDOM%%RANDOM%.out"
@"%SystemRoot%\System32\cscript.exe" //nologo //job:vmstat "%~dp0sysstat.wsf" %*
@set "JSLIB_RC=%ERRORLEVEL%"
@if exist "%JSLIB_OUT%" (@type "%JSLIB_OUT%"&@del "%JSLIB_OUT%" >NUL 2>NUL)
@endlocal&@exit /b %JSLIB_RC%
