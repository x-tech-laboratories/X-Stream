import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ContextMenus } from '@x-tech-laboratories/x-app/web/react/menus'
import userEvent from '@testing-library/user-event'
import Subscriptions from '../src/web/pages/Channels'
import Feed from '../src/web/pages/Subscriptions'
import Watch from '../src/web/pages/Watch'
import Search from '../src/web/pages/Search'
import Channel from '../src/web/pages/Channel'
import { TopbarSearch } from '../src/web/components/Layout/Layout'
import { isSubscribed, subscribe, unsubscribe, getSubscriptions, getWatchCounts, getAllCachedChannelVideos, getHistory, getSearches, recordSearch, removeSearch, getGroups, createGroup, setChannelGroups, saveSettings } from '../src/web/db/index'

// ─── Shared mocks ─────────────────────────────────────────────────────────────

const MOCK_VIDEO_INFO = {
  videoId: 'dQw4w9WgXcQ',
  title: 'Never Gonna Give You Up',
  channelName: 'Rick Astley',
  channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
  description: '',
  duration: 213,
  thumbnail: '',
  publishedAt: '',
  streams: [],
}

const MOCK_CHANNEL_INFO = {
  channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
  name: 'Rick Astley',
  avatar: '',
  description: 'Official Rick Astley channel',
  subscriberCount: 4000000,
}

const MOCK_SEARCH_RESULTS = [
  { videoId: 'abc123', title: 'Cool Video', channelId: 'ch1', channelName: 'Cool Channel', thumbnail: '', duration: 120 },
  { videoId: 'def456', title: 'Another Video', channelId: 'ch2', channelName: 'Another Channel', thumbnail: '', duration: 240 },
]

vi.mock('../src/web/plugins/manager', async () => {
  const { create_plugin_host } = await import('@x-tech-laboratories/x-app/plugins')
  // Stable shared object so vi.mocked(pluginManager.getActive().search)
  // always refers to the same vi.fn() that the component calls.
  const _plugin = {
    id: 'youtubejs',
    getVideoInfo: vi.fn().mockResolvedValue({
      videoId: 'dQw4w9WgXcQ',
      title: 'Never Gonna Give You Up',
      channelName: 'Rick Astley',
      channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
      description: '', duration: 213, thumbnail: '', publishedAt: '', streams: [],
    }),
    search: vi.fn().mockResolvedValue([
      { videoId: 'abc123', title: 'Cool Video', channelId: 'ch1', channelName: 'Cool Channel', thumbnail: '', duration: 120 },
      { videoId: 'def456', title: 'Another Video', channelId: 'ch2', channelName: 'Another Channel', thumbnail: '', duration: 240 },
    ]),
    getChannelInfo: vi.fn().mockResolvedValue({
      channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
      name: 'Rick Astley',
      avatar: '',
      description: 'Official Rick Astley channel',
      subscriberCount: 4000000,
    }),
  }
  return {
    pluginManager: {
      host: create_plugin_host({ app: { id: 'x-stream', version: '0.0.0' } }),
      getActive: vi.fn(() => _plugin),
      list: vi.fn(() => [
        { id: 'youtubejs', name: 'youtube.js (Local)', description: 'Runs in the webview' },
        // Second entry exists only so the picker has something to switch to.
        { id: 'stub', name: 'Stub Backend', description: 'Test double' },
      ]),
      setActive: vi.fn(),
    },
  }
})

// The Channel page reads channel info through the metadata cache; route it
// straight to the mocked plugin so these tests stay about the page.
vi.mock('../src/web/services/metadata', async () => {
  const { pluginManager } = await import('../src/web/plugins/manager')
  return {
    getChannelInfoCached: (id: string) => pluginManager.getActive().getChannelInfo(id),
    getVideoInfoCached: (id: string) => pluginManager.getActive().getVideoInfo(id),
  }
})

vi.mock('../src/web/services/videoCache', () => ({
  getOrFetchChannelVideos: vi.fn().mockResolvedValue(null),
  refreshChannelVideos: vi.fn().mockResolvedValue([]),
  cacheHistoryThumbnails: vi.fn().mockResolvedValue(undefined),
}))

