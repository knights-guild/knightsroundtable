import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { ConfigContext, config, isMainnet } from '../cardano/config'
import Head from 'next/head'
import { NotificationContext, useNotification } from '../components/notification'
import { OgmiosKupoContext } from '../cardano/query-api'
import type { OgmiosKupoConfig } from '../cardano/query-api'
import { useCallback, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'ogmiosKupoConfig'

const defaultConfig: OgmiosKupoConfig = {
  // Use the server-side proxy by default so Ogmios (bound to 127.0.0.1) is
  // reachable from remote browsers.  Users can override in the config modal.
  ogmiosUrl: process.env.NEXT_PUBLIC_OGMIOS_URL ?? '/api/ogmios',
  kupoUrl: process.env.NEXT_PUBLIC_KUPO_URL ?? '/api/kupo',
}

function MyApp({ Component, pageProps }: AppProps) {
  const notification = useNotification()
  const title = useMemo(() => isMainnet(config) ? 'RoundTable' : `RoundTable ${config.network}`, [])
  const configContext = useState(config)

  const [ogmiosKupo, setOgmiosKupo] = useState<OgmiosKupoConfig>(defaultConfig)

  const updateOgmiosKupo = useCallback((cfg: OgmiosKupoConfig) => {
    setOgmiosKupo(cfg)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
  }, [])

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try { setOgmiosKupo(JSON.parse(stored)) } catch {}
    }
  }, [])

  const ogmiosKupoContext: [OgmiosKupoConfig, (cfg: OgmiosKupoConfig) => void] = useMemo(
    () => [ogmiosKupo, updateOgmiosKupo],
    [ogmiosKupo, updateOgmiosKupo]
  )

  return (
    <ConfigContext.Provider value={configContext}>
      <OgmiosKupoContext.Provider value={ogmiosKupoContext}>
        <NotificationContext.Provider value={notification}>
          <Head>
            <title>{title}</title>
          </Head>
          <Component {...pageProps} />
        </NotificationContext.Provider>
      </OgmiosKupoContext.Provider>
    </ConfigContext.Provider>
  )
}

export default MyApp
