import type { NextApiRequest, NextApiResponse } from 'next'

const OGMIOS_URL = process.env.OGMIOS_URL ?? 'http://localhost:1337'

// Only the JSON-RPC methods the app calls (see src/cardano/query-api.ts).
// Anything else is refused so the proxy (and its API key) can't be used for other calls.
// 'queryLedgerState/utxo' is left out on purpose: by address it scans the whole
// UTxO set (60s+ on mainnet) and blocks other Ogmios calls. UTxOs come from Kupo.
const ALLOWED_METHODS = new Set([
  'queryLedgerState/protocolParameters',
  'queryLedgerState/rewardAccountSummaries',
  'queryLedgerState/stakePools',
  'submitTransaction',
])

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).end()
    return
  }

  const body = req.body
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0' || !ALLOWED_METHODS.has(body.method)) {
    res.status(400).json({ error: 'Request not allowed' })
    return
  }

  try {
    const upstream = await fetch(OGMIOS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': process.env.WATCHTOWER_API_KEY ?? ''
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: body.method, params: body.params ?? {}, id: body.id ?? null }),
    })

    const json = await upstream.json()
    res.status(upstream.status).json(json)
  } catch (err: unknown) {
    console.error('Ogmios proxy error', err)
    res.status(502).json({ error: 'Ogmios proxy error' })
  }
}
