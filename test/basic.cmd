@echo off
rem sysstat: the layout of the reports, which does not depend on the load of the machine. TU is the folder with the
rem commands and X their extension.
setlocal
set "T=%TEMP%\sysstat-test.%RANDOM%.txt"
call "%TU%\iostat%X%" >"%T%"
echo iostat: %errorlevel%
findstr /b /c:"Windows_NT " "%T%" >NUL && echo ok iostat header
findstr /b /c:"avg-cpu:  %%user   %%nice %%system %%iowait  %%steal   %%idle" "%T%" >NUL && echo ok iostat cpu
findstr /r /c:"^Device  *tps  *kB_read/s  *kB_wrtn/s$" "%T%" >NUL && echo ok iostat devices
findstr /r /c:"^disk[0-9] " "%T%" >NUL && echo ok iostat disk0
call "%TU%\iostat%X%" -d -x 1 2 >"%T%"
for /f %%c in ('findstr /r /c:"^Device  *r/s  *w/s" "%T%" ^| "%SystemRoot%\System32\find.exe" /c /v ""') do echo iostat -x 1 2: %%c reports
call "%TU%\vmstat%X%" 1 2 >"%T%"
echo vmstat 1 2: %errorlevel%
findstr /r /c:"^ r  b  *swpd  *free  *buff  *cache   si   so    bi    bo   in   cs us sy id wa st$" "%T%" >NUL && echo ok vmstat header
for /f %%c in ('findstr /r /c:"^ *[0-9][0-9]*  *0 " "%T%" ^| "%SystemRoot%\System32\find.exe" /c /v ""') do echo vmstat lines: %%c
call "%TU%\vmstat%X%" -t >"%T%"
findstr /r /c:" 20[0-9][0-9]-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]:[0-5][0-9]$" "%T%" >NUL && echo ok vmstat -t
call "%TU%\sar%X%" -u -r -q 1 2 >"%T%"
echo sar: %errorlevel%
findstr /r /c:"^Average:  *all " "%T%" >NUL && echo ok sar -u average
findstr /c:"kbmemfree   kbavail kbmemused  %%memused" "%T%" >NUL && echo ok sar -r
findstr /c:"runq-sz  plist-sz" "%T%" >NUL && echo ok sar -q
for /f %%c in ('findstr /r /c:"^[0-2][0-9]:[0-5][0-9]:[0-5][0-9]  *all " "%T%" ^| "%SystemRoot%\System32\find.exe" /c /v ""') do echo sar -u reports: %%c
call "%TU%\sar%X%" -b -d -n DEV 1 1 >"%T%"
findstr /c:"bread/s   bwrtn/s" "%T%" >NUL && echo ok sar -b
findstr /c:"      DEV       tps     rkB/s     wkB/s     %%util" "%T%" >NUL && echo ok sar -d
findstr /c:"IFACE" "%T%" >NUL && echo ok sar -n DEV
call "%TU%\sar%X%" 2>&1
echo sar without interval: %errorlevel%
call "%TU%\vmstat%X%" x 2>&1
echo vmstat x: %errorlevel%
call "%TU%\iostat%X%" -V
del "%T%"
