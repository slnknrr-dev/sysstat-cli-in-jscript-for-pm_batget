# sysstat

iostat, vmstat and sar for Windows: the processor, memory, disks and network over time, written in JScript.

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

| command | options | Windows |
|---|---|---|
| `iostat [interval [count]]` | `-c -d -x -k -m -t -z` | the processor and each physical disk (`disk0` is PhysicalDrive0) |
| `vmstat [interval [count]]` | `-t -w` | processor queue, page file, free and cache memory, paging, disk input and output, interrupts, context switches, processor |
| `sar interval [count]` | `-u -r -b -d -q -W -n DEV` | the same, with the time of each report and the averages at the end |

The numbers are the performance counters of Windows, read through WMI: two samples INTERVAL apart, and the rates over it. Each report is printed when it is taken.

`sysstat.js` runs on [jslib][]; batget installs the sources together with jslib; CI also packs each command into one `.bat` file with [batpak][] for use without banix.

A package of [banix](https://github.com/slnknrr-dev/banix-system-in-batchfile-for-sysadmin), a Unix-like userland for Windows written in batch.

## Limitations

- Windows keeps no averages since boot and no sar files: without an interval, iostat and vmstat measure one second, and sar needs an interval.
- `%nice`, `%iowait`, `%steal`, `b`, `buff`, `wa` and `st` are 0: Windows has no such counters. Names of network interfaces print as Windows gives them.

## Install

```bat
batget install sysstat
```

## Status

Works. The test in `test/` runs in CI against the sources as batget installs them and against the packs.

## License

MIT, see [LICENSE.md](LICENSE.md). По-русски: [README_RU.md](README_RU.md).

[jslib]: https://github.com/slnknrr-dev/jslib-lib-in-jscript-for-pm_batget
[batpak]: https://github.com/slnknrr-dev/batpak-cli-in-batchfile-for-pm_batget
