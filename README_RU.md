# sysstat

iostat, vmstat и sar для Windows: процессор, память, диски и сеть во времени, на JScript.

| field | value |
|---|---|
| kind | cli |
| version | 0.1.0 |
| category | system |
| bin | `iostat` `sar` `vmstat` |
| src | `sysstat.js` `sysstat.wsf` |
| depends | `jslib` |
| license | MIT |

```bat
vmstat 2 5
iostat -x -z 5
sar -u -r 1 10
sar -n DEV 2 3
sar -d 5
```

| команда | опции | Windows |
|---|---|---|
| `iostat [интервал [число]]` | `-c -d -x -k -m -t -z` | процессор и каждый физический диск (`disk0` — PhysicalDrive0) |
| `vmstat [интервал [число]]` | `-t -w` | очередь процессора, файл подкачки, свободная память и кэш, подкачка, ввод-вывод дисков, прерывания, переключения контекста, процессор |
| `sar интервал [число]` | `-u -r -b -d -q -W -n DEV` | то же, со временем каждого отчёта и средними в конце |

Числа — счётчики производительности Windows, прочитанные через WMI: два замера с промежутком ИНТЕРВАЛ и скорости за него. Каждый отчёт печатается сразу, как снят.

`sysstat.js` работает на [jslib][]; batget ставит исходники вместе с jslib; CI ещё упаковывает каждую команду в один `.bat` с помощью [batpak][] для работы без banix.

Пакет [banix](https://github.com/slnknrr-dev/banix-system-in-batchfile-for-sysadmin) — Unix-подобного окружения для Windows на batch.

## Ограничения

- Windows не хранит средних с загрузки и файлов sar: без интервала iostat и vmstat меряют одну секунду, а sar требует интервал.
- `%nice`, `%iowait`, `%steal`, `b`, `buff`, `wa` и `st` равны 0: таких счётчиков в Windows нет. Имена сетевых интерфейсов печатаются так, как их даёт Windows.

## Установка

```bat
batget install sysstat
```

## Состояние

Работает. Тест из `test/` гоняется в CI на исходниках, разложенных как их ставит batget, и на паках.

## Лицензия

MIT, см. [LICENSE.md](LICENSE.md). English: [README.md](README.md).

[jslib]: https://github.com/slnknrr-dev/jslib-lib-in-jscript-for-pm_batget
[batpak]: https://github.com/slnknrr-dev/batpak-cli-in-batchfile-for-pm_batget
