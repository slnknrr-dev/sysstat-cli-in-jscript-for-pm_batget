// sysstat: iostat, vmstat and sar for Windows, in JScript, on jslib. The numbers come from the performance counters
// of Windows through WMI: an SWbemRefresher takes two samples INTERVAL apart, and the formatted counters give the
// rates over it. Reports are written straight to the console, one by one, not at the end.
var PKG = "sysstat", VERSION = "0.1.0";

var PERF = "Win32_PerfFormattedData_";

// ---------- sampling ----------
function Sampler(classes) {
  this.rf = new ActiveXObject("WbemScripting.SWbemRefresher");
  this.sets = {};
  for (var i = 0; i < classes.length; i++) this.sets[classes[i]] = this.rf.AddEnum(wmi(), PERF + classes[i]).ObjectSet;
  this.rf.Refresh();
}
Sampler.prototype.next = function (secs) { WScript.Sleep(Math.round(secs * 1000)); this.rf.Refresh(); this.at = new Date(); };
Sampler.prototype.rows = function (cls) {
  var r = [], e = new Enumerator(this.sets[cls]);
  for (; !e.atEnd(); e.moveNext()) r.push(e.item());
  return r;
};
Sampler.prototype.one = function (cls, name) {
  var r = this.rows(cls);
  for (var i = 0; i < r.length; i++) if (name == null || r[i].Name == name) return r[i];
  return null;
};
function n(v) { var x = parseFloat(v); return isNaN(x) ? 0 : x; }

// ---------- output ----------
function live(s) {
  try { WScript.StdOut.Write(s); }
  catch (e) { for (var i = 0; i < s.length; i++) { try { WScript.StdOut.Write(s.charAt(i)); } catch (x) { WScript.StdOut.Write("?"); } } }
}
function fx(v, d, w) { return padL(v.toFixed(d), w); }
function header() {
  var os = wmiQuery("SELECT Version,OSArchitecture FROM Win32_OperatingSystem")[0];
  var arch = /64/.test(os.OSArchitecture) ? "_x86_64_" : "_i686_";
  return "Windows_NT " + os.Version + " (" + env("COMPUTERNAME") + ") \t" + strftime("%m/%d/%Y", new Date()) + " \t" + arch + "\t(" + cpus() + " CPU)\r\n";
}
function cpus() { return parseInt(env("NUMBER_OF_PROCESSORS"), 10) || 1; }
function clock(d) { return strftime("%H:%M:%S", d); }

// interval and count after the options: none (one report), N (for ever), N M
function timing(rest, what) {
  var t = { every: 0, count: 1 };
  if (rest.length > 0) { t.every = num(rest[0], "interval"); t.count = rest.length > 1 ? num(rest[1], "count") : -1; if (t.every < 1) usageError("the interval must be at least 1"); }
  if (rest.length > 2) usageError("extra operand '" + rest[2] + "'");
  return t;
}

// ---------- cpu ----------
function cpuOf(s) {
  var c = s.one("PerfOS_Processor", "_Total");
  var us = n(c.PercentUserTime), sy = n(c.PercentPrivilegedTime), id = n(c.PercentIdleTime);
  if (us + sy + id > 100) id = Math.max(0, 100 - us - sy);
  return { us: us, sy: sy, id: id, irq: n(c.PercentInterruptTime), soft: n(c.PercentDPCTime), intr: n(c.InterruptsPersec) };
}

// ---------- disks ----------
function disksOf(s) {
  var r = s.rows("PerfDisk_PhysicalDisk"), d = [];
  for (var i = 0; i < r.length; i++) {
    if (r[i].Name == "_Total") continue;
    var m = /^(\d+)\s*(.*)$/.exec(r[i].Name);
    d.push({ dev: "disk" + (m ? m[1] : i), vols: m ? m[2] : "", rs: n(r[i].DiskReadsPersec), ws: n(r[i].DiskWritesPersec),
      rk: n(r[i].DiskReadBytesPersec) / 1024, wk: n(r[i].DiskWriteBytesPersec) / 1024, util: Math.min(100, 100 - n(r[i].PercentIdleTime)),
      aqu: n(r[i].AvgDiskQueueLength), rawait: n(r[i].AvgDisksecPerRead) * 1000, wawait: n(r[i].AvgDisksecPerWrite) * 1000 });
  }
  d.sort(function (a, b) { return a.dev < b.dev ? -1 : a.dev > b.dev ? 1 : 0; });
  return d;
}