// Inline vi.fn() — must not reference outer variables (vi.mock is hoisted)
vi.mock('../src/web/db/index', () => ({
  getSettings: vi.fn().mockResolvedValue({ theme: 'system', activePlugin: 'youtubejs', startupPage: 'subscriptions', playlistHistoryDays: 90, watchedVideoStyle: 'normal', feedSortMode: 'channel', feedHideWatched: false, channelsHideWatched: false, channelPageHideWatched: false }),
  saveSettings: vi.fn().mockResolvedValue(undefined),
  isSubscribed: vi.fn().mockResolvedValue(false),
  subscribe: vi.fn().mockResolvedValue(undefined),
  unsubscribe: vi.fn().mockResolvedValue(undefined),
  getSubscriptions: vi.fn().mockResolvedValue([]),
  getWatchCounts: vi.fn().mockResolvedValue(new Map()),
  recordWatch: vi.fn().mockResolvedValue(0),
  saveWatchProgress: vi.fn().mockResolvedValue(undefined),
  getSearches: vi.fn().mockResolvedValue([]),
  getGroups: vi.fn().mockResolvedValue([]),
  createGroup: vi.fn(async (name: string) => ({ id: `id-${name}`, name, created_at: '', channel_ids: [] })),
  setChannelGroups: vi.fn().mockResolvedValue(undefined),
  recordSearch: vi.fn().mockResolvedValue(undefined),
  removeSearch: vi.fn().mockResolvedValue(undefined),
  clearSearches: vi.fn().mockResolvedValue(undefined),
  getHistory: vi.fn().mockResolvedValue([]),
  getWatchedVideoIds: vi.fn().mockResolvedValue(new Set()),
  getWatchedChannelIds: vi.fn().mockResolvedValue(new Set()),
  getStaleChannelIds: vi.fn().mockResolvedValue(new Set()),
  removeFromHistory: vi.fn().mockResolvedValue(undefined),
  clearHistory: vi.fn().mockResolvedValue(undefined),
  updateHistoryThumbnail: vi.fn().mockResolvedValue(undefined),
  getCachedChannelVideos: vi.fn().mockResolvedValue(null),
  setCachedChannelVideos: vi.fn().mockResolvedValue(undefined),
  getAllCachedChannelVideos: vi.fn().mockResolvedValue(new Map()),
}))

// Typed references to the mocked functions
const mockIsSubscribed = vi.mocked(isSubscribed)
const mockSubscribe = vi.mocked(subscribe)
const mockUnsubscribe = vi.mocked(unsubscribe)
const mockGetSubscriptions = vi.mocked(getSubscriptions)

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <>{children}</>
)

// ─── Search ───────────────────────────────────────────────────────────────────

describe('Search page', () => {
  function renderSearch(query: string) {
    return render(
      <Search query={query} />
    )
  }

  it('shows hint when no query is provided and nothing was searched', async () => {
    render(
      <Search query="" />
    )
    expect(await screen.findByText(/enter a search term/i)).toBeInTheDocument()
  })

  it('lists recent searches, each leading to its results and each forgettable', async () => {
    vi.mocked(getSearches).mockResolvedValueOnce(['cats', 'dogs'])
    render(<Search query="" />)

    expect(await screen.findByRole('link', { name: 'dogs' })).toHaveAttribute('href', '#/search/dogs')
    await userEvent.click(screen.getByRole('button', { name: 'Forget cats' }))
    expect(vi.mocked(removeSearch)).toHaveBeenCalledWith('cats')
  })

  it('records the search it opens', async () => {
    renderSearch('cool video')
    await screen.findByText('Cool Video')
    expect(vi.mocked(recordSearch)).toHaveBeenCalledWith('cool video')
  })

  it('shows loading state while searching', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    vi.mocked(pluginManager.getActive().search).mockReturnValueOnce(new Promise(() => {}))
    renderSearch('cats')
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it('renders search results', async () => {
    renderSearch('cool video')
    expect(await screen.findByText('Cool Video')).toBeInTheDocument()
    expect(screen.getByText('Another Video')).toBeInTheDocument()
  })

  it('each result title links to the watch page', async () => {
    renderSearch('cool video')
    const links = await screen.findAllByRole('link')
    expect(links.some(l => l.getAttribute('href') === '#/watch/abc123')).toBe(true)
  })

  it('channel name links to the channel page', async () => {
    renderSearch('cool video')
    const links = await screen.findAllByRole('link')
    expect(links.some(l => l.getAttribute('href') === '#/channel/ch1')).toBe(true)
  })

  it('shows how far a half-watched result was played', async () => {
    vi.mocked(getHistory).mockResolvedValueOnce([{ videoId: 'abc123', progress: 60 } as Awaited<ReturnType<typeof getHistory>>[number]])
    renderSearch('cool video')
    expect(await screen.findByRole('progressbar', { name: 'Watched 1:00 of 2:00' })).toBeInTheDocument()
  })

  it('narrows the results to those matching the filter', async () => {
    renderSearch('cool video')
    await screen.findByText('Cool Video')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter these results' }), 'another')
    await waitFor(() => expect(screen.queryByText('Cool Video')).not.toBeInTheDocument())
    expect(screen.getByText('Another Video')).toBeInTheDocument()
  })

  it('lists the channels found under the Channels tab, each linking to its page', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    const plugin = pluginManager.getActive() as unknown as { searchChannels?: unknown }
    plugin.searchChannels = vi.fn().mockResolvedValue([{ channelId: 'UCx', name: 'Rick Astley', handle: '@rick', avatar: '', subscriberCountText: '4M subscribers' }])
    renderSearch('rick')
    await userEvent.click(await screen.findByRole('button', { name: 'Channels' }))
    expect(await screen.findByText('Rick Astley')).toBeInTheDocument()
    expect(screen.getAllByRole('link').some(l => l.getAttribute('href') === '#/channel/UCx')).toBe(true)
    delete plugin.searchChannels
  })

  it('says so when no channel matches', async () => {
    renderSearch('nobody')
    await userEvent.click(await screen.findByRole('button', { name: 'Channels' }))
    expect(await screen.findByText('No channels for "nobody".')).toBeInTheDocument()
  })

  it('shows error message when search fails', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    vi.mocked(pluginManager.getActive().search).mockRejectedValueOnce(new Error('Network error'))
    renderSearch('failing query')
    expect(await screen.findByText(/network error/i)).toBeInTheDocument()
  })
})

