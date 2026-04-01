import { createContext } from 'react'
import type { Recipient } from './multiplatform-lib'

// ── helpers ──────────────────────────────────────────────────────────────────

const getPolicyId = (assetId: string) => assetId.slice(0, 56)
const getAssetName = (assetId: string) => assetId.slice(56)
const decodeASCII = (assetName: string): string =>
  Buffer.from(assetName, 'hex').toString('ascii')

type Assets = Map<string, bigint>

type Value = {
  lovelace: bigint
  assets: Assets
}

const sumValues = (values: Value[]): Value =>
  values.reduce(
    (acc, value) => {
      const assets = new Map(acc.assets)
      value.assets.forEach((qty, id) =>
        assets.set(id, (assets.get(id) ?? BigInt(0)) + qty)
      )
      return { lovelace: acc.lovelace + value.lovelace, assets }
    },
    { lovelace: BigInt(0), assets: new Map() }
  )

// ── Ogmios JSON-RPC helper ────────────────────────────────────────────────────

let _rpcId = 0
async function ogmiosRpc(url: string, method: string, params: unknown): Promise<unknown> {
  const id = ++_rpcId
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, id }),
  })
  if (!res.ok) throw new Error(`Ogmios HTTP ${res.status}`)
  const json = await res.json()
  if (json.error) throw new Error(`Ogmios error: ${JSON.stringify(json.error)}`)
  return json.result
}

// ── Types ────────────────────────────────────────────────────────────────────

export type UTxO = {
  txHash: string
  index: number
  address: string
  value: Value
}

export type ProtocolParams = {
  minFeeA: number
  minFeeB: number
  poolDeposit: bigint
  keyDeposit: bigint
  coinsPerUtxoByte: bigint
  maxValSize: number
  maxTxSize: number
  priceMem: number
  priceStep: number
  collateralPercent: number
  maxCollateralInputs: number
}

export type StakePool = {
  id: string
  margin: number
  fixedCost: bigint
  pledge: bigint
  hash: string
  metadataHash?: string
  retirements?: unknown[]
}

export type StakeAccountInfo = {
  rewards: bigint
  withdrawals: bigint
  registered: boolean
  delegatedPool?: StakePool
}

type RecipientRegistry = Map<string, Map<number, Recipient>>

// ── Ogmios: query UTxOs at addresses ─────────────────────────────────────────

function parseOgmiosValue(v: Record<string, unknown>): Value {
  const assets: Assets = new Map()
  const ada = v['ada'] as Record<string, unknown> | undefined
  const lovelace = ada ? BigInt(ada['lovelace'] as string | number) : BigInt(0)

  Object.entries(v).forEach(([policyId, tokens]) => {
    if (policyId === 'ada') return
    Object.entries(tokens as Record<string, unknown>).forEach(([assetName, qty]) => {
      assets.set(policyId + assetName, BigInt(qty as string | number))
    })
  })

  return { lovelace, assets }
}

// ── Ogmios: protocol parameters ───────────────────────────────────────────────

