import { describe, it, expect, beforeEach } from 'vitest';
import { SandboxRunner } from '../../src/modules/coding/runner/sandboxRunner';
import { ServiceUnavailableError } from '../../src/core/utils/appError';

describe('SandboxRunner Docker Isolation Contract', () => {
  beforeEach(() => {
    SandboxRunner.resetDockerCache();
  });

  it('enforces all required container hardening flags with zero host mounts or app env vars', () => {
    const args = SandboxRunner.buildDockerArgs('sw-sbx-test123', 'swadhyayi-sandbox:1.0');
    expect(args).toContain('--rm');
    expect(args).toContain('--network=none');
    expect(args).toContain('--user=10001:10001');
    expect(args).toContain('--read-only');
    expect(args).toContain('--cap-drop=ALL');
    expect(args).toContain('--security-opt=no-new-privileges');
    expect(args).toContain('--memory=256m');
    expect(args).toContain('--memory-swap=256m');
    expect(args).toContain('--cpus=0.5');
    expect(args).toContain('--pids-limit=64');
    expect(args).toContain('/work:rw,exec,nosuid,nodev,size=64m,uid=10001,gid=10001,mode=0700');
    // Forbidden mounts & flags
    expect(args).not.toContain('-v');
    expect(args).not.toContain('--volume');
    expect(args).not.toContain('--privileged');
    expect(args.join(' ')).not.toContain('docker.sock');
    expect(args.join(' ')).not.toContain('MONGO_URI');
    expect(args.join(' ')).not.toContain('JWT_ACCESS_SECRET');
  });

  it('fails closed with 503 SANDBOX_UNAVAILABLE when Docker is unavailable (never runs on host)', async () => {
    if (SandboxRunner.isDockerAvailable()) return;
    await expect(
      SandboxRunner.executeSingle('python', 'print("host-should-not-run")', '', 2000)
    ).rejects.toMatchObject<Partial<ServiceUnavailableError>>({
      statusCode: 503,
      errorCode: 'SANDBOX_UNAVAILABLE',
    });
  });

  it('returns 503 SANDBOX_UNAVAILABLE for evaluateBatch when Docker is unavailable', async () => {
    if (SandboxRunner.isDockerAvailable()) return;
    await expect(
      SandboxRunner.evaluateBatch(
        'cpp',
        '#include <iostream>\nint main(){std::cout<<1;}',
        [{ input: '', expectedOutput: '1' }],
        2000
      )
    ).rejects.toMatchObject({ statusCode: 503, errorCode: 'SANDBOX_UNAVAILABLE' });
  });
});