// ─── Top bar search ───────────────────────────────────────────────────────────

describe('Top bar search', () => {
  it('offers past searches starting with what is typed, and searches one taken', async () => {
    vi.mocked(getSearches).mockImplementation(async (_limit, prefix = '') => ['cats', 'cat videos', 'dogs'].filter(query => query.startsWith(prefix)))
    render(<TopbarSearch />)
    const field = screen.getByRole('searchbox', { name: 'Search or paste a YouTube URL…' })

    fireEvent.change(field, { target: { value: 'cat' } })
    fireEvent.focus(field)
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(2))
    expect(vi.mocked(getSearches)).toHaveBeenLastCalledWith(8, 'cat')
    fireEvent.mouseDown(screen.getByRole('option', { name: 'cat videos' }))
    expect(location.hash).toBe('#/search/cat%20videos')
    vi.mocked(getSearches).mockReset().mockResolvedValue([])
  })
})

// ─── Watch ────────────────────────────────────────────────────────────────────

describe('Watch page', () => {
  function renderWatch(videoId: string) {
    return render(
      <Watch videoId={videoId} />
    )
  }

  it('shows loading state initially', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    vi.mocked(pluginManager.getActive().getVideoInfo).mockReturnValueOnce(new Promise(() => {}))
    renderWatch('abc123')
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it('renders video title and channel after loading', async () => {
    renderWatch('dQw4w9WgXcQ')
    expect(await screen.findByText('Never Gonna Give You Up')).toBeInTheDocument()
    expect(screen.getByText('Rick Astley')).toBeInTheDocument()
  })

  it('shows views, likes and date as badges, and the description folded until opened', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    vi.mocked(pluginManager.getActive().getVideoInfo).mockResolvedValueOnce({
      videoId: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', channelName: 'Rick Astley', channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw',
      description: 'The official video.', duration: 213, thumbnail: '', publishedAt: '', streams: [],
      viewCount: 1500000000, likeCount: 18000000, publishedText: 'Oct 25, 2009',
    } as never)
    renderWatch('dQw4w9WgXcQ')
    expect(await screen.findByText('1,500,000,000')).toBeInTheDocument()
    expect(screen.getByText('Likes')).toBeInTheDocument()
    expect(screen.getByText('Oct 25, 2009')).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: 'Open' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('The official video.')).toBeInTheDocument()
  })

  it('shows Subscribe button when not subscribed', async () => {
    mockIsSubscribed.mockResolvedValueOnce(false)
    renderWatch('dQw4w9WgXcQ')
    expect(await screen.findByRole('button', { name: /^subscribe$/i })).toBeInTheDocument()
  })

  it('shows Subscribed button when already subscribed', async () => {
    mockIsSubscribed.mockResolvedValueOnce(true)
    renderWatch('dQw4w9WgXcQ')
    expect(await screen.findByRole('button', { name: /subscribed/i })).toBeInTheDocument()
  })

  it('calls subscribe when Subscribe button is clicked', async () => {
    mockIsSubscribed.mockResolvedValueOnce(false)
    renderWatch('dQw4w9WgXcQ')
    const btn = await screen.findByRole('button', { name: /^subscribe$/i })
    await userEvent.click(btn)
    expect(mockSubscribe).toHaveBeenCalledWith('UCuAXFkgsw1L7xaCfnd5JJOw', 'Rick Astley')
  })

  it('channel name links to the channel page', async () => {
    renderWatch('dQw4w9WgXcQ')
    await waitFor(() => screen.getByText('Rick Astley'))
    const channelLink = screen.getByRole('link', { name: 'Rick Astley' })
    expect(channelLink.getAttribute('href')).toBe('#/channel/UCuAXFkgsw1L7xaCfnd5JJOw')
  })
})