// ---------- iostat ----------
function iostat(args) {
  var g = getopt(args, { short: "cdxkmthzpNV", long: { "help": ["help", 0], "version": ["V", 0], "human": ["h", 0] } });
  var showC = false, showD = false, ext = false, mb = false, stamp = false, skipZero = false, i;
  for (i = 0; i < g.o.length; i++) {
    var k = g.o[i][0];
    if (k == "c") showC = true; else if (k == "d") showD = true; else if (k == "x") ext = true; else if (k == "m") mb = true;
    else if (k == "t") stamp = true; else if (k == "z") skipZero = true;
    else if (k == "help") printHelp([
      "Usage: iostat [ -c ] [ -d ] [ -x ] [ -k | -m ] [ -t ] [ -z ] [ interval [ count ] ]",
      "Report the processor and the physical disks, measured over INTERVAL seconds",
      "(one second when no interval is given: Windows keeps no averages since boot).",
      "",
      "  -c    the processor only          -d    the disks only",
      "  -x    extended disk statistics    -k/-m kilobytes (default) or megabytes",
      "  -t    print the time of each report",
      "  -z    leave out disks that did nothing",
      "  -V    print the version and exit"]);
    else if (k == "V") printVersion();
  }
  if (!showC && !showD) showC = showD = true;
  var t = timing(g.rest), unit = mb ? "MB" : "kB", div = mb ? 1024 : 1;
  var s = new Sampler(["PerfOS_Processor", "PerfDisk_PhysicalDisk"]);
  live(header() + "\r\n");
  for (var rep = 0; t.count < 0 || rep < t.count; rep++) {
    s.next(t.every || 1);
    var o = "";
    if (stamp) o += strftime("%m/%d/%Y %H:%M:%S", s.at) + "\r\n";
    if (showC) {
      var c = cpuOf(s);
      o += "avg-cpu:  %user   %nice %system %iowait  %steal   %idle\r\n";
      o += "        " + fx(c.us, 2, 6) + "  " + fx(0, 2, 6) + "  " + fx(c.sy, 2, 6) + "  " + fx(0, 2, 6) + "  " + fx(0, 2, 6) + "  " + fx(c.id, 2, 6) + "\r\n\r\n";
    }
    if (showD) {
      var d = disksOf(s);
      if (!ext) o += padR("Device", 13) + padL("tps", 9) + padL(unit + "_read/s", 13) + padL(unit + "_wrtn/s", 13) + "\r\n";
      else o += padR("Device", 13) + padL("r/s", 9) + padL("w/s", 9) + padL("r" + unit + "/s", 11) + padL("w" + unit + "/s", 11) + padL("r_await", 9) + padL("w_await", 9) + padL("aqu-sz", 8) + padL("%util", 8) + "\r\n";
      for (i = 0; i < d.length; i++) {
        var x = d[i];
        if (skipZero && x.rs + x.ws == 0) continue;
        if (!ext) o += padR(x.dev, 13) + fx(x.rs + x.ws, 2, 9) + fx(x.rk / div, 2, 13) + fx(x.wk / div, 2, 13) + "\r\n";
        else o += padR(x.dev, 13) + fx(x.rs, 2, 9) + fx(x.ws, 2, 9) + fx(x.rk / div, 2, 11) + fx(x.wk / div, 2, 11) + fx(x.rawait, 2, 9) + fx(x.wawait, 2, 9) + fx(x.aqu, 2, 8) + fx(x.util, 2, 8) + "\r\n";
      }
      o += "\r\n";
    }
    live(o);
  }
  return 0;
}

