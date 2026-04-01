import { getAssetName, getPolicyId, sumValues } from './query-api'
import type { Value } from './query-api'

const policyId = '126b8676446c84a5cd6e3259223b16a2314c5676b88ae1c1f8579a8f'
const assetName = '7453554e444145'
const assetId = policyId + assetName

test('sumValues', () => {
  const valueA: Value = { lovelace: BigInt(100), assets: new Map() }
  const valueB: Value = { lovelace: BigInt(1000), assets: new Map([['token1', BigInt(10)]]) }
  const valueC: Value = { lovelace: BigInt(50), assets: new Map([['token1', BigInt(1)], ['token2', BigInt(100)]]) }
  const total = sumValues([valueA, valueB, valueC])
  expect(total.lovelace).toBe(BigInt(1150))
  expect(total.assets.size).toBe(2)
  expect(total.assets.get('token1')).toBe(BigInt(11))
  expect(total.assets.get('token2')).toBe(BigInt(100))
})

test('getAssetName', () => {
  expect(getAssetName(assetId)).toBe(assetName)
})

test('getPolicyId', () => {
  expect(getPolicyId(assetId)).toBe(policyId)
})