// ─── Subscriptions ────────────────────────────────────────────────────────────

describe('Subscriptions page', () => {
  it('shows empty state when no subscriptions', async () => {
    render(<Subscriptions />, { wrapper })
    expect(await screen.findByText(/haven't subscribed/i)).toBeInTheDocument()
  })

  it('lists subscribed channels', async () => {
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
      { _id: 'sub-UC2', type: 'subscription', channelId: 'UC2', channelName: 'Another Channel', subscribedAt: '2024-01-02T00:00:00Z' },
    ])
    render(<Subscriptions />, { wrapper })
    expect(await screen.findByText('Cool Channel')).toBeInTheDocument()
    expect(screen.getByText('Another Channel')).toBeInTheDocument()
  })

  it('each channel links to the channel page', async () => {
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
    ])
    render(<Subscriptions />, { wrapper })
    const link = await screen.findByRole('link', { name: 'Cool Channel' })
    expect(link.getAttribute('href')).toBe('#/channel/UC1')
  })

  it("Unsubscribe in a channel's menu removes it from the list", async () => {
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
    ])
    render(<><Subscriptions /><ContextMenus /></>, { wrapper })
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Cool Channel' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Unsubscribe', hidden: true }))
    await waitFor(() => expect(mockUnsubscribe).toHaveBeenCalledWith('UC1'))
    await waitFor(() => expect(screen.queryByText('Cool Channel')).not.toBeInTheDocument())
  })

  it('shows how much of each channel was watched', async () => {
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
      { _id: 'sub-UC2', type: 'subscription', channelId: 'UC2', channelName: 'Another Channel', subscribedAt: '2024-01-02T00:00:00Z' },
    ])
    vi.mocked(getWatchCounts).mockResolvedValueOnce(new Map([['UC2', 3]]))
    render(<Subscriptions />, { wrapper })
    expect(await screen.findByText('Unwatched')).toBeInTheDocument()
    expect(screen.getByText('Watched some')).toBeInTheDocument()
  })
  it('narrows the channels to the group chosen, and keeps the choice on this device', async () => {
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
      { _id: 'sub-UC2', type: 'subscription', channelId: 'UC2', channelName: 'Another Channel', subscribedAt: '2024-01-02T00:00:00Z' },
    ])
    vi.mocked(getGroups).mockResolvedValue([{ id: 'g1', name: 'Music', created_at: '', channel_ids: ['UC2'] }])
    render(<Subscriptions />, { wrapper })
    expect(await screen.findByText('Cool Channel')).toBeInTheDocument()

    await userEvent.selectOptions(await screen.findByLabelText('Channel group'), 'g1')

    expect(screen.queryByText('Cool Channel')).not.toBeInTheDocument()
    expect(screen.getByText('Another Channel')).toBeInTheDocument()
    expect(vi.mocked(saveSettings)).toHaveBeenCalledWith({ activeGroup: 'g1' })
    vi.mocked(getGroups).mockResolvedValue([])
  })
})

// ─── Feed ─────────────────────────────────────────────────────────────────────

