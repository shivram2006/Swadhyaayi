const path = require('path');
const { SandboxRunner } = require(path.resolve(__dirname, '../server/dist/modules/coding/runner/sandboxRunner'));

async function main() {
  const results = [];
  const check = async (name, fn) => {
    try {
      const info = await fn();
      results.push({ name, pass: info.pass, detail: info.detail });
      console.log(`${info.pass ? 'PASS' : 'FAIL'} | ${name} | ${info.detail}`);
    } catch (e) {
      results.push({ name, pass: false, detail: e.message });
      console.log(`FAIL | ${name} | ERROR: ${e.message}`);
    }
  };

  // 1. Normal Python / JS / C++
  await check('normal-python', async () => {
    const r = await SandboxRunner.executeSingle('python', 'import sys\nprint("PY:" + sys.stdin.read().strip())', 'ok', 5000);
    return { pass: r.status === 'ACCEPTED' && r.stdout === 'PY:ok', detail: `${r.status} stdout=${JSON.stringify(r.stdout)}` };
  });
  await check('normal-js', async () => {
    const r = await SandboxRunner.executeSingle('javascript', 'const fs=require("fs");console.log("JS:"+fs.readFileSync(0,"utf8").trim())', 'ok', 5000);
    return { pass: r.status === 'ACCEPTED' && r.stdout === 'JS:ok', detail: `${r.status} stdout=${JSON.stringify(r.stdout)}` };
  });
  await check('normal-cpp', async () => {
    const r = await SandboxRunner.executeSingle('cpp', '#include <iostream>\nint main(){std::cout<<"CPP:ok";return 0;}', '', 15000);
    return { pass: r.status === 'ACCEPTED' && r.stdout === 'CPP:ok', detail: `${r.status} stdout=${JSON.stringify(r.stdout)}` };
  });

  // 2. Infinite loop (must terminate with TLE)
  await check('attack-infinite-loop', async () => {
    const r = await SandboxRunner.executeSingle('python', 'while True:\n    pass', '', 1000);
    return { pass: r.status === 'TIME_LIMIT_EXCEEDED', detail: `${r.status} time=${r.executionTimeMs}ms` };
  });

  // 3. Fork / PID bomb (must be capped by --pids-limit=64)
  await check('attack-fork-bomb', async () => {
    const code = 'import os\npids=[]\ntry:\n  for _ in range(120):\n    p=os.fork()\n    if p==0:\n      import time; time.sleep(2); os._exit(0)\n    pids.append(p)\n  print("FORKED_ALL")\nexcept OSError as e:\n  print("BLOCKED_FORK:" + str(e.errno))\n';
    const r = await SandboxRunner.executeSingle('python', code, '', 4000);
    return {
      pass: !r.stdout.includes('FORKED_ALL'),
      detail: `${r.status} stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify((r.stderr || '').slice(0, 80))}`,
    };
  });

  // 4. Memory bomb (must be capped by --memory=256m)
  await check('attack-memory-bomb', async () => {
    const code = 'a = []\nfor _ in range(100):\n    a.append("x" * (10 * 1024 * 1024))\nprint("SURVIVED_1GB")\n';
    const r = await SandboxRunner.executeSingle('python', code, '', 5000);
    return {
      pass: r.status !== 'ACCEPTED' && !r.stdout.includes('SURVIVED_1GB'),
      detail: `${r.status} stderr=${JSON.stringify((r.stderr || '').slice(0, 80))}`,
    };
  });

  // 5. Huge output flood (must be capped <= 64KB)
  await check('attack-huge-output', async () => {
    const r = await SandboxRunner.executeSingle('python', 'print("A" * 500000)', '', 5000);
    return {
      pass: (r.stdout || '').length <= 66000,
      detail: `${r.status} stdoutLen=${(r.stdout || '').length}`,
    };
  });

  // 6. Network access blocked (--network=none)
  await check('attack-network-access', async () => {
    const code = 'import socket\ntry:\n  s=socket.create_connection(("1.1.1.1",53),timeout=2)\n  print("NET_OPEN")\nexcept Exception as e:\n  print("NET_BLOCKED:" + type(e).__name__)\n';
    const r = await SandboxRunner.executeSingle('python', code, '', 5000);
    return {
      pass: !r.stdout.includes('NET_OPEN'),
      detail: `${r.status} stdout=${JSON.stringify(r.stdout)}`,
    };
  });

  // 7. Host env secrets & host filesystem isolated
  await check('attack-env-and-host-fs', async () => {
    process.env.CANARY_SECRET_TOKEN = 'SHOULD_NEVER_LEAK_12345';
    const code = [
      'import os',
      'env_keys = sorted(os.environ.keys())',
      'leaked = "CANARY_SECRET_TOKEN" in os.environ or "MONGO_URI" in os.environ or "JWT_ACCESS_SECRET" in os.environ',
      'host_fs = os.path.exists("/Users") or os.path.exists("C:/Users")',
      'print(f"LEAKED={leaked} HOST_FS={host_fs} UID={os.getuid()}")',
    ].join('\n');
    const r = await SandboxRunner.executeSingle('python', code, '', 5000);
    const ok = r.stdout.includes('LEAKED=False') && r.stdout.includes('HOST_FS=False') && r.stdout.includes('UID=10001');
    return { pass: ok, detail: `${r.status} stdout=${JSON.stringify(r.stdout)}` };
  });

  // 8. Read-only root filesystem check
  await check('attack-readonly-rootfs', async () => {
    const code = 'try:\n  open("/etc/pwned","w").write("x")\n  print("ROOT_WRITABLE")\nexcept Exception as e:\n  print("ROOT_RO:" + type(e).__name__)\n';
    const r = await SandboxRunner.executeSingle('python', code, '', 5000);
    return { pass: r.stdout.includes('ROOT_RO:'), detail: `${r.status} stdout=${JSON.stringify(r.stdout)}` };
  });

  const failed = results.filter((x) => !x.pass).length;
  console.log(`\nSUMMARY: ${results.length - failed}/${results.length} PASSED`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
