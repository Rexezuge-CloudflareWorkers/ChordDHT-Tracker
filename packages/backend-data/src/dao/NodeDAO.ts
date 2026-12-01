import type { HeartbeatBody, TrackerNodeRecord } from '@chord-dht-tracker/shared';
import { BaseDAO } from '@rexezuge/d1';
import type { CountAnchorsOptions, CountRow, ListAnchorsOptions, ListSeedsOptions, RegisterAnchorInput, SeedRow, StableBaseRow, StatsSummaryRow } from './NodeMapper';
import { mapRegionRows } from './NodeMapper';
import {
  ANCHOR_EXISTS_SQL,
  buildCountAnchorsQuery,
  buildHeartbeatAnchorBindings,
  buildListAnchorsQuery,
  buildListSeedsQuery,
  buildRegisterAnchorBindings,
  buildStableBaseLookupQuery,
  COUNT_ALL_SQL,
  DELETE_ANCHOR_SQL,
  DELETE_STALE_ANCHORS_SQL,
  EVICT_OLDEST_ANCHORS_SQL,
  FIND_ANCHOR_BY_ID_SQL,
  GET_ANCHOR_CERT_SQL,
  HEARTBEAT_ANCHOR_SQL,
  RECOUNT_VNODE_COUNTS_SQL,
  REGION_COUNTS_SQL,
  REGISTER_ANCHOR_SQL,
  SET_VNODE_COUNT_SQL,
  STATS_ANCHORS_SQL,
} from './NodeQueries';

// NodeDAO owns the `nodes` (anchor) table (SQL moved from apps/api/src/db.ts).
class NodeDAO extends BaseDAO {
  public async findAnchorById(nodeId: string): Promise<TrackerNodeRecord | null> {
          return (await this.first<TrackerNodeRecord>(FIND_ANCHOR_BY_ID_SQL, [nodeId])) ?? null;
  }

  public async exists(nodeId: string): Promise<boolean> {
          const row = await this.first<{ node_id: string }>(ANCHOR_EXISTS_SQL, [nodeId]);
      return row !== null;
  }

  public async getAnchorCertJson(anchorId: string): Promise<string | null> {
          const row = await this.first<{ cert_json: string | null }>(GET_ANCHOR_CERT_SQL, [anchorId]);
      return row?.cert_json ?? null;
  }

  public async registerAnchor(input: RegisterAnchorInput): Promise<void> {
    await this.run(REGISTER_ANCHOR_SQL, [...buildRegisterAnchorBindings(input)]);
  }

  public async heartbeatAnchor(nodeId: string, body: HeartbeatBody, nowIso: string): Promise<number> {
    const result = await this.run(HEARTBEAT_ANCHOR_SQL, [...buildHeartbeatAnchorBindings(body, nowIso, nodeId)]);
    return result.meta?.changes ?? 0;
  }

  public async listAnchors(options: ListAnchorsOptions): Promise<TrackerNodeRecord[]> {
    const { sql, bindings } = buildListAnchorsQuery(options);
    const rows = await this.all<TrackerNodeRecord>(sql, [...bindings]);
    return rows;
  }

  public async countAnchors(options: CountAnchorsOptions): Promise<number> {
    const { sql, bindings } = buildCountAnchorsQuery(options);
          const row = await this.first<CountRow>(sql, [...bindings]);
      return row?.count ?? 0;
  }

  public async listSeeds(options: ListSeedsOptions): Promise<SeedRow[]> {
    const { sql, bindings } = buildListSeedsQuery(options);
    const rows = await this.all<SeedRow>(sql, [...bindings]);
    return rows;
  }

  public async countAll(): Promise<number> {
          const row = await this.first<CountRow>(COUNT_ALL_SQL);
      return row?.count ?? 0;
  }

  public async deleteAnchor(nodeId: string): Promise<number> {
    const result = await this.run(DELETE_ANCHOR_SQL, [nodeId]);
    return result.meta?.changes ?? 0;
  }

  public async statsAnchors(staleCutoffIso: string, certExpiryCutoffUnix: number): Promise<StatsSummaryRow | null> {
          return await this.first<StatsSummaryRow>(STATS_ANCHORS_SQL, [staleCutoffIso, certExpiryCutoffUnix]);
  }

  public async regionCounts(): Promise<Record<string, number>> {
    return mapRegionRows(await this.all<{ region: string; count: number }>(REGION_COUNTS_SQL));
  }

  public async stableBaseLookup(nodeIds: string[]): Promise<StableBaseRow[]> {
    if (nodeIds.length === 0) return [];
    const { sql, bindings } = buildStableBaseLookupQuery(nodeIds);
    const rows = await this.all<StableBaseRow>(sql, [...bindings]);
    return rows;
  }

  public async setVnodeCount(anchorId: string, count: number): Promise<void> {
    await this.run(SET_VNODE_COUNT_SQL, [count, anchorId]);
  }

  public async evictOverLimit(maxNodes: number): Promise<void> {
    let count: number;
          const row = await this.first<CountRow>(COUNT_ALL_SQL);
      count = row?.count ?? 0;
    if (count <= maxNodes) return;
    await this.run(EVICT_OLDEST_ANCHORS_SQL, [count - maxNodes]);
  }

  public async deleteStaleAnchors(cutoffIso: string): Promise<number> {
    const result = await this.run(DELETE_STALE_ANCHORS_SQL, [cutoffIso]);
    return result.meta?.changes ?? 0;
  }

  public async recountAllVnodeCounts(): Promise<void> {
    await this.run(RECOUNT_VNODE_COUNTS_SQL);
  }
}

export { NodeDAO };


export {type CountAnchorsOptions, type CountRow, type ListAnchorsOptions, type ListSeedsOptions, type RegisterAnchorInput, type SeedRow, type StableBaseRow, type StatsSummaryRow} from './NodeMapper';