// ---------- vmstat ----------
function memOf(s) {
  var m = s.one("PerfOS_Memory"), os = wmiQuery("SELECT TotalVisibleMemorySize FROM Win32_OperatingSystem")[0];
  var swpd = 0, pf = wmiQuery("SELECT CurrentUsage,AllocatedBaseSize FROM Win32_PageFileUsage"), swt = 0;
  for (var i = 0; i < pf.length; i++) { swpd += n(pf[i].CurrentUsage) * 1024; swt += n(pf[i].AllocatedBaseSize) * 1024; }
  var cache = (n(m.StandbyCacheCoreBytes) + n(m.StandbyCacheNormalPriorityBytes) + n(m.StandbyCacheReserveBytes) + n(m.CacheBytes)) / 1024;
  var free = n(m.FreeAndZeroPageListBytes) / 1024, total = n(os.TotalVisibleMemorySize);
  return { total: total, free: free, cache: cache, avail: n(m.AvailableKBytes), used: Math.max(0, total - n(m.AvailableKBytes)), swpd: swpd, swt: swt,
    si: n(m.PagesInputPersec) * 4, so: n(m.PagesOutputPersec) * 4, commit: n(m.CommittedBytes) / 1024, faults: n(m.PageFaultsPersec) };
}
function vmstat(args) {
  var g = getopt(args, { short: "atwSnV", long: { "active": ["a", 0], "timestamp": ["t", 0], "wide": ["w", 0], "help": ["help", 0], "version": ["V", 0] } });
  var stamp = false, wide = false, i;
  for (i = 0; i < g.o.length; i++) {
    var k = g.o[i][0];
    if (k == "t") stamp = true; else if (k == "w") wide = true;
    else if (k == "help") printHelp([
      "Usage: vmstat [-t] [-w] [interval [count]]",
      "Report processes, memory, paging, disk input and output, and the processor,",
      "measured over INTERVAL seconds (one second when no interval is given).",
      "",
      "  -t, --timestamp  print the time at the end of each line",
      "  -w, --wide       wide columns",
      "  -V, --version    print the version and exit",
      "",
      "r is the processor queue, swpd the page file in use, si/so pages read from and",
      "written to it (KiB/s), bi/bo disk reads and writes (KiB/s), in interrupts and",
      "cs context switches a second; b, buff, wa and st are 0 on Windows."]);
    else if (k == "V") printVersion();
  }
  var t = timing(g.rest), w = wide ? 10 : 6;
  var s = new Sampler(["PerfOS_Processor", "PerfOS_Memory", "PerfOS_System", "PerfDisk_PhysicalDisk"]);
  var top = "procs " + padR("-----------memory----------", w * 4 + 3) + " ---swap-- -----io---- -system-- ------cpu-----" + (stamp ? " -----timestamp-----" : "");
  live(top + "\r\n" + " r  b " + padL("swpd", w) + " " + padL("free", w) + " " + padL("buff", w) + " " + padL("cache", w) + "   si   so    bi    bo   in   cs us sy id wa st" + (stamp ? padL(timeZoneName(), 20) : "") + "\r\n");
  for (var rep = 0; t.count < 0 || rep < t.count; rep++) {
    s.next(t.every || 1);
    var c = cpuOf(s), m = memOf(s), sys = s.one("PerfOS_System"), dk = s.one("PerfDisk_PhysicalDisk", "_Total");
    var bi = dk ? n(dk.DiskReadBytesPersec) / 1024 : 0, bo = dk ? n(dk.DiskWriteBytesPersec) / 1024 : 0;
    live(padL(Math.round(n(sys.ProcessorQueueLength)), 2) + " " + padL(0, 2) + " " + padL(Math.round(m.swpd), w) + " " + padL(Math.round(m.free), w) + " " + padL(0, w) + " " + padL(Math.round(m.cache), w) +
      " " + padL(Math.round(m.si), 4) + " " + padL(Math.round(m.so), 4) + " " + padL(Math.round(bi), 5) + " " + padL(Math.round(bo), 5) +
      " " + padL(Math.round(c.intr), 4) + " " + padL(Math.round(n(sys.ContextSwitchesPersec)), 4) +
      " " + padL(Math.round(c.us), 2) + " " + padL(Math.round(c.sy), 2) + " " + padL(Math.round(c.id), 2) + " " + padL(0, 2) + " " + padL(0, 2) +
      (stamp ? " " + strftime("%Y-%m-%d %H:%M:%S", s.at) : "") + "\r\n");
  }
  return 0;
}
function timeZoneName() { var o = -new Date().getTimezoneOffset(); return o == 0 ? "UTC" : tzOffset(new Date(), false); }

