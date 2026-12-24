import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

describe('Render Deployment & No-Docker Security Integrity Tests', () => {
  const rootDir = path.resolve(__dirname, '../../../');
  const serverSrcDir = path.join(rootDir, 'server', 'src');

  it('ensures no file in server/src imports the removed Docker sandbox runner or worker', () => {
    const files = collectTsFiles(serverSrcDir);
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/sandboxRunner|sandboxWorker|SandboxRunner/.test(content)) {
        offenders.push(path.relative(rootDir, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('ensures server/src NEVER imports child_process (no host code execution)', () => {
    const files = collectTsFiles(serverSrcDir);
    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      if (/from\s+['"](node:)?child_process['"]|require\(['"](node:)?child_process['"]\)/.test(content)) {
        offenders.push(path.relative(rootDir, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it('ensures Docker Compose, Nginx, and client Dockerfile were removed', () => {
    expect(fs.existsSync(path.join(rootDir, 'docker-compose.yml'))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, 'docker-compose.dev.yml'))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, 'client', 'Dockerfile'))).toBe(false);
    expect(fs.existsSync(path.join(rootDir, 'nginx', 'nginx.conf'))).toBe(false);
  });

  it('should have an automated GitHub Actions CI/CD workflow in .github/workflows/ci.yml', () => {
    const ciPath = path.join(rootDir, '.github', 'workflows', 'ci.yml');
    expect(fs.existsSync(ciPath)).toBe(true);

    const content = fs.readFileSync(ciPath, 'utf-8');
    expect(content).toContain('name: Swadhyayi Enterprise CI/CD Pipeline');
    expect(content).toContain('npm run test --workspace=server');
    expect(content).toContain('npm run test --workspace=client');
    expect(content).toContain('npm run build --workspace=server');
    expect(content).toContain('npm run build --workspace=client');
    expect(content).not.toContain('docker build');
    expect(content).not.toContain('docker_validation');
  });
});
