import { NODE_ID_PATTERN } from '@chord-dht-tracker/shared';
import type { HeartbeatBody, TrackerNodeRecord, VNodeEntry, VNodeHeartbeatBody } from '@chord-dht-tracker/shared';
import { VNODE_ANCHOR_CHUNK_SIZE } from '../constants';
import { BaseDAO } from '@rexezuge/d1';
import type { StatsSummaryRow } from './NodeMapper';
import type { LogicalVNodeRow, UpsertVNodeInput, VNodeBatchedHeartbeatResult } from './VNodeMapper';
import { logicalVNodeFromRow } from './VNodeMapper';
import {
  buildBatchedHeartbeatBindings,
  buildDirectHeartbeatBindings,
  buildFindLogicalByIdQuery,
  buildLogicalByAnchorsQuery,
  buildUpsertVnodeBindings,
  COUNT_VNODES_BY_ANCHOR_SQL,
  DELETE_ORPHAN_VNODES_SQL,
  DELETE_STALE_VNODES_SQL,
  DELETE_VNODE_BY_ID_SQL,
  DELETE_VNODES_BY_ANCHOR_SQL,
  FIND_ANCHOR_ID_BY_VNODE_SQL,
  FIND_NODE_BY_ID_SQL,
  FIND_VNODE_OWNER_SQL,
  HEARTBEAT_VNODE_BATCHED_SQL,
  HEARTBEAT_VNODE_DIRECT_SQL,
  LIST_VNODE_IDS_BY_ANCHOR_SQL,
  LIST_VNODES_BY_ANCHOR_SQL,
  STATS_VNODES_SQL,
  UPSERT_VNODE_SQL,
} from './VNodeQueries';

// VNodeDAO owns the `vnodes` table (SQL moved from apps/api/src/db.ts).
class VNodeDAO extends BaseDAO {
  public async upsert(input: UpsertVNodeInput): Promise<void> {
    await this.run(UPSERT_VNODE_SQL, [...buildUpsertVnodeBindings(input)]);
  }

  public async deleteById(vnodeId: string): Promise<number> {
    const result = await this.run(DELETE_VNODE_BY_ID_SQL, [vnodeId]);
    return result.meta?.changes ?? 0;
  }

  public async deleteByAnchor(anchorId: string): Promise<void> {
    await this.run(DELETE_VNODES_BY_ANCHOR_SQL, [anchorId]);
  }

  public async listByAnchor(anchorId: string): Promise<VNodeEntry[]> {
    const rows = await this.all<{ vnode_id: string; vnode_index: number; status: string }>(LIST_VNODES_BY_ANCHOR_SQL, [anchorId]);
    return rows.map((r) => ({ vnode_id: r.vnode_id, index: r.vnode_index, status: r.status }));
  }

  public async listIdsByAnchor(anchorId: string): Promise<string[]> {
    const rows = await this.all<{ vnode_id: string }>(LIST_VNODE_IDS_BY_ANCHOR_SQL, [anchorId]);
    return rows.map((r) => r.vnode_id);
  }

  public async listLogicalByAnchors(anchorIDs: string[]): Promise<TrackerNodeRecord[]> {
    if (anchorIDs.length === 0) return [];
    const out: TrackerNodeRecord[] = [];
    for (let i = 0; i < anchorIDs.length; i += VNODE_ANCHOR_CHUNK_SIZE) {
      const { sql, bindings } = buildLogicalByAnchorsQuery(anchorIDs.slice(i, i + VNODE_ANCHOR_CHUNK_SIZE));
      out.push(...(await this.all<LogicalVNodeRow>(sql, [...bindings])).map(logicalVNodeFromRow));
    }
    return out;
  }

  public async findLogicalById(vnodeID: string): Promise<TrackerNodeRecord | null> {
          const row = await this.first<LogicalVNodeRow>(buildFindLogicalByIdQuery(), [vnodeID]);
      return row ? logicalVNodeFromRow(row) : null;
  }

  public async existsUnderDifferentAnchor(vnodeId: string, anchorId: string): Promise<boolean> {
          const row = await this.first<{ vnode_id: string }>(FIND_VNODE_OWNER_SQL, [vnodeId, anchorId]);
      return row !== null;
  }

  public async checkCollision(vnodeID: string, anchorID: string): Promise<boolean> {
    if (await this.existsUnderDifferentAnchor(vnodeID, anchorID)) return true;
          return !!(await this.first<{ node_id: string }>(FIND_NODE_BY_ID_SQL, [vnodeID]));
  }

  public async countByAnchor(anchorId: string): Promise<number> {
          const row = await this.first<{ count: number }>(COUNT_VNODES_BY_ANCHOR_SQL, [anchorId]);
      return row?.count ?? 0;
  }

  public async findAnchorIdByVnodeId(vnodeId: string): Promise<string | null> {
          const row = await this.first<{ anchor_id: string }>(FIND_ANCHOR_ID_BY_VNODE_SQL, [vnodeId]);
      return row?.anchor_id ?? null;
  }

  public async heartbeatDirect(vnodeId: string, body: HeartbeatBody, nowUnix: number): Promise<number> {
    const result = await this.run(HEARTBEAT_VNODE_DIRECT_SQL, [...buildDirectHeartbeatBindings(body, nowUnix, vnodeId)]);
    return result.meta?.changes ?? 0;
  }

  public async heartbeatBatched(anchorId: string, items: VNodeHeartbeatBody[], nowUnix: number): Promise<VNodeBatchedHeartbeatResult> {
    const ownedSet = new Set(await this.listIdsByAnchor(anchorId));
    let updated = 0;
    const errors: Array<{ vnode_id: string; code: string }> = [];
    for (const item of items) {
      const vnodeId = typeof item?.vnode_id === 'string' ? item.vnode_id : '';
      if (!NODE_ID_PATTERN.test(vnodeId)) {
        errors.push({ vnode_id: vnodeId, code: 'INVALID_REQUEST' });
        continue;
      }
      if (!ownedSet.has(vnodeId)) {
        errors.push({ vnode_id: vnodeId, code: 'UNKNOWN_VNODE' });
        continue;
      }
      const result = await this.run(HEARTBEAT_VNODE_BATCHED_SQL, [...buildBatchedHeartbeatBindings(item, nowUnix, vnodeId, anchorId)]);
      if ((result.meta?.changes ?? 0) === 0) errors.push({ vnode_id: vnodeId, code: 'UNKNOWN_VNODE' });
      else updated++;
    }
    return { updated, errors };
  }

  public async statsVnodes(staleCutoffUnix: number): Promise<StatsSummaryRow | null> {
          return await this.first<StatsSummaryRow>(STATS_VNODES_SQL, [staleCutoffUnix]);
  }

  public async deleteStale(cutoffUnix: number): Promise<number> {
    const result = await this.run(DELETE_STALE_VNODES_SQL, [cutoffUnix]);
    return result.meta?.changes ?? 0;
  }

  public async deleteOrphans(): Promise<number> {
    const result = await this.run(DELETE_ORPHAN_VNODES_SQL);
    return result.meta?.changes ?? 0;
  }
}

export { VNodeDAO,  };


export {parseNodeJsonColumns, type LogicalVNodeRow, type UpsertVNodeInput, type VNodeBatchedHeartbeatResult} from './VNodeMapper';