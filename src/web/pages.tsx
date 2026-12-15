// X-Stream's pages on X-App's base app: the four in the sidebar, the ones a link opens, such as a video or a channel,
// and the subscribed channels and the search around them.

import { HistoryView } from '@x-tech-laboratories/x-app/app/web/item_history'
import type { AppPage } from '@x-tech-laboratories/x-app/app/web/app_page'

import Channel from './pages/Channel'
import Channels from './pages/Channels'
import Groups from './pages/Groups'
import History from './pages/History'
import Playlist from './pages/Playlist'
import Playlists from './pages/Playlists'
import Search from './pages/Search'
import Subscriptions from './pages/Subscriptions'
import Watch from './pages/Watch'

export const pages: AppPage[] = [
  { id: 'subscriptions', label: 'Subscriptions', view: () => <Subscriptions /> },
  { id: 'channels', label: 'Channels', view: () => <Channels /> },
  { id: 'groups', label: 'Channel groups', in_sidebar: false, active_as: 'channels', view: () => <Groups /> },
  { id: 'playlists', label: 'Playlists', view: () => <Playlists /> },
  { id: 'history', label: 'History', view: () => <History /> },
  { id: 'watch', label: 'Video', in_sidebar: false, view: ([videoId = '']) => <Watch key={videoId} videoId={videoId} /> },
  { id: 'channel', label: 'Channel', in_sidebar: false, active_as: 'channels', view: ([channelId = '']) => <Channel channelId={channelId} /> },
  { id: 'search', label: 'Search', in_sidebar: false, view: ([query = '']) => <Search query={query} />, title: ([query]) => (query ? `${query} · Search` : null) },
  // #/playlist/yt/<id> is a saved YouTube playlist; #/playlist/<id> is one of the user's own.
  {
    id: 'playlist',
    label: 'Playlist',
    in_sidebar: false,
    active_as: 'playlists',
    view: (parts) => (parts[0] === 'yt' ? <Playlist key={`yt/${parts[1]}`} playlistId={parts[1] ?? ''} subscribed /> : <Playlist key={parts[0]} playlistId={parts[0] ?? ''} />),
  },
  { id: 'changes', label: 'Playlist history', in_sidebar: false, active_as: 'playlists', view: () => <HistoryView title="Playlist history" subtitle="Every change to your playlists; a deleted one can be brought back." /> },
]
