import { spawnSync } from 'node:child_process';

/**
 * Copy UTF-8 text to system clipboard without OEM codepage mojibake on Windows.
 * Uses PowerShell UTF-8 stdin -> Set-Clipboard on Windows, pbcopy on macOS,
 * and wl-copy / xclip / xsel on Linux.
 */
export function copyToClipboard(text, { platform = process.platform, dryRun = false } = {}) {
  const payload = String(text ?? '');
  if (dryRun) {
    return { copied: true, method: `dry-run:${platform}`, bytes: Buffer.byteLength(payload, 'utf8') };
  }

  if (platform === 'win32') {
    const psCmd = '[Console]::InputEncoding = [System.Text.Encoding]::UTF8; $t = [Console]::In.ReadToEnd(); Set-Clipboard -Value $t';
    const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], {
      input: payload,
      encoding: 'utf8',
      windowsHide: true,
    });
    if (res.status === 0) {
      return { copied: true, method: 'powershell:Set-Clipboard', bytes: Buffer.byteLength(payload, 'utf8') };
    }
    throw new Error(`Windows clipboard copy failed: ${(res.stderr || '').trim() || `exit ${res.status}`}`);
  }

  if (platform === 'darwin') {
    const res = spawnSync('pbcopy', [], { input: payload, encoding: 'utf8' });
    if (res.status === 0) {
      return { copied: true, method: 'pbcopy', bytes: Buffer.byteLength(payload, 'utf8') };
    }
    throw new Error(`macOS pbcopy failed: ${(res.stderr || '').trim() || `exit ${res.status}`}`);
  }

  for (const [cmd, args] of [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]]) {
    const res = spawnSync(cmd, args, { input: payload, encoding: 'utf8' });
    if (!res.error && res.status === 0) {
      return { copied: true, method: cmd, bytes: Buffer.byteLength(payload, 'utf8') };
    }
  }
  throw new Error('No clipboard utility found (tried wl-copy, xclip, xsel).');
}
