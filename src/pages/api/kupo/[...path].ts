import type { NextApiRequest, NextApiResponse } from 'next'

const KUPO_URL = process.env.KUPO_URL ?? 'http://localhost:1442'

// Only what the app uses: GET matches/<address>?unspent (or ?spent).
// Anything else is refused so the proxy (and its API key) can't be used for other calls.
const ADDRESS_PATTERN = /^[a-z0-9_]{1,200}$/
const ALLOWED_FLAGS = new Set(['unspent', 'spent'])

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const segments = req.query.path
  if (!Array.isArray(segments) || segments.length !== 2 || segments[0] !== 'matches' || !ADDRESS_PATTERN.test(segments[1])) {
    res.status(400).json({ error: 'Path not allowed' })
    return
  }

  // Next/Vercel add the route's own `path` values to the query, so rebuild it
  // from the real flags only. Kupo rejects anything but exactly ?unspent or ?spent.
  const flags = Object.keys(req.query).filter((key) => key !== 'path')
  if (flags.length !== 1 || !ALLOWED_FLAGS.has(flags[0])) {
    res.status(400).json({ error: 'Query not allowed' })
    return
  }

  try {
    const upstream = await fetch(`${KUPO_URL}/matches/${segments[1]}?${flags[0]}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': process.env.WATCHTOWER_API_KEY ?? ''
      },
    })

    const json = await upstream.json()
    res.status(upstream.status).json(json)
  } catch (err: unknown) {
    console.error('Kupo proxy error', err)
    res.status(502).json({ error: 'Kupo proxy error' })
  }
}
