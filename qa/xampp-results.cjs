'use strict';
// Collect only named test outcomes and numeric timing rows. Never save the launcher output.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function collect(php, runtime, target, base, run = spawnSync) {
  const created = new Date().toISOString();
  const dir = path.join(target, 'ket-qua', created.replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, {recursive: true});
  const suites = [
    ['cache_security_unit.php', []],
    ['pos_v4.php', []],
    ['perf_and_security_test.php', ['--base=' + base + 'api/v1', '--requests=40']],
  ];
  const result = {created, version:'v4', suites:[], metrics:[]};
  for (const [name, params] of suites) {
    const response = run(php, ['-d','display_errors=stderr', 'backend/tests/' + name, ...params],
      {cwd:runtime, encoding:'utf8', windowsHide:true, timeout:180000});
    const out = (response.stdout || '').split(/\r?\n/);
    const checks = out.filter(s => /^\[(PASS|FAIL)\] /.test(s));
    const rows = [];
    for (const line of out) {
      if (!line.startsWith('{')) continue;
      try {
        const metric = JSON.parse(line);
        if (!['/categories','/skus?page=1&size=20','CLI categories ON','CLI categories OFF'].includes(metric.endpoint)) continue;
        rows.push(metric);
      } catch { /* The suite must supply all expected timing records to pass. */ }
    }
    const expected = name === 'cache_security_unit.php' ? 0 : 2;
    const minChecks = name === 'cache_security_unit.php' ? 6 : name === 'pos_v4.php' ? 18 : 7;
    const ok = response.status === 0 && checks.length >= minChecks &&
      !checks.some(line => line.startsWith('[FAIL]')) && rows.length === expected &&
      rows.every(row => row.result === 'PASS' && row.valid === 40 && row.requested === 40);
    const diagnostics = (response.stderr || '').split(/\r?\n/).filter(s =>
      /^\[FAIL\] [A-Za-z0-9_\\]+ [A-Za-z0-9_]+\.php:\d+ [A-Za-z0-9_-]+$/.test(s) || s.startsWith('Can bat extension curl'));
    result.suites.push({name, result:ok?'PASS':'FAIL', exit:response.status, checks, diagnostics});
    result.metrics.push(...rows);
    console.log('\n' + name + ' ' + (ok?'PASS':'FAIL') + '\n' + (response.stdout || '').trim());
    if (response.error) console.error(response.error.message);
    if (response.stderr) console.error(response.stderr.trim());
  }
  result.result = result.suites.every(x => x.result === 'PASS') ? 'PASS' : 'FAIL';
  const lines = ['TapHoa POS v4  ' + created, 'Kết quả ' + result.result];
  for (const suite of result.suites) {
    lines.push('', suite.name + '  ' + suite.result, ...suite.checks, ...suite.diagnostics);
    if (suite.result === 'FAIL') lines.push('Xem lỗi trong cửa sổ chạy kiểm thử. Mã thoát ' + suite.exit);
  }
  const columns = ['endpoint','valid','requested','db_calls','avg_ms','p95_ms','rps','etag_status','HIT','MISS','BYPASS','result'];
  const csv = [columns.join(',')];
  for (const m of result.metrics) {
    const row = {...m,...m.cache};
    csv.push(columns.map(k => row[k] ?? '').join(','));
    lines.push('', m.endpoint + '  ' + m.result, m.valid + '/' + m.requested + ' lượt, trung bình ' +
      m.avg_ms + ' ms, P95 ' + m.p95_ms + ' ms' + (m.db_calls != null ? ', gọi CSDL ' + m.db_calls + ' lần' : ', ' + m.rps + ' yêu cầu/giây'));
  }
  fs.writeFileSync(path.join(dir,'bao-cao.txt'), '\ufeff' + lines.join('\r\n'));
  fs.writeFileSync(path.join(dir,'hieu-nang.csv'), '\ufeff' + csv.join('\r\n'));
  fs.writeFileSync(path.join(dir,'ket-qua.json'), JSON.stringify(result, null, 2));
  console.log('\n' + result.result + ' | Kết quả tại ' + dir);
  return result.result === 'PASS';
}
module.exports = collect;
