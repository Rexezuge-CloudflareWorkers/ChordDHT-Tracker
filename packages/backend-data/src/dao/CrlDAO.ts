import { BaseDAO } from '@rexezuge/d1';

// CrlDAO owns the `crl` table. SQL is copied verbatim from the
// tracker CRL endpoint files.
class CrlDAO extends BaseDAO {
  public async getLatest(): Promise<string | null> {
          const row = await this.first<{ crl_json: string }>('SELECT crl_json FROM crl ORDER BY id DESC LIMIT 1');
      return row?.crl_json ?? null;
  }

  public async getLatestVersion(): Promise<number | null> {
          const row = await this.first<{ version: number }>('SELECT version FROM crl ORDER BY id DESC LIMIT 1');
      return row?.version ?? null;
  }

  public async insert(version: number, updatedAt: number, crlJson: string): Promise<void> {
    await this.run('INSERT INTO crl (version, updated_at, crl_json) VALUES (?, ?, ?)', [version, updatedAt, crlJson]);
  }
}

export { CrlDAO };
