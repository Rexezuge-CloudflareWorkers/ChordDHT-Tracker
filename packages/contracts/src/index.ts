/**
The tracker's HTTP contract: every `/tracker/*` endpoint, shared by the Worker (`registerContract`) and the
management dashboard (`createContractClient`).

Importable by both, so it holds zod schemas and `@rexezuge/contracts` definitions and nothing else.
*/
export { trackerContract } from './contract';
export * from './schemas';