// ---------- sar ----------
var SAR = {
  u: { cls: ["PerfOS_Processor"], head: "     CPU     %user     %nice   %system   %iowait    %steal     %idle",
       row: function (s) { var c = cpuOf(s); return ["all", c.us, 0, c.sy, 0, 0, c.id]; }, fmt: [9, 10, 10, 10, 10, 10, 10] },
  r: { cls: ["PerfOS_Memory"], head: " kbmemfree   kbavail kbmemused  %memused kbbuffers  kbcached  kbcommit   %commit",
       row: function (s) { var m = memOf(s); return [m.free, m.avail, m.used, m.total ? m.used * 100 / m.total : 0, 0, m.cache, m.commit, m.total + m.swt ? m.commit * 100 / (m.total + m.swt) : 0]; },
       fmt: [10, 10, 10, 10, 10, 10, 10, 10], dec: [0, 0, 0, 2, 0, 0, 0, 2] },
  b: { cls: ["PerfDisk_PhysicalDisk"], head: "       tps      rtps      wtps   bread/s   bwrtn/s",
       row: function (s) { var d = s.one("PerfDisk_PhysicalDisk", "_Total"), r = n(d.DiskReadsPersec), w = n(d.DiskWritesPersec);
         return [r + w, r, w, n(d.DiskReadBytesPersec) / 512, n(d.DiskWriteBytesPersec) / 512]; }, fmt: [10, 10, 10, 10, 10] },
  q: { cls: ["PerfOS_System"], head: "   runq-sz  plist-sz",
       row: function (s) { var y = s.one("PerfOS_System"); return [n(y.ProcessorQueueLength), n(y.Threads)]; }, fmt: [10, 10], dec: [0, 0] },
  W: { cls: ["PerfOS_Memory"], head: "  pswpin/s pswpout/s",
       row: function (s) { var m = s.one("PerfOS_Memory"); return [n(m.PagesInputPersec), n(m.PagesOutputPersec)]; }, fmt: [10, 10] }
};
function sar(args) {
  var g = getopt(args, { short: "urbdqWn:V", long: { "help": ["help", 0], "version": ["V", 0] } });
  var which = [], net = false, disk = false, i;
  for (i = 0; i < g.o.length; i++) {
    var k = g.o[i][0], v = g.o[i][1];
    if (SAR[k]) which.push(k); else if (k == "d") disk = true;
    else if (k == "n") { if (!/^(DEV|ALL)$/i.test(v)) usageError("only -n DEV is there"); net = true; }
    else if (k == "help") printHelp([
      "Usage: sar [ -u ] [ -r ] [ -b ] [ -d ] [ -q ] [ -W ] [ -n DEV ] interval [ count ]",
      "Report activity measured over INTERVAL seconds, COUNT times, then the averages.",
      "",
      "  -u      processor (default)        -r      memory",
      "  -b      input and output           -d      each disk",
      "  -q      queue length and threads   -W      paging",
      "  -n DEV  each network interface     -V      print the version and exit",
      "",
      "Windows keeps no sar files: there is only the report of now, so give an interval."]);
    else if (k == "V") printVersion();
  }
  if (!which.length && !net && !disk) which.push("u");
  if (!g.rest.length) { warn("Windows keeps no sar files to read; give an interval, such as: sar 1 3"); return 1; }
  var t = timing(g.rest), cls = ["PerfOS_Processor"];
  for (i = 0; i < which.length; i++) cls = cls.concat(SAR[which[i]].cls);
  if (disk) cls.push("PerfDisk_PhysicalDisk");
  if (net) cls.push("Tcpip_NetworkInterface");
  var s = new Sampler(uniq(cls)), sums = {}, cnt = 0, w0 = 11;
  live(header());
  for (var rep = 0; t.count < 0 || rep < t.count; rep++) {
    s.next(t.every);
    var o = "", at = clock(s.at);
    cnt++;
    for (i = 0; i < which.length; i++) {
      var R = SAR[which[i]], vals = R.row(s);
      o += "\r\n" + padR(at, w0) + R.head + "\r\n" + padR(at, w0) + cells(R, vals) + "\r\n";
      add(sums, which[i], vals);
    }
    if (disk) {
      var d = disksOf(s);
      o += "\r\n" + padR(at, w0) + "      DEV       tps     rkB/s     wkB/s     %util\r\n";
      for (var j = 0; j < d.length; j++) { var dv = [d[j].dev, d[j].rs + d[j].ws, d[j].rk, d[j].wk, d[j].util]; o += padR(at, w0) + padL(dv[0], 9) + fx(dv[1], 2, 10) + fx(dv[2], 2, 10) + fx(dv[3], 2, 10) + fx(dv[4], 2, 10) + "\r\n"; add(sums, "d:" + dv[0], dv); }
    }
    if (net) {
      var ifs = s.rows("Tcpip_NetworkInterface");
      o += "\r\n" + padR(at, w0) + padR("IFACE", 34) + "   rxpck/s   txpck/s    rxkB/s    txkB/s\r\n";
      for (var j = 0; j < ifs.length; j++) {
        var nv = [ifs[j].Name, n(ifs[j].PacketsReceivedPersec), n(ifs[j].PacketsSentPersec), n(ifs[j].BytesReceivedPersec) / 1024, n(ifs[j].BytesSentPersec) / 1024];
        o += padR(at, w0) + padR(nameBytes(nv[0]).substr(0, 33), 34) + fx(nv[1], 2, 10) + fx(nv[2], 2, 10) + fx(nv[3], 2, 10) + fx(nv[4], 2, 10) + "\r\n"; add(sums, "n:" + nv[0], nv);
      }
    }
    live(o);
  }
  var a = "";
  for (i = 0; i < which.length; i++) { var R2 = SAR[which[i]]; a += "\r\n" + padR("Average:", w0) + R2.head + "\r\n" + padR("Average:", w0) + cells(R2, avg(sums[which[i]], cnt)) + "\r\n"; }
  live(a);
  return 0;
}
function cells(R, vals) {
  var o = "";
  for (var i = 0; i < vals.length; i++) {
    if (typeof vals[i] == "string") o += padL(vals[i], R.fmt[i]);
    else o += fx(vals[i], R.dec ? R.dec[i] : 2, R.fmt[i]);
  }
  return o;
}
function add(sums, key, vals) {
  if (!sums[key]) { sums[key] = []; for (var i = 0; i < vals.length; i++) sums[key].push(typeof vals[i] == "string" ? vals[i] : 0); }
  for (var j = 0; j < vals.length; j++) if (typeof vals[j] != "string") sums[key][j] += vals[j];
}
function avg(v, c) { var r = []; for (var i = 0; i < v.length; i++) r.push(typeof v[i] == "string" ? v[i] : v[i] / c); return r; }
function uniq(a) { var r = [], seen = {}; for (var i = 0; i < a.length; i++) if (!seen[a[i]]) { seen[a[i]] = 1; r.push(a[i]); } return r; }

function main(cmd) { jsMain(cmd, { iostat: iostat, vmstat: vmstat, sar: sar }); }