export async function queryProtocolParams(ogmiosUrl: string): Promise<ProtocolParams> {
  const result = await ogmiosRpc(
    ogmiosUrl,
    'queryLedgerState/protocolParameters',
    {}
  ) as Record<string, unknown>

  const fees = result['minFeeCoefficient'] as Record<string, unknown>
  const execPrices = result['scriptExecutionPrices'] as Record<string, unknown> | undefined

  return {
    minFeeA: Number((fees?.['coefficient'] as number | undefined) ?? result['minFeeCoefficient'] ?? 44),
    minFeeB: Number((((result['minFeeConstant'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined) ?? 155381),
    poolDeposit: BigInt((((result['stakePoolDeposit'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined) ?? 500000000),
    keyDeposit: BigInt((((result['stakeCredentialDeposit'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined) ?? 2000000),
    coinsPerUtxoByte: BigInt((result['minUtxoDepositCoefficient'] as number | undefined) ?? 4310),
    maxValSize: Number((result['maxValueSize'] as Record<string, unknown>)?.['bytes'] ?? result['maxValueSize'] ?? 5000),
    maxTxSize: Number((result['maxTransactionSize'] as Record<string, unknown>)?.['bytes'] ?? result['maxTransactionSize'] ?? 16384),
    priceMem: Number((execPrices?.['memory'] as Record<string, unknown>)?.['numerator'] ?? 577) / Number((execPrices?.['memory'] as Record<string, unknown>)?.['denominator'] ?? 10000),
    priceStep: Number((execPrices?.['cpu'] as Record<string, unknown>)?.['numerator'] ?? 721) / Number((execPrices?.['cpu'] as Record<string, unknown>)?.['denominator'] ?? 10000000),
    collateralPercent: Number(result['collateralPercentage'] ?? 150),
    maxCollateralInputs: Number(result['maxCollateralInputs'] ?? 3),
  }
}

// ── Ogmios: stake account info ────────────────────────────────────────────────

export async function queryStakeAccountInfo(
  ogmiosUrl: string,
  rewardAddress: string
): Promise<StakeAccountInfo> {
  const result = await ogmiosRpc(ogmiosUrl, 'queryLedgerState/rewardAccountSummaries', {
    keys: [rewardAddress],
  }) as Record<string, unknown>

  const account = (result[rewardAddress] ?? Object.values(result)[0]) as Record<string, unknown> | undefined
  if (!account) return { rewards: BigInt(0), withdrawals: BigInt(0), registered: false }

  const rewardLovelace = BigInt(
    (((account['rewards'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined) ?? 0
  )
  const delegate = account['delegate'] as Record<string, unknown> | undefined

  return {
    rewards: rewardLovelace,
    withdrawals: BigInt(0), // Ogmios returns net rewards; withdrawals are baked in
    registered: true,
    delegatedPool: delegate
      ? { id: delegate['id'] as string, margin: 0, fixedCost: BigInt(0), pledge: BigInt(0), hash: delegate['id'] as string }
      : undefined,
  }
}

// ── Ogmios: stake pools ───────────────────────────────────────────────────────

export async function queryStakePools(ogmiosUrl: string): Promise<StakePool[]> {
  const result = await ogmiosRpc(ogmiosUrl, 'queryLedgerState/stakePools', {}) as Record<string, unknown>
  return Object.entries(result).map(([id, pool]) => {
    const p = pool as Record<string, unknown>
    const margin = p['margin'] as Record<string, unknown>
    const cost = (((p['cost'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined)
    const pledge = (((p['pledge'] as Record<string, unknown>)?.['ada'] as Record<string, unknown>)?.['lovelace'] as number | undefined)
    const metadata = p['metadata'] as Record<string, unknown> | undefined
    return {
      id,
      margin: Number(margin?.['numerator'] ?? 0) / Number(margin?.['denominator'] ?? 1),
      fixedCost: BigInt(cost ?? 0),
      pledge: BigInt(pledge ?? 0),
      hash: id,
      metadataHash: metadata?.['hash'] as string | undefined,
    }
  })
}

// ── Ogmios: submit transaction ────────────────────────────────────────────────

export async function submitTransaction(ogmiosUrl: string, cbor: string): Promise<string> {
  const result = await ogmiosRpc(ogmiosUrl, 'submitTransaction', { transaction: { cbor } }) as Record<string, unknown>
  return result['transaction'] as string
}

// ── Kupo: query UTxOs (alternative to Ogmios for address matching) ────────────

export type KupoMatch = {
  transaction_id: string
  output_index: number
  address: string
  value: { coins: number; assets: Record<string, number> }
  datum_hash: string | null
  script_hash: string | null
  created_at: { slot_no: number; header_hash: string }
  spent_at: { slot_no: number; header_hash: string } | null
}

export async function kupoQueryUtxos(kupoUrl: string, address: string): Promise<UTxO[]> {
  const res = await fetch(`${kupoUrl}/matches/${address}?unspent`, { method: 'GET' })
  if (!res.ok) throw new Error(`Kupo HTTP ${res.status}`)
  const matches: KupoMatch[] = await res.json()

  return matches.map((m) => {
    const assets: Assets = new Map()
    Object.entries(m.value.assets ?? {}).forEach(([assetId, qty]) => {
      assets.set(assetId.replace('.', ''), BigInt(qty))
    })
    return {
      txHash: m.transaction_id,
      index: m.output_index,
      address: m.address,
      value: { lovelace: BigInt(m.value.coins), assets },
    }
  })
}

export async function kupoQueryUtxosMulti(kupoUrl: string, addresses: string[]): Promise<UTxO[]> {
  const results = await Promise.all(addresses.map((addr) => kupoQueryUtxos(kupoUrl, addr)))
  return results.flat()
}

export async function queryUtxos(ogmiosUrl: string, addresses: string[]): Promise<UTxO[]> {
  const result = await ogmiosRpc(ogmiosUrl, 'queryLedgerState/utxo', {
    addresses,
  }) as Array<{ transaction: { id: string }; index: number; address: string; value: Record<string, unknown> }>

  return result.map((utxo) => ({
    txHash: utxo.transaction.id,
    index: utxo.index,
    address: utxo.address,
    value: parseOgmiosValue(utxo.value),
  }))
}
// ── Balance helpers ───────────────────────────────────────────────────────────

export const getBalanceByUTxOs = (utxos: UTxO[]): Value =>
  sumValues(utxos.map((u) => u.value))

// ── Transaction output registry (used by transaction builder) ─────────────────

export const collectTransactionOutputs = (
  utxos: UTxO[]
): RecipientRegistry =>
  utxos.reduce((registry: RecipientRegistry, utxo) => {
    const sub = registry.get(utxo.txHash) ?? new Map<number, Recipient>()
    sub.set(utxo.index, { address: utxo.address, value: utxo.value })
    return registry.set(utxo.txHash, sub)
  }, new Map())

// ── Config context (replaces GraphQLURIContext) ───────────────────────────────

type OgmiosKupoConfig = {
  ogmiosUrl: string
  kupoUrl: string
}

const defaultOgmiosKupoConfig: OgmiosKupoConfig = {
  ogmiosUrl: '',
  kupoUrl: '',
}

const OgmiosKupoContext = createContext<
  [OgmiosKupoConfig, (cfg: OgmiosKupoConfig) => void]
>([defaultOgmiosKupoConfig, () => {}])

// Keep GraphQLURIContext as a no-op alias so any remaining import doesn't break
const GraphQLURIContext = createContext<[string, (uri: string) => void]>(['', () => {}])

export type { Value, RecipientRegistry, OgmiosKupoConfig }
export {
  decodeASCII,
  getPolicyId,
  getAssetName,
  sumValues,
  OgmiosKupoContext,
  GraphQLURIContext,
}
