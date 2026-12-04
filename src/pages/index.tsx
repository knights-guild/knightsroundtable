import type { NextPage } from 'next'
import { Layout, Panel } from '../components/layout'
import { CIP30WalletIcon, useCIP30Wallets } from '../components/transaction'
import type { FC } from 'react'

const WalletTable: FC = () => {
  const wallets = useCIP30Wallets()

  return (
    <div className='border rounded w-80 overflow-hidden shadow'>
      <div className='bg-gray-100 p-2 font-semibold text-center'>Wallets found in this browser</div>
      {wallets === undefined && <div className='p-2 text-center text-gray-500'>Looking for wallets...</div>}
      {wallets?.length === 0 && <div className='p-2 text-center text-gray-500'>No Cardano wallet extension found.</div>}
      {wallets && wallets.length > 0 && <ul className='divide-y'>
        {wallets.map((wallet) => <li key={wallet.key} className='flex items-center space-x-2 p-2'>
          <CIP30WalletIcon wallet={wallet} className='w-5 h-5' />
          <span>{wallet.displayName}</span>
        </li>)}
      </ul>}
      <div className='bg-gray-100 p-2 text-sm text-gray-700'>Signing uses Weld, so any CIP-30 wallet works, e.g. Eternl, Lace, VESPR, Typhon, Tokeo, NuFi.</div>
    </div>
  )
}

const Home: NextPage = () => {
  return (
    <Layout>
      <div className='space-y-2'>
        <Panel className='p-4 space-y-2'>
          <h1 className='text-lg font-semibold'>Round Table</h1>
          <p>Round Table is ADAO Community’s open-source wallet on Cardano blockchain. It aims at making multisig easy and intuitive for everyone. The project is designed and developed with decentralization in mind. All the libraries and tools were chosen in favor of decentralization. There is no server to keep your data. Your data is your own. It runs on your browser just like any other light wallets. You could also run it on your own PC easily.</p>
          <p>Round Table supports multisig wallets as well as personal wallets. Besides its personal wallets, any CIP-30 browser wallet can be used to sign multisig transactions.</p>
          <WalletTable />
          <p>We have an active and welcoming community. If you have any issues or questions, feel free to reach out to us via <a className='text-sky-700' target='_blank' rel='noreferrer' href='https://github.com/knights-guild/knightsroundtable'>Github</a> or <a className='text-sky-700' target='_blank' rel='noreferrer' href='https://discord.com/invite/knights-of-cornucopias'>Discord</a>.</p>
        </Panel>
      </div>
    </Layout>
  )
}

export default Home
