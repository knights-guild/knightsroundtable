import type { NextApiRequest, NextApiResponse } from 'next'

const KUPO_URL = process.env.KUPO_URL ?? 'http://localhost:1442'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const path = (req.query.path as string[]).join('/')
  const search = new URL(req.url!, 'http://x').search

  try {
    const upstream = await fetch(`${KUPO_URL}/${path}${search}`, {
  method: req.method,
  headers: { 
    'Content-Type': 'application/json',
    'X-API-Key': process.env.WATCHTOWER_API_KEY ?? ''
  },
})

    const json = await upstream.json()
    res.status(upstream.status).json(json)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Kupo proxy error'
    res.status(502).json({ error: message })
  }
}