describe('Subscriptions feed', () => {
  it('lists the cached videos of the subscribed channels with their status, newest first when ungrouped', async () => {
    localStorage.setItem('x-stream-feed-group', 'null')
    mockGetSubscriptions.mockResolvedValueOnce([
      { _id: 'sub-UC1', type: 'subscription', channelId: 'UC1', channelName: 'Cool Channel', subscribedAt: '2024-01-01T00:00:00Z' },
    ])
    vi.mocked(getAllCachedChannelVideos).mockResolvedValueOnce(new Map([['UC1', [
      { videoId: 'old', title: 'Old Video', channelId: 'UC1', channelName: 'Cool Channel', thumbnail: '', duration: 600, publishedText: '2 years ago' },
      { videoId: 'new', title: 'New Video', channelId: 'UC1', channelName: 'Cool Channel', thumbnail: '', duration: 600, publishedText: '3 hours ago' },
    ]]]) as never)
    vi.mocked(getHistory).mockResolvedValueOnce([{ type: 'history', videoId: 'old', title: 'Old Video', channelId: 'UC1', channelName: 'Cool Channel', thumbnail: '', duration: 600, watchedAt: '', watchCount: 1, progress: 120 }])
    render(<Feed />, { wrapper })
    expect(await screen.findByText('New Video')).toBeInTheDocument()
    const titles = screen.getAllByText(/Video$/).map(each => each.textContent)
    expect(titles.indexOf('New Video')).toBeLessThan(titles.indexOf('Old Video'))
    expect(await screen.findByText(/In progress/)).toBeInTheDocument()
    localStorage.removeItem('x-stream-feed-group')
  })
})

// ─── Channel ──────────────────────────────────────────────────────────────────

describe('Channel page', () => {
  function renderChannel(channelId: string) {
    return render(
      <Channel channelId={channelId} />
    )
  }

  it('shows loading state initially', async () => {
    const { pluginManager } = await import('../src/web/plugins/manager')
    vi.mocked(pluginManager.getActive().getChannelInfo).mockReturnValueOnce(new Promise(() => {}))
    renderChannel('UCuAXFkgsw1L7xaCfnd5JJOw')
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it("lists the channel's videos with their status", async () => {
    const { getOrFetchChannelVideos } = await import('../src/web/services/videoCache')
    vi.mocked(getOrFetchChannelVideos).mockResolvedValueOnce([
      { videoId: 'v1', title: 'First Video', channelId: 'UCuAXFkgsw1L7xaCfnd5JJOw', channelName: 'Rick Astley', thumbnail: '', duration: 200, viewCountText: '1.2M views', publishedText: '3 weeks ago' },
    ] as never)
    renderChannel('UCuAXFkgsw1L7xaCfnd5JJOw')
    expect(await screen.findByText('First Video')).toBeInTheDocument()
    expect(screen.getByText(/Unwatched/)).toBeInTheDocument()
  })

  it('renders channel name and subscriber count', async () => {
    renderChannel('UCuAXFkgsw1L7xaCfnd5JJOw')
    expect(await screen.findByText('Rick Astley')).toBeInTheDocument()
    expect(screen.getByText('Subscribers')).toBeInTheDocument()
    expect(screen.getByText('4M')).toBeInTheDocument()
  })

  it('puts a subscribed channel in groups from the tag field before Subscribe, making a new one by name', async () => {
    mockIsSubscribed.mockResolvedValueOnce(true)
    vi.mocked(getGroups).mockResolvedValue([
      { id: 'g1', name: 'Music', created_at: '', channel_ids: ['UCuAXFkgsw1L7xaCfnd5JJOw'] },
      { id: 'g2', name: 'Science', created_at: '', channel_ids: [] },
    ])
    renderChannel('UCuAXFkgsw1L7xaCfnd5JJOw')
    const field = within(await screen.findByRole('group', { name: 'Groups for Rick Astley' }))
    expect(await field.findByText('Music')).toBeInTheDocument()

    await userEvent.click(field.getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: /Science/ }))
    await waitFor(() => expect(vi.mocked(setChannelGroups)).toHaveBeenCalledWith('UCuAXFkgsw1L7xaCfnd5JJOw', ['g1', 'g2']))

    await userEvent.type(field.getByRole('combobox'), 'Talks{Enter}')
    await waitFor(() => expect(vi.mocked(createGroup)).toHaveBeenCalledWith('Talks'))
    vi.mocked(getGroups).mockResolvedValue([])
  })

  it('shows Subscribe button when not subscribed', async () => {
    mockIsSubscribed.mockResolvedValueOnce(false)
    renderChannel('UCuAXFkgsw1L7xaCfnd5JJOw')
    expect(await screen.findByRole('button', { name: /^subscribe$/i })).toBeInTheDocument()
  })
})

// suppress unused var warnings — these are the raw mock data used for reference
void MOCK_VIDEO_INFO; void MOCK_CHANNEL_INFO; void MOCK_SEARCH_RESULTS
