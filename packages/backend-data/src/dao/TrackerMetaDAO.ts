import { DatabaseError } from '@rexezuge/errors';
import { BaseDAO } from '@rexezuge/d1';

// TrackerMetaDAO owns the `tracker_meta` key/value table. SQL is copied
// verbatim from apps/api/src/db.ts.
class TrackerMetaDAO extends BaseDAO {
  public async ensureStartedAt(nowIso: string): Promise<string> {
    await this.run("INSERT OR IGNORE INTO tracker_meta (key, value) VALUES ('started_at', ?)", [nowIso]);
          const row = await this.first<{ value: string }>("SELECT value FROM tracker_meta WHERE key = 'started_at'");
      if (!row) {
        throw new DatabaseError('Failed to load tracker start time after insert.');
      }
      return row.value;
  }
}

export { TrackerMetaDAO };
