import type { NextApiRequest, NextApiResponse } from 'next'

const OGMIOS_URL = process.env.OGMIOS_URL ?? 'http://localhost:1337'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).end()
    return
  }

  try {
  const upstream = await fetch(OGMIOS_URL, {
  method: 'POST',
  headers: { 
    'Content-Type': 'application/json',
    'X-API-Key': process.env.WATCHTOWER_API_KEY ?? ''
  },
  body: JSON.stringify(req.body),
})

    const json = await upstream.json()
    res.status(upstream.status).json(json)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Ogmios proxy error'
    res.status(502).json({ error: message })
  }
}
